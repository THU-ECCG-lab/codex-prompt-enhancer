import test from 'node:test';
import assert from 'node:assert/strict';
import {translateUI,createUiTranslator,applyStaticTranslations} from '../src/ui/i18n.mjs';
import {LANGUAGE_KEY,PREFERENCES_KEY,normalizeLanguage,readPreferences} from '../src/ui/preferences.mjs';
import {usagePresentation,modelEvidence} from '../src/ui/usage.mjs';
import {syncPresentation} from '../src/ui/sync-status.mjs';
import {createState,editFixedConstraints,editManualContext,beginRequest,applyResult,effectiveConversation,serializeState} from '../src/ui/state.mjs';

function node(id='',textContent='') {
  return {id,textContent,attributes:{},childNodes:[],setAttribute(name,value){this.attributes[name]=value;}};
}
test('language preference is separate and defaults to Chinese without changing existing preference shape',()=>{
  assert.equal(normalizeLanguage(null),'zh-CN');assert.equal(normalizeLanguage('fr'),'zh-CN');assert.equal(normalizeLanguage('en'),'en');
  assert.notEqual(LANGUAGE_KEY,PREFERENCES_KEY);
  assert.deepEqual(readPreferences('{"theme":"dark","model":"fixture","effort":"low","language":"en"}'),{theme:'dark',model:'fixture',effort:'low'});
});
test('explicit static selectors translate labels, placeholders and ARIA while preserving nested counters and editor values',()=>{
  const title=node(),restore=node('restoreOriginal'),original=node('originalInput');original.value='原文  1.20\r\n不执行。';
  const prefix={nodeType:3,textContent:'固定约束 '},counter=node('fixedCount','18 / 1500'),summary=node();summary.childNodes=[prefix,counter];
  const project=node('projectName','项目标题：固定约束'),source=node('contextSources','来源标题：原文'),assumptions=node('assumptions','模型给出的假设');
  const table=new Map([['h1',[title]],['#restoreOriginal',[restore]],['#originalInput',[original]],['#fixedDetails > summary',[summary]]]);
  const root={documentElement:{lang:'zh-CN'},title:'提问增强',querySelectorAll:selector=>table.get(selector)||[]};
  const before=JSON.stringify({value:original.value,project:project.textContent,source:source.textContent,assumptions:assumptions.textContent});
  applyStaticTranslations(root,'en');
  assert.equal(title.textContent,'Prompt enhancer');assert.equal(restore.textContent,'Restore original');
  assert.match(original.attributes.placeholder,/Write your question/);
  assert.equal(prefix.textContent,'Standing instructions ');assert.equal(counter.textContent,'18 / 1500');
  assert.equal(root.documentElement.lang,'en');assert.equal(root.title,'Prompt enhancer');
  assert.equal(JSON.stringify({value:original.value,project:project.textContent,source:source.textContent,assumptions:assumptions.textContent}),before);
  applyStaticTranslations(root,'zh-CN');
  assert.equal(title.textContent,'提问增强');assert.equal(prefix.textContent,'固定约束 ');
  assert.equal(original.value,'原文  1.20\r\n不执行。');
});
test('controlled dynamic copy switches in both directions and retains counters, target and diagnostic meaning',()=>{
  const ui=createUiTranslator();const connection=node('connectionText'),status=node('candidateStatus'),count=node('originalCount'),target=node('draftTarget'),notice=node('notice');
  ui.write(connection,'已连接');ui.write(status,'原话、背景或模型有变化，需重新核对');ui.write(count,'17 字');
  ui.write(target,'仅加入当前活动聊天草稿。请核对聊天，再手动发送。');
  ui.write(notice,'后台返回的新诊断：保留这段原文',{diagnostic:true});
  ui.setLanguage('en');
  assert.equal(connection.textContent,'Connected');assert.match(status.textContent,/review again/);
  assert.equal(count.textContent,'17 characters');assert.match(target.textContent,/currently active chat draft/);assert.match(target.textContent,/manually/);
  assert.equal(notice.textContent,'Service message (original): 后台返回的新诊断：保留这段原文');
  ui.setLanguage('zh-CN');assert.equal(connection.textContent,'已连接');assert.equal(count.textContent,'17 字');
  assert.equal(notice.textContent,'后台返回的新诊断：保留这段原文');
  assert.equal(ui.setLanguage('zh-CN'),false);ui.dispose();
});
test('interface language does not enter drafts or generation payload and requires no model or network calls',()=>{
  const state=createState({scopeKey:'fixture',initialPrompt:'请保留  1.20 mg。Only discuss; do not execute.',conversationContext:'中文项目背景'});
  editFixedConstraints(state,'只讨论，不修改文件。');editManualContext(state,'本次关注 A。');
  applyResult(state,beginRequest(state,'r'),{requestId:'r',enhanced:'请讨论 1.20 mg。',assumptions:['模型原文'],changes:['模型改写说明']});
  const payload=()=>({original:state.input,conversationContext:effectiveConversation(state),includeProject:state.includeProject});
  const before={state:serializeState(state),payload:JSON.stringify(payload())};
  let calls=0;const prior=globalThis.fetch;globalThis.fetch=()=>{calls++;throw new Error('Unexpected network call');};
  try {
    const ui=createUiTranslator();const button=node('enhance');
    ui.write(button,'生成增强稿');ui.setLanguage('en');ui.setLanguage('zh-CN');
    assert.equal(calls,0);
    assert.equal(serializeState(state),before.state);assert.equal(JSON.stringify(payload()),before.payload);
    assert.equal(state.assumptions[0],'模型原文');assert.equal(state.changes[0],'模型改写说明');
  } finally {globalThis.fetch=prior;}
});
test('English usage preserves actual model evidence, historical labels, unknown tokens and subset meanings',()=>{
  assert.equal(modelEvidence({confirmed:'fixture-actual'},'en'),'Service returned: fixture-actual');
  const inference={model:{runtime:'fixture-runtime'},usage:{totalTokens:120,inputTokens:100,outputTokens:20,cachedInputTokens:40,reasoningOutputTokens:null},elapsedMs:900,previousQuestion:true};
  const view=usagePresentation(inference,'configured-model','en');
  assert.match(view.summary,/CLI reported: fixture-runtime/);assert.match(view.summary,/Earlier question/);
  assert.match(view.rows.find(row=>row[0]==='Call')[1],/different original/);
  assert.equal(view.rows.find(row=>row[0]==='Cached input (included in input)')[1],'40');
  assert.equal(view.rows.find(row=>row[0]==='Reasoning output (included in output)')[1],'Not reported');
  assert.match(usagePresentation({...inference,previousQuestion:false,cacheStatus:'hit'},'','en').summary,/0 new calls/);
  assert.match(usagePresentation({...inference,restoredRecord:true},'','en').summary,/Saved record/);
  assert.match(usagePresentation(inference).summary,/上次增强/);
});
test('English sync distinguishes snapshots, pause, failure, truncation and mandatory reload',()=>{
  assert.match(syncPresentation({mode:'snapshot'},{language:'en'}).summary,/snapshot/);
  assert.match(syncPresentation({},{live:true,enabled:false,language:'en'}).summary,/paused/);
  assert.match(syncPresentation({status:'error'},{live:true,language:'en'}).summary,/previous context kept/);
  assert.match(syncPresentation({status:'synced',turnCount:5,partial:true},{live:true,language:'en'}).summary,/Latest 5 turns.*shortened/);
  assert.match(syncPresentation({requiresReload:true},{live:true,refreshing:true,language:'en'}).summary,/exit unconfirmed/);
  assert.match(syncPresentation({requiresReload:true}).summary,/退出未确认/);
});
test('dynamic resource and intent templates translate without changing embedded numbers or evidence',()=>{
  assert.equal(translateUI('2 项改动 · 3 项假设','en'),'2 changes · 3 assumptions');
  assert.equal(translateUI('1 项改动 · 1 项假设','en'),'1 change · 1 assumption');
  assert.equal(translateUI('1 字','en'),'1 character');
  assert.match(translateUI('1 项待澄清 · 发送前点此核对','en'),/^1 point to clarify/);
  assert.match(translateUI('1 项意图变化提示 · 仅供核对','en'),/^1 possible intent change ·/);
  assert.match(syncPresentation({status:'synced',turnCount:1},{live:true,language:'en'}).summary,/Latest 1 turn ·/);
  assert.match(translateUI('3 项意图变化提示 · 仅供核对','en'),/3 possible intent changes/);
  const resources='本面板内存中保留 2 / 3 个聊天状态；本聊天撤销 7 / 80 步，历史上限 500000 序列化字符；调用去重记录 8 / 64 条。这里不是进程 RAM 实测；同步仍每 10 秒检查，背景不变不重存整份草稿。';
  const result=translateUI(resources,'en');assert.match(result,/2\/3/);assert.match(result,/7\/80/);assert.match(result,/8\/64/);assert.match(result,/not measured process RAM/);
  assert.match(translateUI('可能把计划或待验证内容写成已完成，请核对证据状态。','en'),/evidence status/);
  assert.match(translateUI('背景暂未更新，尚未加入草稿；请更新背景后再采用。','en',{diagnostic:true}),/no draft was inserted/);
});


test('timeout diagnostics distinguish model connection from panel transport in English',()=>{
  const timeout='增强超时；Codex 报告网络连接或重连异常；主聊天与独立增强进程的连接设置可能不同，原文已保留。已请求停止；原文已保留，用量可能尚未返回。';
  const result=translateUI(timeout,'en',{diagnostic:true});
  assert.match(result,/network or reconnect/);assert.match(result,/usage may be unreported/);assert.doesNotMatch(result,/[㐀-鿿]/);
  assert.match(translateUI('本机 Codex CLI · 仅记录增强调用，不包括主聊天和后续正式任务。','en'),/Local Codex CLI/);
  assert.equal(translateUI('复制脱敏诊断','en'),'Copy safe diagnostics');
});
