import { VERSION } from './version.mjs';
import { spawn } from 'node:child_process';
import { resolveCodexForSpawn } from './codex-command.mjs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { APP_SERVER_EOF_GRACE_MS, watchProcess } from './process-lifecycle.mjs';
import { createWorkQueue } from './work-queue.mjs';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const clone = value => structuredClone(value);
const cancelled = () => new Error('已取消当前聊天背景读取。');
export function validateThreadId(threadId) {
  if (typeof threadId !== 'string' || !uuid.test(threadId)) throw new Error('需要已确认的当前聊天标识，不能猜测或跨聊天读取。');
  return threadId.toLowerCase();
}

function shorten(text, limit) {
  if (text.length <= limit) return text;
  const marker = '\n[中间内容已截短]\n';
  if (limit <= marker.length) return marker.slice(0, limit);
  const keep = limit - marker.length, head = Math.ceil(keep * 0.55);
  return text.slice(0, head) + marker + text.slice(-(keep - head));
}

// Only public user text and explicit final answers from completed turns are eligible.
// Unknown assistant phases are omitted rather than guessed to be final answers.
export function extractRecentThreadContext({ threadId, turns, capturedAt = new Date().toISOString(), maxTurns = 5, maxChars = 8000 }) {
  const chatId = validateThreadId(threadId);
  if (!Array.isArray(turns)) throw new Error('当前聊天返回的对话记录格式无效。');
  const turnLimit = Math.max(1, Math.min(5, maxTurns));
  const charLimit = Math.max(200, Math.min(8000, maxChars));
  const selected = [];
  const seen = new Set();
  for (const turn of turns) {
    if (selected.length >= turnLimit) break;
    if (!turn || turn.status !== 'completed' || !Array.isArray(turn.items) || typeof turn.id !== 'string' || seen.has(turn.id)) continue;
    seen.add(turn.id);
    const messages = [];
    for (const item of turn.items) {
      if (item?.type === 'userMessage' && Array.isArray(item.content)) {
        const text = item.content.filter(x => x?.type === 'text' && typeof x.text === 'string').map(x => x.text).join('\n').trim();
        if (text) messages.push({ role: '用户', text });
      } else if (item?.type === 'agentMessage' && item.phase === 'final_answer' && typeof item.text === 'string' && item.text.trim()) {
        messages.push({ role: '助手最终回复', text: item.text.trim() });
      }
    }
    if (messages.length) selected.push({ id: turn.id, messages });
  }
  // The API supplies newest-first turns. Keep newest material under the budget,
  // then present retained messages chronologically. Mark every truncation.
  const retained = [];
  let remaining = charLimit, truncated = false;
  for (const turn of selected) {
    const lines = [];
    for (const message of turn.messages) {
      const label = `${message.role}：`;
      if (remaining < label.length + 40) { truncated = true; break; }
      const budget = Math.min(1800, remaining - label.length - 2);
      const text = shorten(message.text, budget);
      truncated ||= text !== message.text;
      lines.push(label + text); remaining -= label.length + text.length + 2;
    }
    if (lines.length) retained.push({ id: turn.id, lines });
    if (remaining < 50) { truncated ||= retained.length < selected.length; break; }
  }
  retained.reverse();
  const conversationSummary = retained.map(x => x.lines.join('\n')).join('\n\n');
  const revision = createHash('sha256').update(JSON.stringify({ chatId, conversationSummary })).digest('hex');
  return { chatId, conversationSummary, sources: conversationSummary ? [{ name: '当前聊天最近已完成对话（仅文字）', kind: 'conversation' }] : [],
    capturedAt, revision, turnCount: retained.length, messageCount: retained.reduce((sum, x) => sum + x.lines.length, 0),
    newestTurnId: retained.at(-1)?.id || null, truncated, partial: truncated };
}

