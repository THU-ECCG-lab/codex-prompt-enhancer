import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,editInput,editCandidate,editFixedConstraints,editManualContext,bindContext,beginRequest,applyResult,acknowledgeCandidate,setModelConfig,stageText,clearDraft,serializeState,hydrateState,effectiveConversation,recordInference,MAX_STORED_CHARS} from '../src/ui/state.mjs';
import {createDraftPersistence,retainScope,countCharacters,createLifecycle} from '../src/ui/retention.mjs';
import {intentHints} from '../src/ui/intent-check.mjs';
import {syncPresentation} from '../src/ui/sync-status.mjs';

function reviewed() {
  const s=createState({scopeKey:'fixture',initialPrompt:'只讨论方案，不实施。'});
  bindContext(s,{contextHandle:'h',contextPacket:{conversationSummary:'背景 B'}});
  applyResult(s,beginRequest(s,'r'),{requestId:'r',enhanced:'请先讨论方案，暂不实施。'});
  return s;
}
test('v07 bounded inference records preserve actual evidence without accumulating full arbitrary objects',()=>{
  const s=reviewed();
  for(let i=0;i<10000;i++)recordInference(s,{generationId:'gen-'+i,newModelCalls:1,model:{confirmed:'fixture-runtime'},usage:{totalTokens:123},secret:'not retained'});
  assert.equal(Object.keys(s.usageLedger).length,64);
  assert.equal(s.lastInference.model.confirmed,'fixture-runtime');
  assert.equal(s.lastInference.usage.totalTokens,123);
  assert.equal(s.lastInference.secret,undefined);
  assert.equal(s.usageLedger['gen-0'],undefined);
  recordInference(s,{generationId:'__proto__',newModelCalls:1,usage:{totalTokens:999}});
  assert.equal(Object.getPrototypeOf(s.usageLedger),Object.prototype);
});
test('v07 fixed constraints survive new questions and reload independently of live conversation',()=>{
  const s=reviewed();editFixedConstraints(s,'只讨论，不执行；必须保留单位。');
  editManualContext(s,'本次只关注样品 A。');
  bindContext(s,{contextHandle:'h',contextPacket:{conversationSummary:'下一轮背景'}});
  clearDraft(s);editInput(s,'新问题');
  const restored=hydrateState(serializeState(s),s.scopeKey);
  assert.equal(restored.fixedConstraints,s.fixedConstraints);
  assert.equal(restored.manualContext,s.manualContext);
  assert.match(effectiveConversation(restored),/只讨论，不执行/);
  assert.match(effectiveConversation(restored),/下一轮背景/);
});
test('v07 total context budget preserves all constraints, supplement and newest tail',()=>{
  const s=reviewed();editFixedConstraints(s,'固'.repeat(1500));editManualContext(s,'补'.repeat(1500));
  bindContext(s,{contextHandle:'h',contextPacket:{conversationSummary:'旧'.repeat(11500)+'LATEST-TAIL'}});
  const sent=effectiveConversation(s);
  assert.equal(sent.length,12000);
  assert.ok(sent.includes('固'.repeat(1500)));
  assert.ok(sent.includes('补'.repeat(1500)));
  assert.ok(sent.includes('LATEST-TAIL'));
  assert.match(sent,/背景前部已截短，保留近期对话/);
  editFixedConstraints(s,'超'.repeat(1501));
  assert.throws(()=>effectiveConversation(s),/固定约束超过/);
  assert.equal(s.fixedConstraints.length,1501);
});
test('v07 same background B to A to B restores validity, changed background requires explicit review',()=>{
  const s=reviewed();
  bindContext(s,{contextHandle:'h',contextPacket:{conversationSummary:'背景 A'}});
  assert.equal(s.candidateStale,true);
  bindContext(s,{contextHandle:'h2',contextPacket:{conversationSummary:'背景 B'}});
  assert.equal(s.candidateStale,false);assert.equal(stageText(s),s.candidate);
  bindContext(s,{contextHandle:'h2',contextPacket:{conversationSummary:'背景 C'}});
  editCandidate(s,s.candidate+' ');
  assert.equal(s.candidateStale,true);assert.throws(()=>stageText(s),/已核对/);
  assert.equal(acknowledgeCandidate(s),true);assert.equal(stageText(s),s.candidate);
  setModelConfig(s,{model:'fixture-other'});assert.throws(()=>stageText(s));
  editCandidate(s,'重新手工编辑，但未确认新背景。');assert.throws(()=>stageText(s));
  acknowledgeCandidate(s);assert.equal(stageText(s),s.candidate);
});
test('v07 storage validates size before parsing and rejects malformed state without trimming live input',()=>{
  assert.throws(()=>hydrateState('x'.repeat(MAX_STORED_CHARS+1),'fixture'),/过大/);
  const s=reviewed();const saved=JSON.parse(serializeState(s));
  saved.assumptions={bad:'shape'};assert.throws(()=>hydrateState(JSON.stringify(saved),'fixture'),/不完整/);
  saved.assumptions=[];saved.contextSources=[null];assert.throws(()=>hydrateState(JSON.stringify(saved),'fixture'),/不完整/);
  editInput(s,'长'.repeat(20001));assert.throws(()=>beginRequest(s,'large'),/超过 20000/);
  assert.equal(s.input.length,20001);
  editCandidate(s,'候'.repeat(30001));assert.throws(()=>stageText(s),/超过 30000/);
  assert.equal(s.candidate.length,30001);
  editInput(s,'超'.repeat(500001));assert.throws(()=>serializeState(s),/保存上限/);assert.equal(s.input.length,500001);
});
test('v07 unchanged context checks do not serialize or write complete drafts',()=>{
  const s=reviewed();let serializations=0,writes=0;
  const p=createDraftPersistence({serialize:value=>{serializations++;return serializeState(value);},write:()=>writes++});
  p.save(s);
  for(let i=0;i<100;i++){
    bindContext(s,{contextHandle:'h',contextPacket:{conversationSummary:'背景 B',capturedAt:String(i)}});
    p.save(s);
  }
  assert.equal(serializations,1);assert.equal(writes,1);
  editFixedConstraints(s,'保持限制');p.save(s);assert.equal(writes,2);
});
test('v07 scope cache stays at three and refuses to discard unsaved original on save failure',()=>{
  const states=['a','b','c','d'].map(scopeKey=>createState({scopeKey,initialPrompt:'未采用 '+scopeKey}));
  const map=new Map(states.slice(0,3).map(s=>[s.scopeKey,s]));
  assert.equal(retainScope(map,'d',states[3],{protect:'c',save:()=>false}),false);
  assert.equal(map.size,3);assert.equal(map.get('a').input,'未采用 a');assert.equal(map.has('d'),false);
  const saved=[];
  assert.equal(retainScope(map,'d',states[3],{protect:'c',save:s=>{saved.push(s.input);return true;}}),true);
  assert.deepEqual(saved,['未采用 a']);assert.equal(map.size,3);assert.equal(map.has('a'),false);
});
test('v07 disposal releases timers and listeners, and character counting handles surrogate pairs',()=>{
  const timers=new Map(),repeaters=new Map();let id=0,calls=0;
  const lifecycle=createLifecycle({setTimer:fn=>{timers.set(++id,fn);return id;},clearTimer:id=>timers.delete(id),setRepeater:fn=>{repeaters.set(++id,fn);return id;},clearRepeater:id=>repeaters.delete(id)});
  const target=new EventTarget();lifecycle.listen(target,'change',()=>calls++);
  lifecycle.timeout(()=>calls++,1);lifecycle.interval(()=>calls++,1);
  target.dispatchEvent(new Event('change'));assert.equal(calls,1);
  lifecycle.dispose();target.dispatchEvent(new Event('change'));
  assert.equal(calls,1);assert.equal(timers.size,0);assert.equal(repeaters.size,0);
  assert.equal(countCharacters('甲😀乙'),3);assert.equal(lifecycle.timeout(()=>{},1),undefined);
});
test('v07 intent hints cover numbers, units, negation, discussion-to-action and plan-to-fact without judgment',()=>{
  const cases=[
    ['温度 800 ℃，转化率 70%。','温度 900 ℃，转化率 80%。',/数字或单位/],
    ['使用 5 mg 样品。','使用 5 g 样品。',/数字或单位/],
    ['不要接入第三方 API。','接入第三方 API。',/否定或限制/],
    ['只做审查，不执行。','请直接修改。',/讨论或审查变成实施/],
    ['计划验证，结果待验证。','已完成验证，已经取得结果。',/计划或待验证/],
  ];
  for(const [before,after,expected] of cases)assert.match(intentHints(before,after).join('\n'),expected);
  assert.deepEqual(intentHints('保持 1.20 mg，不执行。','保持 1.20 mg，不执行。'),[]);
  assert.deepEqual(intentHints('温度 800 ℃。','请说明温度 800 ℃。'),[]);
});
test('delayed stdio close offers a retry in both interface languages', () => {
  const state = { status: 'error', code: 'PROCESS_CLOSE_PENDING', requiresReload: false };
  const zh = syncPresentation(state, { live: true, language: 'zh-CN' });
  const en = syncPresentation(state, { live: true, language: 'en' });
  assert.equal(zh.label, '连接关闭中');
  assert.match(zh.summary, /稍后更新背景/);
  assert.equal(en.label, 'Connection closing');
  assert.match(en.summary, /Try Refresh context again/);
});

test('v07 unconfirmed process cleanup is visibly a reload requirement, not an ordinary retry',()=>{
  for(const sync of [{status:'error',code:'PROCESS_EXIT_UNCONFIRMED'},{status:'error',requiresReload:true}]) {
    const view=syncPresentation(sync,{live:true,enabled:true,refreshing:true});
    assert.equal(view.label,'后台已暂停');assert.doesNotMatch(view.summary,/可重试/);
  }
});
