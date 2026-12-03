import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough, Writable } from 'node:stream';
import { createThreadContextReader, extractRecentThreadContext, readCodexThreadContext, validateThreadId } from '../src/thread-context.mjs';

const id = '00000000-0000-4000-8000-000000000001';
const otherId = '00000000-0000-4000-8000-000000000002';
const user = text => ({ type: 'userMessage', content: [{ type: 'text', text }, { type: 'image', url: 'private-attachment' }] });
const final = text => ({ type: 'agentMessage', phase: 'final_answer', text });
const turn = (name, text) => ({ id: name, status: 'completed', items: [user(text), final('最终回复 ' + text)] });
const result = threadId => ({ chatId: threadId, conversationSummary: '用户：只讨论', revision: 'r' });

test('thread reader requires an explicit UUID and never accepts a path, title or command', () => {
  for (const invalid of [undefined, '', '最新聊天', '../sessions/a', '--help', { id }]) assert.throws(() => validateThreadId(invalid), /已确认/);
  assert.equal(validateThreadId(id.toUpperCase()), id);
});

test('recent context includes only text user messages and explicit final answers from completed turns', () => {
  const value = extractRecentThreadContext({ threadId: id, turns: [
    { id: 'active', status: 'inProgress', items: [user('当前草稿'), final('未完成结果')] },
    { id: 'new', status: 'completed', items: [user('只讨论，不实施'),
      { type: 'agentMessage', phase: 'commentary', text: '进度不进入' },
      { type: 'agentMessage', phase: 'partial_answer', text: '片段不进入' },
      { type: 'agentMessage', phase: null, text: '未知阶段不猜测' },
      { type: 'reasoning', text: '私有推理' }, { type: 'commandExecution', aggregatedOutput: '工具秘密' }, final('保留 2 种方案') ] },
    turn('old', '旧消息') ] });
  assert.equal(value.turnCount, 2); assert.equal(value.messageCount, 4);
  assert.ok(value.conversationSummary.indexOf('旧消息') < value.conversationSummary.indexOf('只讨论'));
  assert.match(value.conversationSummary, /不实施/); assert.match(value.conversationSummary, /2 种方案/);
  for (const hidden of ['当前草稿', '未完成结果', '进度不进入', '片段不进入', '未知阶段不猜测', '私有推理', '工具秘密', 'private-attachment']) assert.ok(!value.conversationSummary.includes(hidden));
});

test('context revision remains stable across polls and output is bounded to five turns and 8000 characters', () => {
  const turns = Array.from({ length: 9 }, (_, i) => turn('t' + i, 'A'.repeat(6000) + '不能删除'));
  const first = extractRecentThreadContext({ threadId: id, turns, capturedAt: 'first' });
  const second = extractRecentThreadContext({ threadId: id, turns, capturedAt: 'later' });
  assert.equal(first.revision, second.revision); assert.notEqual(first.capturedAt, second.capturedAt);
  assert.ok(first.conversationSummary.length <= 8000); assert.ok(first.turnCount <= 5);
  assert.equal(first.partial, true); assert.match(first.conversationSummary, /中间内容已截短/);
  assert.match(first.conversationSummary, /不能删除/);
});

