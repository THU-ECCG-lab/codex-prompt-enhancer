// Byte budget counts serialized UTF-8 payloads, not V8 heap or process RSS.
export function createResultCache({ maxEntries = 32, maxBytes = 4 * 1024 * 1024, ttlMs = 600000, now = Date.now, onEvict } = {}) {
  const entries = new Map();
  let bytes = 0, timer = null;
  const remove = key => { const entry = entries.get(key); if (entry) { bytes -= entry.bytes; entries.delete(key); onEvict?.(key, entry.value); } };
  const sweep = () => { for (const [key, entry] of entries) if (now() - entry.createdAt >= ttlMs) remove(key); };
  const schedule = () => {
    clearTimeout(timer); timer = null;
    if (!entries.size) return;
    const delay = Math.max(1, Math.min(60000, ...[...entries.values()].map(entry => ttlMs - (now() - entry.createdAt))));
    timer = setTimeout(() => { timer = null; sweep(); schedule(); }, delay); timer.unref?.();
  };
  return {
    get(key, { clone = true } = {}) {
      sweep(); const entry = entries.get(key);
      if (!entry) return null;
      entries.delete(key); entries.set(key, entry);
      return clone ? structuredClone(entry.value) : entry.value;
    },
    set(key, value) {
      const size = Buffer.byteLength(JSON.stringify(value), 'utf8');
      remove(key); sweep();
      if (size > maxBytes || maxEntries < 1) { schedule(); return false; }
      entries.set(key, { value: structuredClone(value), bytes: size, createdAt: now() }); bytes += size;
      while (entries.size > maxEntries || bytes > maxBytes) remove(entries.keys().next().value);
      schedule(); return true;
    },
    sweep() { sweep(); schedule(); },
    stats: () => ({ entries: entries.size, bytes, maxBytes, timerActive: Boolean(timer) }),
    clear() { for (const key of [...entries.keys()]) remove(key); clearTimeout(timer); timer = null; }
  };
}
