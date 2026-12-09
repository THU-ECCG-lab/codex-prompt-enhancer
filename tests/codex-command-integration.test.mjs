import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { resolveCodexCommand } from '../src/codex-command.mjs';
import { createMcp } from '../src/server.mjs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { PassThrough, Writable } from 'node:stream';
import { writeFile } from 'node:fs/promises';
import { codexGenerate, createEnhancer } from '../src/enhancer.mjs';
import { discoverCodexModels } from '../src/model-catalog.mjs';
import { readCodexThreadContext } from '../src/thread-context.mjs';

const command = { command: '/synthetic Node/node', argsPrefix: ['/synthetic npm 中文/bin/codex.js'], kind: 'npm' };
const id = '00000000-0000-4000-8000-000000000001';
const fakeChild = () => {
  const child = new EventEmitter();
  child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
  child.kill = () => { queueMicrotask(() => child.emit('close', 0)); return true; };
  return child;
};
function assertInvocation(binary, args, options, suffix) {
  assert.equal(binary, command.command); assert.deepEqual(args, [...command.argsPrefix, ...suffix]);
  assert.equal(options.shell, false);
}
function protocolSpawn() {
  return (binary, args, options) => {
    assertInvocation(binary, args, options, ['app-server', '--listen', 'stdio://']);
    const child = fakeChild();
    child.stdin.once('finish', () => queueMicrotask(() => child.emit('close', 0)));
    child.stdin = new Writable({ write(chunk, _encoding, done) {
      const request = JSON.parse(chunk); done(); let result;
      if (request.method === 'initialize') result = {};
      if (request.method === 'model/list') result = { data: [{ model: 'synthetic-model' }] };
      if (request.method === 'thread/read') result = { thread: { id } };
      if (request.method === 'thread/turns/list') result = { data: [] };
      if (result) queueMicrotask(() => child.stdout.write(JSON.stringify({ id: request.id, result }) + '\n'));
    } });
    return child;
  };
}

test('generation prefixes the resolved npm entry and sends potentially shell-active text only on stdin', async () => {
  const original = '合成输入 & echo no | $(no) %NO% "quoted" ' + String.fromCharCode(96) + 'no';
  let received = '', calls = 0;
  const result = await codexGenerate(original, {
    resolveCommand: () => { calls++; return command; },
    spawnProcess: (binary, args, options) => {
      assert.equal(binary, command.command); assert.equal(args[0], command.argsPrefix[0]); assert.equal(args[1], 'exec');
      assert.equal(options.shell, false); assert.ok(!args.includes(original));
      const child = fakeChild(); child.stdin.on('data', chunk => { received += chunk; });
      child.stdin.on('finish', async () => {
        await writeFile(args[args.indexOf('--output-last-message') + 1], JSON.stringify({ enhanced: original, assumptions: [], changes: [] }));
        child.emit('close', 0);
      });
      return child;
    }
  });
  assert.equal(calls, 1); assert.equal(result.draft.enhanced, original); assert.ok(received.endsWith(original));
});

test('model discovery and bound thread reading use the same npm prefix without shell execution', async () => {
  const models = await discoverCodexModels({ resolveCommand: () => command, spawnProcess: protocolSpawn() });
  assert.equal(models[0].id, 'synthetic-model');
  const context = await readCodexThreadContext({ threadId: id, resolveCommand: () => command, spawnProcess: protocolSpawn() });
  assert.equal(context.chatId, id);
});

test('login readiness uses the same resolved command and does not request a model generation', async () => {
  let calls = 0;
  const enhancer = createEnhancer({ discoverModels: null, readThreadContext: null,
    readinessResolveCommand: () => command,
    readinessSpawn: (binary, args, options) => {
      calls++; assertInvocation(binary, args, options, ['login', 'status']);
      const child = fakeChild(); queueMicrotask(() => child.emit('close', 0)); return child;
    }
  });
  assert.equal((await enhancer.status()).ready, true); assert.equal(calls, 1);
});

test('invalid CLI resolution stops every runtime path before spawning', async () => {
  const failure = Object.assign(new Error('invalid configured CLI'), { code: 'CODEX_INVALID_OVERRIDE' });
  const resolveCommand = () => { throw failure; }, spawnProcess = () => assert.fail('must not spawn');
  await assert.rejects(codexGenerate('synthetic', { resolveCommand, spawnProcess }), { code: failure.code });
  await assert.rejects(discoverCodexModels({ resolveCommand, spawnProcess }), { code: failure.code });
  await assert.rejects(readCodexThreadContext({ threadId: id, resolveCommand, spawnProcess }), { code: failure.code });
  const enhancer = createEnhancer({ discoverModels: null, readThreadContext: null, readinessResolveCommand: resolveCommand, readinessSpawn: spawnProcess });
  assert.equal((await enhancer.status()).ready, false);
});

test('a missing CLI still permits MCP panel opening and saved-context recovery', async () => {
  const resolveCommand = () => resolveCodexCommand({ binary: '__synthetic_missing_codex__', env: {} });
  const enhancer = createEnhancer({ discoverModels: null, readThreadContext: null,
    readinessResolveCommand: resolveCommand, readinessSpawn: () => assert.fail('missing CLI must not spawn') });
  const server = createMcp({ enhancer }), client = new Client({ name: 'missing-cli-panel-test', version: '1' }, { capabilities: {} });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  try {
    await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
    const original = '只整理这段原文，不执行。';
    const opened = await client.callTool({ name: 'prompt_open_panel', arguments: { initialPrompt: original } });
    assert.equal(opened.isError, undefined); assert.equal(opened.structuredContent.ready, false);
    assert.equal(opened.structuredContent.initialPrompt, original); assert.ok(opened.structuredContent.contextHandle);
    const restored = await client.callTool({ name: 'prompt_refresh_context', arguments: { contextHandle: 'lost-synthetic-handle', scopeKey: 'panel:missing-cli-test', contextPacket: { conversationSummary: original } } });
    assert.equal(restored.isError, undefined); assert.equal(restored.structuredContent.restored, true);
    assert.equal(restored.structuredContent.conversationContext, original);
  } finally { await client.close(); await server.close(); }
});

test('readiness retries after invalid CLI configuration is corrected, without caching rejection', async () => {
  let configuredBinary = '__synthetic_missing_codex__', resolves = 0, spawns = 0;
  const enhancer = createEnhancer({ discoverModels: null, readThreadContext: null,
    readinessResolveCommand: () => { resolves++; return resolveCodexCommand({ binary: configuredBinary, env: {} }); },
    readinessSpawn: (_binary, args, options) => {
      spawns++; assert.deepEqual(args, ['login', 'status']); assert.equal(options.shell, false);
      const child = fakeChild(); queueMicrotask(() => child.emit('close', 0)); return child;
    }
  });
  assert.equal((await enhancer.status()).ready, false); assert.equal((await enhancer.status()).ready, false);
  assert.equal(resolves, 2); assert.equal(spawns, 0);
  configuredBinary = process.execPath;
  assert.equal((await enhancer.status()).ready, true); assert.equal(resolves, 3); assert.equal(spawns, 1);
});
