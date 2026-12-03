import test from 'node:test';
import assert from 'node:assert/strict';
import { createModelCatalog, normalizeModelOptions } from '../src/model-catalog.mjs';
import { createEnhancer, codexArgs } from '../src/enhancer.mjs';

const modelOptions = [
  { id: 'model-a', label: 'Model A', reasoningEfforts: ['low', 'high'], defaultEffort: 'low' },
  { id: 'model-b', label: 'Model B', reasoningEfforts: ['medium', 'high'], defaultEffort: 'medium' }
];
const draft = { enhanced: '请只讨论，不修改文件。', assumptions: [], changes: [] };
const request = (contextHandle, requestId, extra = {}) => ({ contextHandle, requestId, original: '只讨论，不修改。', ...extra });

test('model and effort changes reach the provider and invalidate cached results', async () => {
  const calls = [];
  const enhancer = createEnhancer({ model: 'model-a', effort: 'low', modelOptions,
    generate: async (_payload, config) => {
      calls.push({ model: config.model, effort: config.effort });
      return { draft, inference: { model: { requested: 'adapter-must-not-overwrite-request', runtime: config.model }, usage: { totalTokens: 12 } } };
    } });
  const { contextHandle } = enhancer.openContext({});
  const first = await enhancer.enhance(request(contextHandle, 'a'));
  const second = await enhancer.enhance(request(contextHandle, 'b', { model: 'model-b' }));
  const third = await enhancer.enhance(request(contextHandle, 'c', { model: 'model-b', effort: 'high' }));
  const hit = await enhancer.enhance(request(contextHandle, 'd', { model: 'model-b', effort: 'medium' }));
  assert.deepEqual(calls, [{ model: 'model-a', effort: 'low' }, { model: 'model-b', effort: 'medium' }, { model: 'model-b', effort: 'high' }]);
  assert.equal(first.inference.model.requested, 'model-a');
  assert.equal(second.inference.model.requested, 'model-b');
  assert.equal(third.inference.requestedEffort, 'high');
  assert.equal(hit.inference.cacheStatus, 'hit'); assert.equal(hit.inference.newModelCalls, 0);
  assert.equal(hit.inference.generationId, second.inference.generationId);
});

test('unsupported model/effort and request-id reuse fail before provider invocation', async () => {
  let calls = 0;
  const enhancer = createEnhancer({ model: 'model-a', modelOptions, generate: async () => { calls++; return draft; } });
  const { contextHandle } = enhancer.openContext({});
  await assert.rejects(enhancer.enhance(request(contextHandle, 'bad-model', { model: 'not-listed' })), /不在当前目录/);
  await assert.rejects(enhancer.enhance(request(contextHandle, 'bad-effort', { model: 'model-b', effort: 'low' })), /不适用/);
  await assert.rejects(enhancer.enhance(request(contextHandle, 'bad-format', { model: '--other-option' })), /格式/);
  assert.equal(calls, 0);
  await enhancer.enhance(request(contextHandle, 'same'));
  await assert.rejects(enhancer.enhance(request(contextHandle, 'same', { model: 'model-b' })), /请求标识/);
  assert.equal(calls, 1);
});

test('cancelled selected-model request retains its own configuration and never starts after early cancel', async () => {
  let calls = 0;
  const enhancer = createEnhancer({ model: 'model-a', modelOptions, generate: async () => { calls++; return draft; } });
  const { contextHandle } = enhancer.openContext({});
  const pending = enhancer.enhance(request(contextHandle, 'cancel', { model: 'model-b', effort: 'high' }));
  enhancer.cancel({ contextHandle, requestId: 'cancel' });
  await assert.rejects(pending, error => error.inference.model.requested === 'model-b' && error.inference.requestedEffort === 'high' && error.inference.newModelCalls === 0);
  await new Promise(resolve => setImmediate(resolve)); assert.equal(calls, 0);
});

test('catalog filters hidden/non-text models, keeps service efforts and excludes delegation-only ultra', () => {
  const found = normalizeModelOptions([
    { model: 'text-model', displayName: 'Text', defaultReasoningEffort: 'high', supportedReasoningEfforts: [{ reasoningEffort: 'low' }, { reasoningEffort: 'high' }, { reasoningEffort: 'ultra' }] },
    { model: 'hidden-model', hidden: true },
    { model: 'image-only', inputModalities: ['image'] },
    { model: 'text-model' }, { model: 'bad model' }
  ]);
  assert.deepEqual(found, [{ id: 'text-model', label: 'Text', reasoningEfforts: ['low', 'high'], defaultEffort: 'high', availability: 'discovered' }]);
});

test('concurrent status/catalog loads share discovery and both return a complete snapshot', async () => {
  let calls = 0, resolveFound;
  const catalog = createModelCatalog({ configuredModel: 'model-a', discover: () => { calls++; return new Promise(resolve => { resolveFound = resolve; }); } });
  const first = catalog.refresh(), second = catalog.refresh();
  await Promise.resolve(); assert.equal(calls, 1); resolveFound(modelOptions);
  const results = await Promise.all([first, second]);
  assert.equal(results[0].modelOptions.length, 2); assert.deepEqual(results[0], results[1]);
});

test('failed catalog refresh removes stale alternate options and preserves configured fallback honestly', async () => {
  let now = 0, fail = false;
  const catalog = createModelCatalog({ configuredModel: 'model-a', configuredEffort: 'low', now: () => now, ttlMs: 10,
    discover: async () => { if (fail) throw new Error('no connection'); return modelOptions; } });
  await catalog.refresh(); assert.equal(catalog.resolve({ model: 'model-b' }).effort, 'medium');
  fail = true; now = 10;
  const result = await catalog.refresh();
  assert.equal(result.modelOptions.length, 1); assert.equal(result.modelOptions[0].availability, 'configured');
  assert.match(result.modelCatalogNote, /无法读取/);
  assert.throws(() => catalog.resolve({ model: 'model-b' }), /不在当前目录/);
  assert.deepEqual(catalog.resolve(), { model: 'model-a', effort: 'low' });
});

test('fake model adapters and API mode never discover external model options by default', async () => {
  const mocked = createEnhancer({ generate: async () => draft });
  assert.equal((await mocked.status()).modelOptions[0].availability, 'configured');
  let calls = 0;
  const catalog = createModelCatalog({ backend: 'openai', configuredModel: 'api-model', discover: async () => { calls++; return modelOptions; } });
  assert.equal((await catalog.refresh()).modelOptions.length, 1); assert.equal(calls, 0);
  assert.deepEqual(catalog.resolve(), { model: 'api-model', effort: '' });
});

test('models without reasoning options omit the CLI effort override', () => {
  const catalog = createModelCatalog({ configuredModel: 'plain', modelOptions: [{ id: 'plain', reasoningEfforts: [] }] });
  assert.deepEqual(catalog.resolve(), { model: 'plain', effort: '' });
  const args = codexArgs({ model: 'plain', effort: '', schemaFile: 's', outputFile: 'o', instructionsFile: 'i' });
  assert.equal(args.some(x => x.startsWith('model_reasoning_effort=')), false);
});
