import { spawn } from 'node:child_process';

export const APP_SERVER_EOF_GRACE_MS = 1000;
const watched = new WeakMap();

async function closeStdinAndWait(child, closed, graceMs) {
  let timer;
  const deadline = new Promise(resolve => { timer = setTimeout(resolve, graceMs); });
  try {
    // The app-server stdio transport shuts down on EOF. Wait for the child and its pipes to close.
    if (!child.stdin.destroyed && !child.stdin.writableEnded) child.stdin.end();
    return await Promise.race([closed, deadline]);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}
export function watchProcess(child) {
  if (watched.has(child)) return watched.get(child);
  let ended = false, stopping = null, resolveClosed;
  const closed = new Promise(resolve => { resolveClosed = resolve; });
  const finish = (code, signal) => {
    if (ended) return;
    ended = true; child.removeListener?.('close', finish); child.removeListener?.('error', failed);
    resolveClosed({ code, signal });
  };
  const failed = () => { if (!child.pid) finish(null, null); };
  child.once('close', finish); child.on('error', failed);
  // Pure injected transports have no OS process. Real ChildProcess objects have kill().
  if (!child.pid && typeof child.kill !== 'function') finish(null, null);
  const lifecycle = { closed, isClosed: () => ended,
    terminate({ timeoutMs = 3000, stdinGraceMs = 0, spawnProcess = spawn, platform = process.platform } = {}) {
      if (stopping) return stopping;
      if (ended) return closed;
      const forceStop = () => {
        if (ended) return closed;
        return new Promise((resolve, reject) => {
          let killer = null, treeConfirmed = platform !== 'win32' || !child.pid, closedValue, finished = false;
          const fail = () => {
            if (finished) return; finished = true; clearTimeout(timer);
            reject(Object.assign(new Error('无法确认后台进程树已退出，已暂停新请求。'), { code: 'PROCESS_EXIT_UNCONFIRMED' }));
          };
          const complete = () => { if (!finished && treeConfirmed && closedValue) { finished = true; clearTimeout(timer); resolve(closedValue); } };
          const timer = setTimeout(() => { try { killer?.kill(); } catch {} fail(); }, timeoutMs);
          closed.then(value => { closedValue = value; complete(); });
          const fallback = () => { try { child.kill(platform === 'win32' ? undefined : 'SIGKILL'); } catch {} };
          try {
            if (platform === 'win32' && child.pid) {
              killer = spawnProcess('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' });
              killer.once('error', () => { if (!ended) fallback(); fail(); });
              killer.once('close', code => {
                if (code === 0) { treeConfirmed = true; complete(); }
                else { if (!ended) fallback(); fail(); }
              });
            } else fallback();
          } catch { if (!ended) fallback(); if (!treeConfirmed) fail(); }
        });
      };
      // Only callers with an EOF shutdown protocol opt into the grace period.
      // Once forced cleanup starts, a Windows parent close alone still proves nothing about the tree.
      stopping = stdinGraceMs > 0 && child.stdin
        ? closeStdinAndWait(child, closed, stdinGraceMs).then(exit => exit ?? forceStop())
        : forceStop();
      return stopping;
    }
  };
  watched.set(child, lifecycle);
  return lifecycle;
}
export const terminateProcessTree = (child, options) => watchProcess(child).terminate(options);
