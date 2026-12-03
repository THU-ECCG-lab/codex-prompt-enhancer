import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, editInput, editCandidate, editContext, bindContext, acceptInitialPrompt, beginRequest, applyResult, recordInference, restoreOriginal, undo, clearDraft, stageText, serializeState, hydrateState, diffText } from '../src/ui/state.mjs';

test('exact original survives enhancement, manual edits, restore and undo', () => {
  const raw = '请保留  1.20\r\n只讨论，不执行。\n';
  const s = createState({ scopeKey: 'chat-a', initialPrompt: raw });
  const token = beginRequest(s, 'r1');
  assert.equal(applyResult(s, token, { requestId: 'r1', enhanced: '请讨论方案。', assumptions: [], changes: [] }), true);
  editCandidate(s, '我又手动编辑了。');
  restoreOriginal(s);
  assert.equal(s.input, raw); assert.equal(s.candidate, raw); assert.equal(s.original, raw);
  assert.equal(undo(s), true); assert.equal(s.candidate, '我又手动编辑了。'); assert.equal(s.original, raw);
});
test('editing input invalidates an outstanding model result', () => {
  const s = createState({ scopeKey: 'chat-a', initialPrompt: '第一句' });
  const token = beginRequest(s, 'r1'); editInput(s, '第二句');
  assert.equal(applyResult(s, token, { requestId: 'r1', enhanced: '过期结果' }), false);
  assert.equal(s.input, '第二句'); assert.equal(s.candidate, '');
});
test('restoring original invalidates late responses', () => {
  const s = createState({ scopeKey: 'chat-a', initialPrompt: '原话' });
  const token = beginRequest(s, 'r1'); restoreOriginal(s);
  assert.equal(applyResult(s, token, { requestId: 'r1', enhanced: '迟到的增强' }), false);
  assert.equal(s.candidate, '原话');
});
test('results cannot cross scope boundaries or request identities', () => {
  const a = createState({ scopeKey: 'chat-a', initialPrompt: 'A' });
  const b = createState({ scopeKey: 'chat-b', initialPrompt: 'B' });
  const ta = beginRequest(a, 'r1'); beginRequest(b, 'r1');
  assert.equal(applyResult(b, ta, { requestId: 'r1', enhanced: 'A result' }), false);
  assert.equal(applyResult(a, ta, { requestId: 'r2', enhanced: 'wrong ID' }), false);
  assert.equal(b.candidate, '');
});
test('changes to context or project selection invalidate results', () => {
  const s = createState({ scopeKey: 'chat-a', initialPrompt: '问题' });
  const token = beginRequest(s, 'r1'); editContext(s, { conversationContext: '新背景', includeProject: false });
  assert.equal(applyResult(s, token, { requestId: 'r1', enhanced: '旧背景的稿' }), false);
});
test('stage is explicit text retrieval and refuses stale or pending drafts', () => {
  const s = createState({ scopeKey: 'chat-a', initialPrompt: '问题' });
  assert.throws(() => stageText(s));
  const token = beginRequest(s, 'r1');
  applyResult(s, token, { requestId: 'r1', enhanced: '候选' });
  assert.equal(stageText(s), '候选');
  assert.equal(Object.keys(s).some(k => /send|execute/i.test(k)), false);
  editInput(s, '新问题'); assert.throws(() => stageText(s), /先生成或填写/);
  editCandidate(s, '审阅过的候选'); assert.equal(stageText(s), '审阅过的候选');
  beginRequest(s, 'r2'); assert.throws(() => stageText(s), /等待/);
});
test('persistence retains exact originals and rejects another scope', () => {
  const s = createState({ scopeKey: 'chat-a', initialPrompt: '\t原话\r\n' }); beginRequest(s, 'r1');
  const encoded = serializeState(s); const restored = hydrateState(encoded, 'chat-a');
  assert.equal(restored.original, '\t原话\r\n'); assert.equal(restored.pending, null);
  assert.throws(() => hydrateState(encoded, 'chat-b'), /不匹配/);
});
test('new question clears baseline but undo restores it', () => {
  const s = createState({ scopeKey: 'chat-a', initialPrompt: '旧问题' }); beginRequest(s, 'r1');
  clearDraft(s); editInput(s, '新问题'); beginRequest(s, 'r2'); assert.equal(s.original, '新问题');
  undo(s); undo(s); assert.equal(s.input, '旧问题'); assert.equal(s.original, '旧问题');
});
test('diff round trips original and candidate including untrusted markup', () => {
  const original = '<img src=x> 数字 1.20\n'; const candidate = '<script>alert(1)</script> 数字 1.20\n';
  const diff = diffText(original, candidate);
  assert.equal(diff.filter(x => x.type !== 'add').map(x => x.text).join(''), original);
  assert.equal(diff.filter(x => x.type !== 'remove').map(x => x.text).join(''), candidate);
});
test('long input uses bounded diff fallback', () => {
  const a = '甲'.repeat(600); const b = '乙'.repeat(600);
  assert.deepEqual(diffText(a, b), [{ type: 'remove', text: a }, { type: 'add', text: b }]);
});

