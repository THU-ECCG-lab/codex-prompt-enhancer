import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,bindContext,editManualContext,editInput,acceptInitialPrompt,effectiveConversation,beginRequest,applyResult,restoreOriginal,undo,stageText,serializeState,hydrateState} from '../src/ui/state.mjs';
const packet = text => ({conversationSummary:text,projectSummary:'项目',capturedAt:'2026-12-01T00:00:00Z'});
test('remounting the same opening tool result cannot overwrite the next question',()=>{
  const s=createState({scopeKey:'panel:a',initialPrompt:'最初问题'});
  editInput(s,'下一问  1.20');
  const restored=hydrateState(serializeState(s),'panel:a');
  assert.equal(acceptInitialPrompt(restored,'最初问题'),false);
  assert.equal(restored.input,'下一问  1.20');
  assert.equal(acceptInitialPrompt(restored,'明确新开的问题'),true);
});
test('poll metadata does not invalidate a reviewed candidate but fresh text does',()=>{
  const s=createState({scopeKey:'panel:a',initialPrompt:'原话'});
  bindContext(s,{contextHandle:'a',contextPacket:packet('旧背景')});
  applyResult(s,beginRequest(s,'1'),{requestId:'1',enhanced:'候选'});
  const revision=s.revision;
  bindContext(s,{contextHandle:'a',contextPacket:{...packet('旧背景'),capturedAt:'2026-12-01T01:00:00Z'}});
  assert.equal(s.revision,revision);assert.equal(stageText(s),'候选');
  bindContext(s,{contextHandle:'a',contextPacket:packet('新背景')});
  assert.throws(()=>stageText(s));
});
test('handle recovery preserves reviewed candidate but invalidates pending old capability',()=>{
  const s=createState({scopeKey:'panel:a',initialPrompt:'原话'});
  bindContext(s,{contextHandle:'a',contextPacket:packet('背景')});
  applyResult(s,beginRequest(s,'1'),{requestId:'1',enhanced:'候选'});
  bindContext(s,{contextHandle:'b',contextPacket:packet('背景')});
  assert.equal(stageText(s),'候选');
  const pending=beginRequest(s,'2');
  bindContext(s,{contextHandle:'c',contextPacket:packet('背景')});
  assert.equal(applyResult(s,pending,{requestId:'2',enhanced:'旧响应'}),false);
});
test('manual background survives automatic sync and undo cannot restore stale live context',()=>{
  const s=createState({scopeKey:'panel:a',initialPrompt:'原话'});
  bindContext(s,{contextHandle:'a',contextPacket:packet('旧背景')});
  editManualContext(s,'保留  1.20，不执行');
  applyResult(s,beginRequest(s,'1'),{requestId:'1',enhanced:'旧候选'});
  bindContext(s,{contextHandle:'a',contextPacket:packet('新背景')});
  restoreOriginal(s);undo(s);
  assert.equal(s.conversationContext,'新背景');assert.equal(s.manualContext,'保留  1.20，不执行');
  assert.match(effectiveConversation(s),/新背景/);assert.match(effectiveConversation(s),/保留  1.20/);
  assert.throws(()=>stageText(s));
  const restored=hydrateState(serializeState(s),'panel:a');
  assert.equal(restored.input,'原话');assert.equal(restored.manualContext,s.manualContext);
  assert.equal(restored.contextHandle,'');assert.equal(restored.contextPacket.conversationSummary,'新背景');
});
