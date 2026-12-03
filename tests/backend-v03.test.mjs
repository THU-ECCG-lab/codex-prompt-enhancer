import test from 'node:test';
import assert from 'node:assert/strict';
import { createEnhancer, codexArgs, codexFailureMessage } from '../src/enhancer.mjs';
import { createContextStore } from '../src/context-store.mjs';
import { createResultCache } from '../src/request-cache.mjs';
import { createCodexTelemetry, normalizeUsage } from '../src/usage.mjs';

const draft = { enhanced: '请先讨论 2 种分类方法，不修改文件。', assumptions: [], changes: [] };
const generated = { draft, inference: { model: { requested: 'test', runtime: 'test-runtime', confirmed: null }, usage: { inputTokens: 100, outputTokens: 20, totalTokens: 120, cachedInputTokens: 50, reasoningOutputTokens: 0 } } };
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { resolve, reject, promise }; };
const request = (contextHandle, requestId, extra = {}) => ({ contextHandle, requestId, original: '先讨论，不修改文件。', ...extra });

test('same scope concurrent requests share a generation and each caller retains its request id', async () => {
  const wait = deferred(); let calls = 0;
  const enhancer = createEnhancer({ generate: () => { calls++; return wait.promise; } });
  const { contextHandle } = enhancer.openContext({ scopeKey: 'real-chat-a' });
  const first = enhancer.enhance(request(contextHandle, 'one'));
  const second = enhancer.enhance(request(contextHandle, 'two'));
  await Promise.resolve(); assert.equal(calls, 1); wait.resolve(generated);
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a.requestId, 'one'); assert.equal(b.requestId, 'two');
  assert.equal(a.inference.generationId, b.inference.generationId);
  assert.equal(a.inference.cacheStatus, 'miss'); assert.equal(b.inference.cacheStatus, 'shared');
  assert.equal(a.inference.newModelCalls, 1); assert.equal(b.inference.newModelCalls, 0);
  assert.deepEqual(b.inference.usage, generated.inference.usage);
});

test('cache is isolated by scope, exact original and effective context', async () => {
  let calls = 0;
  const enhancer = createEnhancer({ generate: async () => { calls++; return generated; } });
  const a = enhancer.openContext({ scopeKey: 'chat-a', contextPacket: { conversationSummary: '读书', projectId: 'books' } });
  const same = enhancer.openContext({ scopeKey: 'chat-a', contextPacket: { conversationSummary: '读书', projectId: 'books' } });
  const b = enhancer.openContext({ scopeKey: 'chat-b', contextPacket: { conversationSummary: '读书', projectId: 'books' } });
  await enhancer.enhance(request(a.contextHandle, 'a1'));
  const hit = await enhancer.enhance(request(same.contextHandle, 'a2'));
  assert.equal(hit.inference.cacheStatus, 'hit'); assert.equal(hit.inference.newModelCalls, 0); assert.equal(calls, 1);
  await enhancer.enhance(request(b.contextHandle, 'b1'));
  await enhancer.enhance(request(a.contextHandle, 'a3', { original: '先讨论，不修改文件。 ' }));
  await enhancer.enhance(request(a.contextHandle, 'a4', { conversationContext: '改为写作项目' }));
  assert.equal(calls, 4);
  assert.notEqual(enhancer.openContext({}).scopeKey, enhancer.openContext({}).scopeKey);
});

test('forced regeneration bypasses cache but double clicks share the new call', async () => {
  let calls = 0; const wait = deferred();
  const enhancer = createEnhancer({ generate: () => ++calls === 1 ? generated : wait.promise });
  const { contextHandle } = enhancer.openContext({});
  const first = await enhancer.enhance(request(contextHandle, 'base'));
  const a = enhancer.enhance(request(contextHandle, 'force-a', { forceRegenerate: true }));
  const b = enhancer.enhance(request(contextHandle, 'force-b', { forceRegenerate: true }));
  await Promise.resolve(); assert.equal(calls, 2); wait.resolve(generated);
  const [ra, rb] = await Promise.all([a, b]);
  assert.notEqual(first.inference.generationId, ra.inference.generationId);
  assert.equal(ra.inference.generationId, rb.inference.generationId);
  const replay = await enhancer.enhance(request(contextHandle, 'force-a', { forceRegenerate: true }));
  assert.equal(calls, 2); assert.equal(replay.inference.newModelCalls, 0);
});

test('cancelling one subscriber does not terminate another subscriber', async () => {
  const wait = deferred(); let actualSignal;
  const enhancer = createEnhancer({ generate: (_value, { signal }) => { actualSignal = signal; return wait.promise; } });
  const { contextHandle } = enhancer.openContext({});
  const a = enhancer.enhance(request(contextHandle, 'a'));
  const b = enhancer.enhance(request(contextHandle, 'b'));
  await Promise.resolve();
  enhancer.cancel({ contextHandle, requestId: 'a' });
  await assert.rejects(a, error => error.inference.usage === null && error.inference.cancelled);
  assert.equal(actualSignal.aborted, false); wait.resolve(generated);
  assert.equal((await b).enhanced, draft.enhanced);
});

test('last subscriber cancellation aborts generation and cannot populate cache', async () => {
  const wait = deferred(); let calls = 0, actualSignal;
  const enhancer = createEnhancer({ generate: (_value, { signal }) => { actualSignal = signal; return ++calls === 1 ? wait.promise : generated; } });
  const { contextHandle } = enhancer.openContext({});
  const first = enhancer.enhance(request(contextHandle, 'first'));
  await Promise.resolve(); enhancer.cancel({ contextHandle, requestId: 'first' });
  await assert.rejects(first, /取消/); assert.equal(actualSignal.aborted, true);
  wait.resolve(generated); await new Promise(resolve => setImmediate(resolve));
  const second = await enhancer.enhance(request(contextHandle, 'second'));
  assert.equal(calls, 2); assert.equal(second.inference.cacheStatus, 'miss');
});