function fakeSpawn(onRequest) {
  const requests = [];
  const child = new EventEmitter(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
  child.kill = () => { queueMicrotask(() => child.emit('close', 0)); return true; };
  child.stdin = new Writable({ write(chunk, _encoding, done) {
    const request = JSON.parse(chunk.toString()); requests.push(request); done();
    queueMicrotask(() => onRequest(request, reply => child.stdout.write(JSON.stringify(reply) + '\n')));
  } });
  return { requests, spawnProcess: () => child };
}

test('stdio reader uses only initialize, metadata read and bounded summary turns for the bound ID', async () => {
  const fixture = fakeSpawn((request, reply) => {
    if (request.method === 'initialize') reply({ id: request.id, result: {} });
    if (request.method === 'thread/read') reply({ id: request.id, result: { thread: { id } } });
    if (request.method === 'thread/turns/list') reply({ id: request.id, result: { data: [turn('t1', '这是合成示例')] } });
  });
  const value = await readCodexThreadContext({ threadId: id, spawnProcess: fixture.spawnProcess });
  assert.equal(value.chatId, id); assert.equal(value.messageCount, 2);
  assert.deepEqual(fixture.requests.map(x => x.method), ['initialize', 'initialized', 'thread/read', 'thread/turns/list']);
  assert.deepEqual(fixture.requests[2].params, { threadId: id, includeTurns: false });
  assert.deepEqual(fixture.requests[3].params, { threadId: id, limit: 6, sortDirection: 'desc', itemsView: 'summary' });
});

test('stdio reader refuses mismatched metadata before reading any history and errors do not expose provider diagnostics', async () => {
  const fixture = fakeSpawn((request, reply) => {
    if (request.method === 'initialize') reply({ id: request.id, result: {} });
    if (request.method === 'thread/read') reply({ id: request.id, result: { thread: { id: otherId } } });
  });
  await assert.rejects(readCodexThreadContext({ threadId: id, spawnProcess: fixture.spawnProcess }), /不一致/);
  assert.ok(!fixture.requests.some(x => x.method === 'thread/turns/list'));
  const denied = fakeSpawn((request, reply) => reply({ id: request.id, error: { message: 'sensitive-provider-detail' } }));
  await assert.rejects(readCodexThreadContext({ threadId: id, spawnProcess: denied.spawnProcess }), error => !error.message.includes('sensitive-provider-detail'));
});

test('stdio reader enforces timeout and does not spawn for a pre-cancelled signal', async () => {
  const fixture = fakeSpawn(() => {});
  await assert.rejects(readCodexThreadContext({ threadId: id, spawnProcess: fixture.spawnProcess, timeoutMs: 5 }), /超时/);
  const controller = new AbortController(); controller.abort(); let spawned = false;
  await assert.rejects(readCodexThreadContext({ threadId: id, signal: controller.signal, spawnProcess: () => { spawned = true; } }), /取消/);
  assert.equal(spawned, false);
});

test('shared reads cache at least eight seconds, isolate IDs and clone returned snapshots', async () => {
  let now = 0, calls = 0;
  const read = createThreadContextReader({ now: () => now, minIntervalMs: 1, read: async ({ threadId }) => { calls++; return result(threadId); } });
  const [a, b] = await Promise.all([read({ threadId: id }), read({ threadId: id })]);
  assert.equal(calls, 1); a.conversationSummary = 'changed'; assert.notEqual(a.conversationSummary, b.conversationSummary);
  now = 7999; assert.equal((await read({ threadId: id })).conversationSummary, b.conversationSummary); assert.equal(calls, 1);
  await read({ threadId: otherId }); assert.equal(calls, 2);
  now = 8000; await read({ threadId: id }); assert.equal(calls, 3);
});

test('failed reads have cooldown and preserve no provider diagnostics', async () => {
  let now = 0, calls = 0;
  const read = createThreadContextReader({ now: () => now, read: async () => { calls++; throw new Error('private history'); } });
  await assert.rejects(read({ threadId: id }), /无法更新/);
  now = 7999; await assert.rejects(read({ threadId: id }), error => !error.message.includes('private history')); assert.equal(calls, 1);
  now = 8000; await assert.rejects(read({ threadId: id })); assert.equal(calls, 2);
});

test('cancelling one shared reader does not cancel another; cancelling the last waiter stops the request', async () => {
  let complete, underlyingSignal;
  const read = createThreadContextReader({ read: ({ threadId, signal }) => { underlyingSignal = signal; return new Promise((resolve, reject) => {
    complete = () => resolve(result(threadId)); signal.addEventListener('abort', () => reject(new Error('cancelled')), { once: true });
  }); } });
  const a = new AbortController(), b = new AbortController();
  const pa = read({ threadId: id, signal: a.signal }), pb = read({ threadId: id, signal: b.signal });
  await Promise.resolve(); a.abort(); await assert.rejects(pa, /取消/); assert.equal(underlyingSignal.aborted, false);
  complete(); assert.equal((await pb).chatId, id);
  const c = new AbortController(), pc = read({ threadId: otherId, signal: c.signal });
  await Promise.resolve(); c.abort(); await assert.rejects(pc, /取消/); assert.equal(underlyingSignal.aborted, true);
});
