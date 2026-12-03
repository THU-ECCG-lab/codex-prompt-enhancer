// Skip serialization entirely when no draft data changed. Weak keys cannot retain evicted chats.
export function createDraftPersistence({write, serialize}) {
  const saved = new WeakMap();
  return {
    save(state) {
      if (saved.get(state) === state.storageRevision) return true;
      write(state.scopeKey, serialize(state));
      saved.set(state, state.storageRevision);
      return true;
    },
  };
}

// Refuse a scope switch rather than discard a draft when storage is unavailable.
export function retainScope(scopes, key, value, {save, protect, limit = 3}) {
  if (scopes.has(key)) { scopes.delete(key); scopes.set(key, value); return true; }
  if (scopes.size >= limit) {
    const victim = [...scopes].find(([id]) => id !== protect);
    if (!victim || !save(victim[1])) return false;
    scopes.delete(victim[0]);
  }
  scopes.set(key, value);
  return true;
}

export function countCharacters(text) {
  let count = 0;
  for (const character of text) count += 1;
  return count;
}

export function createLifecycle({setTimer = setTimeout, clearTimer = clearTimeout, setRepeater = setInterval, clearRepeater = clearInterval} = {}) {
  const controller = new AbortController(), timers = new Set(), repeaters = new Set();
  let disposed = false;
  return {
    get disposed() { return disposed; },
    listen(target, name, fn) { target.addEventListener(name, fn, {signal:controller.signal}); },
    timeout(fn, ms) {
      if (disposed) return undefined;
      const id = setTimer(() => { timers.delete(id); if (!disposed) fn(); }, ms); timers.add(id); return id;
    },
    clearTimeout(id) { if (id !== undefined) { clearTimer(id); timers.delete(id); } },
    interval(fn, ms) { if (disposed) return undefined; const id = setRepeater(fn, ms); repeaters.add(id); return id; },
    dispose() {
      if (disposed) return;
      disposed = true; controller.abort();
      for (const id of timers) clearTimer(id);
      for (const id of repeaters) clearRepeater(id);
      timers.clear(); repeaters.clear();
    },
  };
}