test('invalid model output and model failure never cache, and retain reported error usage', async () => {
  let calls = 0;
  const enhancer = createEnhancer({ generate: async () => {
    calls++; if (calls === 1) { const error = new Error('provider error'); error.inference = generated.inference; throw error; }
    if (calls === 2) return { draft: { ...draft, enhanced: '' }, inference: generated.inference }; return generated;
  } });
  const { contextHandle } = enhancer.openContext({});
  await assert.rejects(enhancer.enhance(request(contextHandle, 'a')), error => error.inference.usage.totalTokens === 120);
  await assert.rejects(enhancer.enhance(request(contextHandle, 'b')), error => /有效/.test(error.message) && error.inference.usage.totalTokens === 120);
  await enhancer.enhance(request(contextHandle, 'c')); assert.equal(calls, 3);
});

test('cancellation before scheduled generation never calls the provider', async () => {
  let calls = 0;
  const enhancer = createEnhancer({ generate: async () => { calls++; return generated; } });
  const { contextHandle } = enhancer.openContext({});
  const pending = enhancer.enhance(request(contextHandle, 'early'));
  enhancer.cancel({ contextHandle, requestId: 'early' });
  await assert.rejects(pending, error => error.inference.newModelCalls === 0);
  await new Promise(resolve => setImmediate(resolve)); assert.equal(calls, 0);
});

test('context store ignores timestamp for digest, rejects missing handles and overlong summaries', () => {
  let time = 0; const store = createContextStore({ maxEntries: 2, now: () => time });
  const a = store.open({ scopeKey: 'known', contextPacket: { conversationSummary: 'same', capturedAt: 'untrusted' } });
  time++; const b = store.open({ scopeKey: 'known', contextPacket: { conversationSummary: 'same' } });
  assert.equal(a.contextRevision, b.contextRevision); assert.notEqual(a.contextPacket.capturedAt, b.contextPacket.capturedAt);
  store.open({}); assert.throws(() => store.resolve(a.contextHandle), /失效/);
  assert.throws(() => store.open({ contextPacket: { conversationSummary: 'x'.repeat(12001) } }), /过长/);
  assert.throws(() => store.resolve('bogus'), /失效/);
});

test('LRU and TTL evict cached results without changing payloads', () => {
  let time = 0; const cache = createResultCache({ maxEntries: 2, ttlMs: 10, now: () => time });
  cache.set('a', { v: 1 }); cache.set('b', { v: 2 }); cache.get('a'); cache.set('c', { v: 3 });
  assert.equal(cache.get('b'), null); const a = cache.get('a'); a.v = 99; assert.equal(cache.get('a').v, 1);
  time = 10; assert.equal(cache.get('a'), null);
});

test('usage includes cache and reasoning as subsets and unknown is not zero', () => {
  assert.deepEqual(normalizeUsage({ input_tokens: 100, cached_input_tokens: 80, output_tokens: 20, reasoning_output_tokens: 5 }),
    { inputTokens: 100, outputTokens: 20, totalTokens: 120, cachedInputTokens: 80, reasoningOutputTokens: 5 });
  assert.equal(normalizeUsage(null), null); assert.equal(normalizeUsage({}), null);
  assert.equal(normalizeUsage({ input_tokens: 100 }).outputTokens, null);
  assert.equal(normalizeUsage({ input_tokens: 100, output_tokens: 20, total_tokens: 121 }).totalTokens, 121);
  assert.equal(normalizeUsage({ input_tokens: 10, output_tokens: 2, input_tokens_details: { cached_tokens: 5 } }).cachedInputTokens, 5);
});

test('model evidence distinguishes requested, runtime and service confirmed fields', () => {
  const t = createCodexTelemetry('requested'); assert.equal(t.snapshot().model.confirmed, null);
  t.stderr('startup\nmodel: runtime-name\n');
  t.event({ type: 'turn.completed', usage: { input_tokens: 10, output_tokens: 2 } });
  assert.equal(t.snapshot().model.runtime, 'runtime-name'); assert.equal(t.snapshot().model.confirmed, null);
  assert.equal(t.snapshot().usage.totalTokens, 12);
  t.event({ type: 'response.completed', response: { model: 'service-name' } }); assert.equal(t.snapshot().model.confirmed, 'service-name');
});

test('lean options affect only invocation and baseline omits the replacement', () => {
  const params = { model: 'gpt-6.2-sol', effort: 'low', schemaFile: 'schema', outputFile: 'output', instructionsFile: 'C:\\a b\\editor.md' };
  const lean = codexArgs(params), baseline = codexArgs({ ...params, lean: false });
  assert.ok(lean.includes('skills.include_instructions=false')); assert.ok(lean.includes('skills.max_context_tokens=256'));
  assert.ok(lean.includes('model_instructions_file="C:\\\\a b\\\\editor.md"'));
  assert.ok(!baseline.some(x => x.startsWith('model_instructions_file')));
  assert.ok(lean.includes('--ignore-user-config')); assert.ok(lean.includes('features.shell_tool=false'));
});

test('unsupported model settings produce a configuration error without a network retry', async () => {
  assert.match(codexFailureMessage("HTTP 400 Unsupported value: 'none' is not supported with gpt-6.2-sol"), /配置不受支持/);
  assert.match(codexFailureMessage('401 authentication failed'), /登录/);
  assert.match(codexFailureMessage('connection reset'), /网络/);
  const enhancer = createEnhancer({ generate: async () => generated });
  assert.equal((await enhancer.status()).requestedEffort, process.env.PROMPT_CODEX_EFFORT || 'low');
});
