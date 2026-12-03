import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,editInput,editCandidate,beginRequest,applyResult,restoreOriginal,undo,stageText,serializeState,hydrateState,recordInference} from '../src/ui/state.mjs';
import {commitEditorText,renderEditorText} from '../src/ui/editor-input.mjs';
import {verifyGenerationSource} from '../src/ui/bridge.js';
import {usagePresentation} from '../src/ui/usage.mjs';
import {createEnhancer} from '../src/enhancer.mjs';

const first='请比较两种笔记分类方法，不修改文件。';
const second='  请解释 1.20\r\n这一指标的含义，只讨论。\n';
const make=()=>createState({scopeKey:'same-chat',contextHandle:'live',initialPrompt:first});
function complete(s,id='a'){
  const token=beginRequest(s,id);
  assert.equal(applyResult(s,token,{requestId:id,sourceOriginal:token.original,enhanced:'增强：'+token.original}),true);
  return token;
}

test('typing a new original without New question resets restore and clears only the old current candidate',()=>{
  const s=make();complete(s);editCandidate(s,'人工修改后的第一稿');
  editInput(s,second);
  assert.equal(s.original,null);assert.equal(s.input,second);assert.equal(s.candidate,'');
  assert.equal(restoreOriginal(s),false);assert.equal(s.input,second);
  assert.throws(()=>stageText(s),/先生成/);
  assert.equal(undo(s),true);assert.equal(s.input,first);assert.equal(s.candidate,'人工修改后的第一稿');assert.equal(s.original,first);
});
test('two consecutive questions each restore their own exact source, including whitespace and negatives',()=>{
  const s=make();complete(s);
  editInput(s,second);complete(s,'b');editCandidate(s,'第二问的手工稿');
  assert.equal(s.original,second);assert.equal(restoreOriginal(s),true);
  assert.equal(s.input,second);assert.equal(s.candidate,second);assert.equal(stageText(s),second);
  undo(s);assert.equal(s.candidate,'第二问的手工稿');assert.equal(s.original,second);
});
test('a late response to the previous input cannot restore its candidate or original baseline',()=>{
  const s=make(),old=beginRequest(s,'a');
  editInput(s,second);
  assert.equal(applyResult(s,old,{requestId:'a',sourceOriginal:first,enhanced:'旧稿'}),false);
  assert.equal(s.candidate,'');assert.equal(s.original,null);assert.equal(s.input,second);
  const current=beginRequest(s,'b');
  assert.equal(applyResult(s,current,{requestId:'b',sourceOriginal:first,enhanced:'错误源稿'}),false);
});
test('request snapshots reject a changed input even if a revision update was missed',()=>{
  const s=make(),token=beginRequest(s,'a');s.input=second;
  assert.equal(token.original,first);
  assert.equal(applyResult(s,token,{requestId:'a',sourceOriginal:first,enhanced:'旧稿'}),false);
});
test('current-input binding survives a reload after replacing the previous question',()=>{
  const s=make();complete(s);editInput(s,second);complete(s,'b');
  const loaded=hydrateState(serializeState(s),s.scopeKey);
  restoreOriginal(loaded);assert.equal(loaded.input,second);assert.equal(loaded.candidate,second);
});
test('legacy drafts with a stale restore baseline preserve the new input and retain old text only in undo',()=>{
  const s=make();complete(s);
  const legacy=JSON.parse(serializeState(s));legacy.schemaVersion=3;legacy.input=second;
  delete legacy.candidateOriginal;delete legacy.lastInferenceOriginal;
  const loaded=hydrateState(JSON.stringify(legacy),s.scopeKey);
  assert.equal(loaded.input,second);assert.equal(loaded.original,null);assert.equal(loaded.candidate,'');
  assert.equal(restoreOriginal(loaded),false);
  undo(loaded);assert.equal(loaded.input,second);assert.match(loaded.candidate,/增强/);
  assert.equal(loaded.original,null);assert.equal(loaded.candidateStale,true);assert.throws(()=>stageText(loaded));
});
test('IME compositionend captures committed Chinese before rendering and delayed input is idempotent',()=>{
  const s=make();complete(s);const editor={value:'新的中文问题：不要执行。'};
  renderEditorText(editor,s.input,true);
  assert.equal(editor.value,'新的中文问题：不要执行。');
  assert.equal(commitEditorText(s,editor,editInput),true);
  renderEditorText(editor,s.input,false);
  assert.equal(s.input,editor.value);assert.equal(s.original,null);assert.equal(s.candidate,'');
  const revision=s.revision;
  assert.equal(commitEditorText(s,editor,editInput),false);assert.equal(s.revision,revision);
  complete(s,'ime');restoreOriginal(s);assert.equal(s.input,'新的中文问题：不要执行。');
});
test('generation reads committed textarea content even when a change event has not reached state',()=>{
  const s=make();complete(s);const editor={value:second};
  assert.equal(commitEditorText(s,editor,editInput),true);
  const token=beginRequest(s,'b');assert.equal(token.original,second);assert.equal(s.original,second);
});
test('background and focus renders cannot erase committed text whose input event is still pending',()=>{
  const s=make(),editor={value:first};
  renderEditorText(editor,s.input);
  editor.value=second;
  renderEditorText(editor,s.input);
  assert.equal(editor.value,second);
  commitEditorText(s,editor,editInput);
  const token=beginRequest(s,'b');
  assert.equal(token.original,second);
  renderEditorText(editor,'');assert.equal(editor.value,'','intentional state changes still render');
});
test('bridge rejects missing or mismatched source originals and preserves usage evidence for the rejected call',()=>{
  const input={requestId:'b',original:second},inference={usage:{totalTokens:123}};
  for(const sourceOriginal of [undefined,first]){
    assert.throws(()=>verifyGenerationSource({requestId:'b',sourceOriginal,enhanced:'旧结果',inference},input),error=>/不匹配/.test(error.message)&&error.inference===inference);
  }
  const result={requestId:'b',sourceOriginal:second,enhanced:'当前结果'};
  assert.equal(verifyGenerationSource(result,input),result);
});
test('backend request cache cannot reuse a previous question and every result retains the actual source',async()=>{
  const inputs=[];
  const engine=createEnhancer({generate:async payload=>{
    const input=JSON.parse(payload);inputs.push(input.original);
    return {enhanced:'增强：'+input.original,assumptions:[],changes:[]};
  }});
  const context=engine.openContext({scopeKey:'same-chat',conversationContext:'之前讨论第一问，不覆盖新的原文。'});
  const run=(original,requestId)=>engine.enhance({original,requestId,contextHandle:context.contextHandle});
  const a=await run(first,'a'),b=await run(second,'b'),cached=await run(second,'c');
  assert.deepEqual(inputs,[first,second]);assert.equal(a.sourceOriginal,first);
  assert.equal(b.sourceOriginal,second);assert.equal(b.enhanced,'增强：'+second);
  assert.equal(cached.sourceOriginal,second);assert.equal(cached.inference.cacheStatus,'hit');
  const s=make();editInput(s,second);const token=beginRequest(s,'c');
  verifyGenerationSource(cached,{requestId:token.id,original:token.original});
  assert.equal(applyResult(s,token,cached),true);restoreOriginal(s);assert.equal(s.input,second);
});
test('a failed new generation leaves no old candidate and can restore the latest source',async()=>{
  const s=make();complete(s);editInput(s,second);
  const token=beginRequest(s,'b');
  try { throw new Error('Synthetic failure'); } catch { s.pending=null; }
  assert.equal(s.candidate,'');assert.equal(s.original,token.original);
  restoreOriginal(s);assert.equal(s.candidate,second);
});
test('old and late usage is visibly historical after changing the original',()=>{
  const s=make();const token=complete(s);
  editInput(s,second);
  recordInference(s,{model:{requested:'configured'},usage:{totalTokens:123}},token.original);
  const shown=usagePresentation({...s.lastInference,previousQuestion:s.lastInferenceOriginal!==s.input});
  assert.match(shown.summary,/上次增强/);assert.doesNotMatch(shown.summary,/本次 123/);
  const loaded=hydrateState(serializeState(s),s.scopeKey);assert.equal(loaded.lastInferenceOriginal,first);
});
