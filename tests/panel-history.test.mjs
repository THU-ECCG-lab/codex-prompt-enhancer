import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,editInput,editCandidate,editFixedConstraints,restoreTextPreview,undo,stageText,acknowledgeCandidate,hydrateState,serializeState,beginRequest} from '../src/ui/state.mjs';
import {translateUI} from '../src/ui/i18n.mjs';
test('Restore a previous pair in the same chat, keep current constraints and require review even after reopening',()=>{
 const s=createState({scopeKey:'chat:test',initialPrompt:'first'});
 editCandidate(s,'draft'); editInput(s,'new input'); editFixedConstraints(s,'specific');
 const prev=s.history.find(h=>h.candidate==='draft');
 assert(restoreTextPreview(s,prev));assert.equal(s.fixedConstraints,'specific');assert.equal(s.input,'first');
 assert.throws(()=>stageText(s));const loaded=hydrateState(serializeState(s),s.scopeKey);
 assert.equal(loaded.candidate,'draft');assert.throws(()=>stageText(loaded));assert(acknowledgeCandidate(loaded));assert.equal(stageText(loaded),'draft');
 assert(undo(s));assert.equal(s.input,'new input');assert.equal(s.fixedConstraints,'specific');
});
test('Cross-chat and pending requests refuse history restores',()=>{
 const a=createState({scopeKey:'a',initialPrompt:'old'}),b=createState({scopeKey:'b',initialPrompt:'other'});
 editInput(a,'new');assert(!restoreTextPreview(b,a.history[0]));assert.equal(b.input,'other');
 beginRequest(a,'pending');assert(!restoreTextPreview(a,a.history[0]));assert.equal(a.input,'new')
});
test('Motion notifications are translated as interface text',()=>{
 for (const m of ['已停止本次等待，原文已保留。','已恢复历史文字，请核对后再采用。可撤销。','原词已加入固定约束，未调用增强。'])assert.doesNotMatch(translateUI(m,'en',{diagnostic:true}),/[\u3400-\u9fff]/)
});