export function readCodexThreadContext({ threadId, signal, binary, timeoutMs = 8000,
  spawnProcess = spawn, resolveCommand, now = Date.now } = {}) {
  const chatId = validateThreadId(threadId);
  if (signal?.aborted) return Promise.reject(cancelled());
  return new Promise((resolve, reject) => {
    const command = resolveCodexForSpawn({ binary, spawnProcess, resolveCommand });
    const child = spawnProcess(command.command, [...command.argsPrefix, 'app-server', '--listen', 'stdio://'], { cwd: tmpdir(), windowsHide: true,
      shell: false, stdio: ['pipe', 'pipe', 'pipe'], env: process.env });
    const lifecycle = watchProcess(child);
    let settled = false, pending = '', expected = 0, responseBytes = 0;
    const finish = (error, value) => {
      if (settled) return;
      settled = true; clearTimeout(timer); signal?.removeEventListener('abort', abort); pending = '';
      // Keep the reader slot until stdio shutdown or forced cleanup is confirmed.
      lifecycle.terminate({ stdinGraceMs: APP_SERVER_EOF_GRACE_MS }).then(() => {
        if (signal?.aborted) reject(cancelled());
        else error ? reject(error) : resolve(value);
      }, reject);
    };
    const abort = () => finish(cancelled());
    const timer = setTimeout(() => finish(new Error('当前聊天背景读取超时，已保留原背景。')), Math.max(1, Math.min(8000, timeoutMs)));
    signal?.addEventListener('abort', abort, { once: true });
    const send = value => { if (!settled) child.stdin.write(JSON.stringify(value) + '\n'); };
    child.on('error', () => finish(new Error('无法启动当前聊天背景读取。')));
    child.on('close', () => finish(new Error('当前聊天背景读取连接已结束。')));
    child.stdin.on('error', () => finish(new Error('当前聊天背景读取连接已关闭。')));
    // Deliberately drain diagnostics and ignore non-response notifications. Never log history.
    child.stderr.on('data', () => {});
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      if (settled) return;
      responseBytes += Buffer.byteLength(chunk);
      if (responseBytes > 4_000_000) return finish(new Error('当前聊天背景响应过长，已保留原背景。'));
      pending += chunk;
      const lines = pending.split('\n'); pending = lines.pop();
      for (const line of lines) {
        let message; try { message = JSON.parse(line); } catch { continue; }
        if (settled || message.id !== expected) continue;
        if (message.error) return finish(new Error('无法读取这个聊天的已完成对话，已保留原背景。'));
        if (!message.result) continue;
        if (expected === 0) {
          send({ method: 'initialized', params: {} }); expected = 1;
          send({ id: expected, method: 'thread/read', params: { threadId: chatId, includeTurns: false } });
        } else if (expected === 1) {
          if (typeof message.result.thread?.id !== 'string' || message.result.thread.id.toLowerCase() !== chatId) return finish(new Error('返回的聊天标识不一致，已停止同步。'));
          expected = 2;
          send({ id: expected, method: 'thread/turns/list', params: { threadId: chatId, limit: 6, sortDirection: 'desc', itemsView: 'summary' } });
        } else {
          try { finish(null, extractRecentThreadContext({ threadId: chatId, turns: message.result.data, capturedAt: new Date(now()).toISOString() })); }
          catch { finish(new Error('当前聊天背景格式不完整，已保留原背景。')); }
        }
      }
    });
    send({ id: 0, method: 'initialize', params: { clientInfo: { name: 'prompt-enhancer-context-reader', title: 'Prompt Enhancer Context Reader', version: VERSION } } });
    if (signal?.aborted) abort();
  });
}

