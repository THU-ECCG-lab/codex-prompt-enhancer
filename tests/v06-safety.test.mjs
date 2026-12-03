import test from 'node:test';
import assert from 'node:assert/strict';
import {adoptReviewedDraft} from '../src/ui/adoption.mjs';
import {createState,editInput,editCandidate,editManualContext,bindContext,beginRequest,applyResult,undo,restoreOriginal,serializeState,hydrateState,recordInference,setModelConfig} from '../src/ui/state.mjs';
import {usagePresentation} from '../src/ui/usage.mjs';
import {syncPresentation} from '../src/ui/sync-status.mjs';
import {createThreadContextReader} from '../src/thread-context.mjs';
import {createContextStore} from '../src/context-store.mjs';

const id='00000000-0000-4000-8000-000000000001';
const packet={chatId:id,threadSource:'codex',conversationSummary:'仅讨论，不改文件。'};
function reviewed(){
  const state=createState({scopeKey:'chat:'+id,contextHandle:'handle',contextPacket:packet,conversationContext:packet.conversationSummary,initialPrompt:'请分析分类方法。'});
  const token=beginRequest(state,'first');
  applyResult(state,token,{requestId:token.id,enhanced:'请比较两种分类方法，仅讨论。',assumptions:['分类目标仍待确认'],changes:['澄清讨论范围']});
  return state;
}
test('adoption forces a fresh read and only delivers the exact reviewed candidate',async()=>{
  const state=reviewed();const calls=[];
  const result=await adoptReviewedDraft({getState:()=>state,getEditVersion:()=>0,refresh:async args=>{calls.push(args);return true;},deliver:async text=>{calls.push(text);return {kind:'draft'};}});
  assert.deepEqual(calls,[{forceRead:true},state.candidate]);assert.deepEqual(result,{kind:'draft'});
});
test('a newly completed reply or refresh failure cannot insert an old candidate',async()=>{
  for(const scenario of ['new-reply','error']){
    const state=reviewed();let delivered=0;
    await assert.rejects(adoptReviewedDraft({getState:()=>state,getEditVersion:()=>0,refresh:async()=>{
      if(scenario==='error')return false;
      bindContext(state,{contextHandle:'handle',contextPacket:{...packet,conversationSummary:'新增要求：必须考虑第三种分类方法。'}});
      return true;
    },deliver:async()=>delivered++}),/尚未加入草稿|重新增强/);
    assert.equal(delivered,0);assert.equal(state.original,'请分析分类方法。');
  }
});
test('edits, undo, model changes, cancellation and switching chats during adoption abort delivery',async()=>{
  for(const change of [
    state=>editCandidate(state,'手工改后的候选'),
    state=>{editCandidate(state,'临时编辑');undo(state);},
    state=>setModelConfig(state,{model:'other',effort:'low'}),
    ()=>{},
    ()=>null,
  ]){
    let state=reviewed(),version=0,delivered=0;const original=state;
    await assert.rejects(adoptReviewedDraft({getState:()=>state,getEditVersion:()=>version,refresh:async()=>{
      const next=change(state);version++;
      if(next===null)state=reviewed();
      return true;
    },deliver:async()=>delivered++}),/核对期间/);
    assert.equal(delivered,0);assert.equal(original.original,'请分析分类方法。');
  }
});
test('forced context checks bypass successful cache but still coalesce concurrent checks',async()=>{
  let reads=0,version=1,complete;
  const read=createThreadContextReader({now:()=>100,read:async({threadId})=>{
    reads++;if(reads===2)await new Promise(resolve=>complete=resolve);
    return {chatId:threadId,conversationSummary:'version '+version};
  }});
  assert.match((await read({threadId:id})).conversationSummary,/1/);
  version=2;assert.match((await read({threadId:id})).conversationSummary,/1/);assert.equal(reads,1);
  const a=read({threadId:id,forceRead:true}),b=read({threadId:id,forceRead:true});
  await Promise.resolve();complete();
  assert.match((await a).conversationSummary,/2/);assert.match((await b).conversationSummary,/2/);assert.equal(reads,2);
});
test('forced context checks respect error cooldown without a model call or retry storm',async()=>{
  let reads=0;
  const read=createThreadContextReader({now:()=>100,read:async()=>{reads++;throw new Error('private diagnostic');}});
  await assert.rejects(read({threadId:id}));
  await assert.rejects(read({threadId:id,forceRead:true}),error=>!error.message.includes('private diagnostic'));
  assert.equal(reads,1);
});
test('context store forwards explicit forceRead and discloses a truncated initial background',async()=>{
  const args=[];
  const store=createContextStore({readThreadContext:async value=>{
    args.push(value);return {chatId:id,conversationSummary:'新'.repeat(7990),revision:'fresh',turnCount:5,messageCount:10,partial:false};
  }});
  const opened=store.open({scopeKey:'chat:'+id,contextPacket:{...packet,conversationSummary:'早'.repeat(9990)}});
  const updated=await store.refresh({...opened,forceRead:true});
  assert.equal(args[0].forceRead,true);assert.equal(updated.sync.partial,true);
  assert.ok(updated.contextPacket.conversationSummary.length<=10000);
  assert.match(updated.contextPacket.conversationSummary,/早期背景已截短/);
});
test('continuous typing groups undo steps; pauses and switching fields preserve distinct actions',()=>{
  const state=reviewed();
  editInput(state,'a',100);editInput(state,'ab',200);editInput(state,'abc',300);
  editInput(state,'abcd',1200);undo(state);assert.equal(state.input,'abc');
  undo(state);assert.equal(state.input,'请分析分类方法。');
  editManualContext(state,'一个补充',2000);editCandidate(state,'一个候选',2050);
  undo(state);assert.equal(state.manualContext,'一个补充');assert.notEqual(state.candidate,'一个候选');
  undo(state);assert.equal(state.manualContext,'');
});
test('long editing histories stay bounded without truncating original or current draft',()=>{
  const original=' 原文\n'+ '原'.repeat(12000)+'\n尾部限制 ';
  const state=createState({scopeKey:'long',initialPrompt:original});
  const token=beginRequest(state,'long');applyResult(state,token,{requestId:'long',enhanced:original});
  for(let i=0;i<100;i++)editCandidate(state,'候选'+i+'文'.repeat(23000),i*1000);
  const text=state.candidate,saved=JSON.parse(serializeState(state));
  assert.ok(saved.history.length>0);assert.ok(saved.history.length<80);
  assert.ok(JSON.stringify(saved.history).length<500100);
  const restored=hydrateState(JSON.stringify(saved),'long');
  assert.equal(restored.original,original);assert.equal(restored.candidate,text);
  assert.ok(undo(restored));restoreOriginal(restored);assert.equal(restored.input,original);
});
test('persisted inference is historical, keeps unknown evidence unknown and strips unrelated fields',()=>{
  const state=reviewed();
  recordInference(state,{model:{requested:'configured-model',runtime:null,confirmed:null,secret:'omit'},usage:{inputTokens:980,outputTokens:100,totalTokens:1080,cachedInputTokens:0,reasoningOutputTokens:null},generationId:'generation-1',newModelCalls:1,cacheStatus:'miss',elapsedMs:900,secret:'omit'});
  const restored=hydrateState(serializeState(state),state.scopeKey);
  assert.equal(restored.lastInference.restoredRecord,true);assert.deepEqual(restored.usageLedger,{});
  assert.equal(restored.lastInference.model.confirmed,null);assert.equal(restored.lastInference.usage.reasoningOutputTokens,null);
  assert.equal(restored.lastInference.secret,undefined);assert.equal(restored.lastInference.model.secret,undefined);
  const shown=usagePresentation(restored.lastInference);
  assert.match(shown.summary,/上次记录.*1,080/);
  assert.ok(shown.rows.some(row=>row.join(' ').includes('本次没有调用模型')));
  recordInference(state,{model:{requested:'configured-model'},usage:null,status:'failed'});
  const unknown=hydrateState(serializeState(state),state.scopeKey);
  assert.equal(unknown.lastInference.usage,null);
  assert.match(usagePresentation(unknown.lastInference).summary,/用量未返回/);
});
test('previous draft schema remains recoverable with exact original and undo history',()=>{
  const state=reviewed();editCandidate(state,'手工候选');
  const data=JSON.parse(serializeState(state));data.schemaVersion=2;delete data.lastInference;
  const restored=hydrateState(JSON.stringify(data),state.scopeKey);
  assert.equal(restored.original,state.original);assert.equal(restored.lastInference,null);
  assert.ok(undo(restored));assert.equal(restored.candidate,'请比较两种分类方法，仅讨论。');
});
test('sync status distinguishes first sync, read errors, paused polling and truncated recent history',()=>{
  assert.match(syncPresentation(null,{live:true}).summary,/等待首次同步/);
  const sync={status:'unchanged',turnCount:4,checkedAt:'2026-12-01T02:30:00Z',partial:true};
  assert.match(syncPresentation(sync,{live:true}).summary,/最近 4 轮.*检查.*截短/);
  assert.match(syncPresentation(sync,{live:true,enabled:false}).summary,/生成和采用前仍会检查/);
  assert.match(syncPresentation({...sync,status:'error'},{live:true}).summary,/更新暂未成功/);
  assert.match(syncPresentation(null).summary,/背景快照/);
});
