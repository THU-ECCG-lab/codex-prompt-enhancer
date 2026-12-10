import { createHash, randomUUID } from 'node:crypto';

export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const threadIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const contextError = (message, code) => Object.assign(new Error(message), { code });
const capturedTime = (value, fallback) => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : fallback;
const text = (value, max, label, fallback = '') => {
  if (value == null) return fallback;
  if (typeof value !== 'string' || value.length > max) throw new Error(`${label}格式无效或过长，请保留与本次问题相关的部分。`);
  return value;
};

export function normalizeContext(raw = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('上下文快照格式无效。');
  const sources = raw.sources ?? [];
  if (!Array.isArray(sources) || sources.length > 30) throw new Error('上下文来源最多 30 条。');
  return {
    label: text(raw.label, 300, '上下文标签', '当前面板'),
    conversationSummary: text(raw.conversationSummary, 12000, '聊天摘要'),
    initialConversationSummary: text(raw.initialConversationSummary ?? raw.conversationSummary, 12000, '打开时聊天摘要'),
    projectSummary: text(raw.projectSummary, 8000, '项目摘要'),
    projectRules: text(raw.projectRules, 8000, '项目规则'),
    chatId: text(raw.chatId, 300, '聊天标识'),
    projectId: text(raw.projectId, 300, '项目标识'),
    threadSource: raw.threadSource === 'codex' ? 'codex' : '',
    sources: sources.map(source => {
      if (!source || typeof source !== 'object') throw new Error('来源格式无效。');
      return { name: text(source.name, 500, '来源名称'), kind: text(source.kind, 40, '来源类型', 'conversation'),
        ...(source.sha256 ? { sha256: text(source.sha256, 128, '来源哈希') } : {}) };
    })
  };
}