test('a new context handle invalidates a pending result in the same chat', () => {
  const s = createState({ scopeKey: 'chat-a', initialPrompt: '问题', contextHandle: 'context-a' });
  const token = beginRequest(s, 'r1');
  bindContext(s, { contextHandle: 'context-b', contextPacket: { projectSummary: '另一个项目' } });
  assert.equal(applyResult(s, token, { requestId: 'r1', enhanced: '旧项目结果' }), false);
});
test('manual candidate edits survive a late model response', () => {
  const s = createState({ scopeKey: 'chat-a', initialPrompt: '问题' });
  const token = beginRequest(s, 'r1'); editCandidate(s, '人工审阅稿');
  assert.equal(applyResult(s, token, { requestId: 'r1', enhanced: '迟到结果' }), false);
  assert.equal(s.candidate, '人工审阅稿');
});
test('usage is recorded once even for stale responses and stays independent from undo', () => {
  const s = createState({ scopeKey: 'chat-a', initialPrompt: '问题', contextHandle: 'live-capability' });
  const token = beginRequest(s, 'r1'); editInput(s, '新的问题');
  const inference = { generationId: 'gen-1', newModelCalls: 1, usage: { totalTokens: 123 }, cacheStatus: 'miss' };
  recordInference(s, inference);
  assert.equal(applyResult(s, token, { requestId: 'r1', enhanced: '旧结果', inference }), false);
  restoreOriginal(s); undo(s);
  recordInference(s, { ...inference, newModelCalls: 0, cacheStatus: 'hit' });
  assert.equal(Object.keys(s.usageLedger).length, 1);
  assert.equal(s.usageLedger['gen-1'].usage.totalTokens, 123);
  const encoded = serializeState(s);
  assert.ok(!encoded.includes('live-capability'));
  const restored = hydrateState(encoded, 'chat-a');
  assert.equal(restored.contextHandle, '');
  assert.deepEqual(restored.usageLedger, {});
});
test('a new explicit question replaces a saved draft but is recoverable with undo', () => {
  const s = createState({ scopeKey: 'chat-a', initialPrompt: '旧问题' });
  const old = beginRequest(s, 'old'); applyResult(s, old, { requestId: 'old', enhanced: '旧候选' });
  assert.equal(acceptInitialPrompt(s, ''), false); assert.equal(s.candidate, '旧候选');
  assert.equal(acceptInitialPrompt(s, '新的  1.20\r\n问题'), true);
  assert.equal(s.original, null); assert.equal(s.candidate, '');
  beginRequest(s, 'new'); restoreOriginal(s); assert.equal(s.input, '新的  1.20\r\n问题');
  undo(s); undo(s); assert.equal(s.input, '旧问题'); assert.equal(s.candidate, '旧候选'); assert.equal(s.original, '旧问题');
});