export function createThreadContextReader({ read = readCodexThreadContext, now = Date.now, minIntervalMs = 8000, maxEntries = 24,
  maxQueued = 4, ttlMs = 30 * 60 * 1000 } = {}) {
  const entries = new Map();
  const interval = Math.max(8000,minIntervalMs), limit = Math.max(1,Math.min(32,Math.trunc(maxEntries) || 24));
  const queuedLimit = Math.max(0,Math.min(8,Math.trunc(maxQueued) || 0));
  const queue = createWorkQueue({concurrency:1,maxQueued:queuedLimit});
  let completed = 0, cacheHits = 0, evictions = 0;
  function trim(protectedId) {
    for (const [id,entry] of entries) if (!entry.pending && id !== protectedId && now() - entry.touchedAt >= ttlMs) {entries.delete(id);evictions++;}
    const settled = [...entries].filter(([,entry])=>!entry.pending);
    while (settled.length > limit) {
      const [id] = settled.shift();
      if (id !== protectedId) {entries.delete(id);evictions++;}
    }
  }
  async function readContext({ threadId, signal, forceRead = false } = {}) {
    const chatId = validateThreadId(threadId);
    if (signal?.aborted) throw cancelled();
    trim();
    let entry = entries.get(chatId);
    if (entry) { entries.delete(chatId); entries.set(chatId,entry); entry.touchedAt=now(); }
    if (entry && !entry.pending && now() < entry.retryAfter && (!forceRead || entry.error)) {
      cacheHits++;
      if (entry.error) throw Object.assign(new Error(entry.error), {code:entry.errorCode});
      return clone(entry.value);
    }
    if (entry?.pending && entry.controller.signal.aborted) {
      // Let the old process finish cleanup before accepting a replacement read.
      await entry.pending.catch(()=>{});
      if (signal?.aborted) throw cancelled();
      return readContext({threadId,signal,forceRead});
    }
    if (!entry?.pending) {
      if ([...entries.values()].filter(x=>x.pending).length >= 1 + queuedLimit)
        throw Object.assign(new Error('当前聊天背景读取排队已满，请稍后重试。'),{code:'QUEUE_FULL'});
      entry = {pending:null,value:null,error:null,errorCode:null,retryAfter:0,touchedAt:now(),waiters:new Set(),controller:new AbortController()};
      entries.set(chatId,entry);
      const activeEntry = entry;
      entry.pending = Promise.resolve().then(() => {
        if (activeEntry.controller.signal.aborted) throw cancelled();
        return queue.run(()=>read({threadId:chatId,signal:activeEntry.controller.signal}),{signal:activeEntry.controller.signal});
      }).then(value => {
        if (activeEntry.controller.signal.aborted) throw cancelled();
        if (value?.chatId !== chatId) throw new Error('返回的聊天标识不一致，已停止同步。');
        activeEntry.value=clone(value); return value;
      }).catch(error => {
        activeEntry.error=activeEntry.controller.signal.aborted ? '已取消当前聊天背景读取。' : '当前聊天背景暂时无法更新，已保留原背景。';
        activeEntry.errorCode=error.code;
        throw Object.assign(new Error(activeEntry.error),{code:error.code});
      }).finally(() => {
        activeEntry.pending=null; activeEntry.retryAfter=now()+interval; activeEntry.touchedAt=now(); completed++;
        // The queue will release delayed stdio as soon as it closes. Do not cache this transient error.
        if ((activeEntry.controller.signal.aborted || activeEntry.errorCode === 'PROCESS_CLOSE_PENDING') &&
          entries.get(chatId) === activeEntry) entries.delete(chatId);
        trim();
      });
    }
    const active = entry;
    if (active.waiters.size >= 16) throw Object.assign(new Error('当前聊天背景读取等待者过多，请稍后重试。'),{code:'QUEUE_FULL'});
    return new Promise((resolve,reject) => {
      const waiter={}; let done=false;
      const cleanup=()=>{active.waiters.delete(waiter);signal?.removeEventListener('abort',abort);};
      const abort=()=>{
        if(done)return;done=true;cleanup();reject(cancelled());
        if(!active.waiters.size && active.pending)active.controller.abort();
      };
      active.waiters.add(waiter);signal?.addEventListener('abort',abort,{once:true});
      active.pending.then(value=>{if(done)return;done=true;cleanup();resolve(clone(value));},
        error=>{if(done)return;done=true;cleanup();reject(error);});
      if(signal?.aborted)abort();
    });
  }
  readContext.stats = () => { trim();return {entries:entries.size,cached:[...entries.values()].filter(x=>!x.pending).length,
    pending:[...entries.values()].filter(x=>x.pending).length,maxEntries:limit,maxPending:1+queuedLimit,
    waiters:[...entries.values()].reduce((n,x)=>n+x.waiters.size,0),completed,cacheHits,evictions,...queue.stats()}; };
  return readContext;
}