export function createContextStore({ maxEntries = 24, maxBytes = 2 * 1024 * 1024, ttlMs = 30 * 60 * 1000, maxPending = 5,
  now = Date.now, readThreadContext = null } = {}) {
  const entries = new Map(), pending = new Map(), metadata = new Map();
  const entryLimit = Math.max(1, Math.min(32, Math.trunc(maxEntries) || 24));
  const byteLimit = Math.max(1024, Math.min(2 * 1024 * 1024, Math.trunc(maxBytes) || 2 * 1024 * 1024));
  const pendingLimit = Math.max(1, Math.min(32, Math.trunc(maxPending) || 5));
  const lifetime = Math.max(1, ttlMs), cancelled = () => contextError('已取消上下文更新。', 'CONTEXT_REFRESH_CANCELLED');
  let retainedBytes = 0, evictions = 0, expired = 0, reused = 0;
  // This is a serialized retained-payload budget, not a claim about process RSS.
  const sizeOf = entry => Buffer.byteLength(JSON.stringify(entry), 'utf8') + 256;
  const liveBinding = packet => packet.threadSource === 'codex' && threadIdPattern.test(packet.chatId);
  function remove(handle, isExpired = false) {
    if (!entries.has(handle)) return;
    retainedBytes -= metadata.get(handle)?.bytes || 0;
    entries.delete(handle); metadata.delete(handle); evictions++; if (isExpired) expired++;
  }
  function sweep() {
    const time = now();
    for (const [handle, info] of metadata) if (!pending.has(handle) && time - info.touchedAt >= lifetime) remove(handle, true);
  }
  function touch(entry) {
    entries.delete(entry.contextHandle); entries.set(entry.contextHandle, entry);
    const info = metadata.get(entry.contextHandle); if (info) info.touchedAt = now();
  }
  function save(entry) {
    sweep();
    const handle = entry.contextHandle, bytes = sizeOf(entry), previous = metadata.get(handle)?.bytes || 0;
    if (bytes > byteLimit) throw contextError('背景快照超过本地缓存预算，请缩短背景后重试。', 'CONTEXT_CAPACITY');
    const extraCount = entries.has(handle) ? 0 : 1;
    for (const [key] of entries) {
      if (entries.size + extraCount <= entryLimit && retainedBytes - previous + bytes <= byteLimit) break;
      if (key !== handle && !pending.has(key)) remove(key);
    }
    if (entries.size + extraCount > entryLimit || retainedBytes - previous + bytes > byteLimit)
      throw contextError('上下文同步繁忙，请稍后重试；原背景已保留。', 'CONTEXT_CAPACITY');
    retainedBytes += bytes - previous;
    entries.delete(handle); entries.set(handle, entry);
    metadata.set(handle, {bytes, touchedAt:now()});
    return entry;
  }
  function open(args = {}, restoring = false) {
    sweep();
    const supplied = args.contextPacket || {};
    const packet = normalizeContext({ ...supplied, label: supplied.label ?? args.contextLabel ?? '当前面板',
      conversationSummary: supplied.conversationSummary ?? args.conversationContext ?? '' });
    const stable = text(args.scopeKey, 300, '范围标识') || (packet.chatId ? `chat:${packet.chatId}` : '');
    const scopeKey = stable || `panel:${randomUUID()}`, contextRevision = digest(packet);
    // Context-only handles contain no draft. Identical bound snapshots can safely share one handle.
    if (stable && liveBinding(packet)) for (const entry of entries.values()) if (entry.scopeKey === scopeKey && entry.contextRevision === contextRevision) {
      touch(entry); reused++; return structuredClone(entry);
    }
    const contextHandle = randomUUID(), timestamp = new Date(now()).toISOString();
    const snapshot = { contextHandle, contextPacket: { ...packet, capturedAt: restoring ? capturedTime(supplied.capturedAt, timestamp) : timestamp, revision: contextRevision },
      scopeKey, scopeStable: Boolean(stable) && !scopeKey.startsWith('panel:'), contextLabel: packet.label, conversationContext: packet.conversationSummary, contextRevision,
      sync: {mode: liveBinding(packet) ? 'live' : 'snapshot',status: restoring ? 'restored' : 'snapshot',checkedAt:timestamp,
        message: restoring ? '已恢复面板背景；后续聊天是否已同步请看同步状态。' : '已载入打开面板时的背景。'} };
    save(snapshot); return structuredClone(snapshot);
  }
  function bindingMatches(entry, args) {
    if (args.scopeKey !== entry.scopeKey || args.contextPacket?.chatId !== entry.contextPacket.chatId ||
        (args.contextPacket?.threadSource || '') !== entry.contextPacket.threadSource)
      throw contextError('面板绑定与当前上下文不一致，未读取其他聊天。', 'CONTEXT_BINDING_MISMATCH');
  }
  function waitFor(job, signal, restored) {
    if (job.waiters.size >= 16) return Promise.reject(contextError('上下文同步等待者过多，请稍后重试。', 'CONTEXT_QUEUE_FULL'));
    return new Promise((resolve, reject) => {
      const waiter = {};
      let done = false;
      const cleanup = () => { job.waiters.delete(waiter); signal?.removeEventListener('abort', abort); };
      const abort = () => {
        if (done) return; done = true; cleanup(); reject(cancelled());
        if (!job.waiters.size) job.controller.abort();
      };
      job.waiters.add(waiter); signal?.addEventListener('abort', abort, {once:true});
      job.promise.then(result => { if (done) return; done = true; cleanup(); resolve({...structuredClone(result),restored:restored || result.restored}); },
        error => { if (done) return; done = true; cleanup(); reject(error); });
      if (signal?.aborted) abort();
    });
  }
  async function refresh(args = {}, {signal} = {}) {
    if (signal?.aborted) throw cancelled();
    sweep();
    const oldHandle = text(args.contextHandle, 100, '上下文标识'), scopeKey = text(args.scopeKey, 300, '范围标识');
    if (!oldHandle || !scopeKey || !args.contextPacket) throw contextError('缺少恢复面板所需的背景。', 'CONTEXT_RECOVERY_INVALID');
    const packet = normalizeContext(args.contextPacket);
    let entry = entries.get(oldHandle);
    const restored = !entry;
    if (entry) bindingMatches(entry, {...args,contextPacket:packet});
    else {
      const scopedThread = scopeKey.startsWith('chat:') ? scopeKey.slice(5) : '';
      if (scopedThread && scopedThread !== packet.chatId) throw contextError('恢复范围与聊天标识不一致。', 'CONTEXT_BINDING_MISMATCH');
      const recovered = open({scopeKey,contextPacket:{...packet,capturedAt:args.contextPacket.capturedAt}}, true);
      entry = entries.get(recovered.contextHandle);
    }
    touch(entry);
    const checkedAt = new Date(now()).toISOString();
    if (!liveBinding(entry.contextPacket) || typeof readThreadContext !== 'function') {
      const next = {...entry,sync:{mode:'snapshot',status:restored?'restored':'unchanged',checkedAt,
        message:'使用已保存的背景快照；当前面板没有可读取的已绑定聊天，不会自动读取其他聊天。'}};
      save(next); return {...structuredClone(next),restored,changed:false};
    }
    const existing = pending.get(entry.contextHandle);
    if (existing) {
      // A cancelled/ordinary read cannot satisfy a newly requested forced validation.
      if (existing.controller.signal.aborted || (args.forceRead === true && !existing.forceRead)) {
        try { await waitFor(existing, signal, restored); } catch (error) { if (signal?.aborted) throw error; }
        if (signal?.aborted) throw cancelled();
        return refresh(args, {signal});
      }
      return waitFor(existing, signal, restored);
    }
    if (pending.size >= pendingLimit) throw contextError('上下文同步排队已满，请稍后重试。', 'CONTEXT_QUEUE_FULL');
    const job = {controller:new AbortController(),waiters:new Set(),forceRead:args.forceRead === true,promise:null};
    pending.set(entry.contextHandle,job);
    job.promise = (async () => {
      try {
        const fresh = await readThreadContext({threadId:entry.contextPacket.chatId,signal:job.controller.signal,forceRead:job.forceRead});
        if (job.controller.signal.aborted) throw cancelled();
        if (fresh?.chatId !== entry.contextPacket.chatId) throw contextError('读取结果与绑定聊天不一致，已保留旧背景。', 'CONTEXT_BINDING_MISMATCH');
        const recent = text(fresh.conversationSummary, 8000, '最近聊天正文'), initial = entry.contextPacket.initialConversationSummary;
        const separator = '\n\n【当前聊天最近已完成对话】\n', header = '【打开面板时的相关背景】\n';
        const initialLimit = recent ? Math.max(0,10000-header.length-separator.length-recent.length) : 10000;
        const initialTruncated = initial.length > initialLimit, marker = '\n[早期背景已截短]\n';
        const keptInitial = initialTruncated ? initial.slice(0,Math.max(0,initialLimit-marker.length)) + marker : initial;
        const combined = recent ? `${header}${keptInitial}${separator}${recent}` : keptInitial;
        const sourceMap = new Map([...entry.contextPacket.sources,...(fresh.sources || [])].map(x=>[`${x.kind}\u0000${x.name}`,x]));
        const nextPacket = normalizeContext({...entry.contextPacket,conversationSummary:combined,sources:[...sourceMap.values()].slice(-30)});
        const nextRevision = digest(nextPacket), changed = nextRevision !== entry.contextRevision;
        const next = {...entry,...(changed ? {contextRevision:nextRevision,
          contextPacket:{...nextPacket,capturedAt:capturedTime(fresh.capturedAt,checkedAt),revision:nextRevision},
          conversationContext:nextPacket.conversationSummary} : {})};
        next.sync = {mode:'live',status:changed?'synced':'unchanged',checkedAt,syncedAt:next.contextPacket.capturedAt,
          turnCount:fresh.turnCount,messageCount:fresh.messageCount,partial:initialTruncated || fresh.partial === true || fresh.truncated === true,
          message:'已同步绑定聊天的最近已完成对话；未读取其他聊天。'};
        if (job.controller.signal.aborted) throw cancelled();
        save(next); return {...structuredClone(next),restored,changed};
      } catch(error) {
        if (job.controller.signal.aborted || error.code === 'CONTEXT_REFRESH_CANCELLED') throw cancelled();
        const requiresReload = error.code === 'PROCESS_EXIT_UNCONFIRMED';
        let message = '未能更新绑定聊天，已保留原背景。';
        if (requiresReload) message = '无法确认后台读取进程已退出，已暂停新读取。';
        if (error.code === 'PROCESS_CLOSE_PENDING') message = '后台进程已退出，连接还在关闭，请稍后更新背景。';
        const next = {...entry,sync:{mode:'live',status:'error',checkedAt,requiresReload,message,
          code:error.code || 'CONTEXT_READ_FAILED'}};
        save(next); return {...structuredClone(next),restored,changed:false};
      }
    })().finally(() => { if (pending.get(entry.contextHandle) === job) pending.delete(entry.contextHandle); sweep(); });
    return waitFor(job, signal, restored);
  }
  return {
    open, refresh,
    stats() { sweep(); return {entries:entries.size,retainedBytes,maxBytes:byteLimit,maxEntries:entryLimit,ttlMs:lifetime,pending:pending.size,
      maxPending:pendingLimit,waiters:[...pending.values()].reduce((n,job)=>n+job.waiters.size,0),evictions,expired,reused}; },
    resolve(handle, { conversationContext, contextLabel, includeProject = true } = {}) {
      sweep();
      const entry = entries.get(handle);
      if (!entry) throw contextError('上下文快照已失效，面板可以恢复已保存的背景后继续使用。', 'CONTEXT_EXPIRED');
      touch(entry);
      const packet = normalizeContext({ ...entry.contextPacket, conversationSummary: conversationContext ?? entry.contextPacket.conversationSummary,
        label: contextLabel ?? entry.contextPacket.label });
      const sources = packet.sources.filter(x => includeProject || !['project', 'rule', 'rules'].includes(x.kind));
      if (conversationContext !== undefined && conversationContext !== entry.contextPacket.conversationSummary) {
        const bound = entry.contextPacket.conversationSummary;
        const fixedHeader = '【本聊天固定约束 · 用户优先】\n', backgroundHeader = '\n\n【已绑定聊天背景】\n';
        const additionHeader = '\n\n【用户补充】\n', shortenedHeader = '[背景前部已截短，保留近期对话]\n';
        let background = conversationContext, hasFixed = false, hasAddition = false;
        if (background.startsWith(fixedHeader)) {
          const boundary = background.indexOf(backgroundHeader, fixedHeader.length);
          if (boundary >= fixedHeader.length && boundary - fixedHeader.length <= 1500) {
            hasFixed = true; background = background.slice(boundary + backgroundHeader.length);
          }
        }
        const additionIndex = background.lastIndexOf(additionHeader);
        if (additionIndex >= 0) { hasAddition = true; background = background.slice(0,additionIndex); }
        const legacyAddition = bound && background.startsWith(bound) && background.slice(bound.length).trimStart().startsWith('【用户补充】');
        const suffix = background.startsWith(shortenedHeader) ? background.slice(shortenedHeader.length) : '';
        const boundPreserved = Boolean(bound) && (background === bound || legacyAddition || (suffix.length > 0 && bound.endsWith(suffix)));
        if (!boundPreserved) for (let i = sources.length - 1; i >= 0; i--) if (sources[i].kind === 'conversation') sources.splice(i, 1);
        if (boundPreserved && !sources.some(x=>x.kind==='conversation')) sources.push({name:'已绑定聊天背景',kind:'conversation'});
        if (hasFixed) sources.push({name:'本聊天固定约束（用户）',kind:'manual'});
        if (hasAddition || legacyAddition) sources.push({name:'面板中的用户补充',kind:'manual'});
        if (conversationContext && !boundPreserved && !hasFixed && !hasAddition) sources.push({name:'面板中手动编辑的聊天摘要',kind:'manual'});
      } else if (packet.conversationSummary && !sources.some(x => ['conversation', 'manual'].includes(x.kind))) sources.push({ name: packet.label, kind: 'conversation' });
      const effective = { ...packet, sources, projectSummary: includeProject ? packet.projectSummary : '', projectRules: includeProject ? packet.projectRules : '' };
      return { ...entry, contextPacket: effective, contextRevision: digest(effective), contextSources: sources };
    }
  };
}