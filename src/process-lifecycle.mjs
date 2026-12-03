import { spawn } from 'node:child_process';

const watched = new WeakMap();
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
    terminate({ timeoutMs = 3000, spawnProcess = spawn, platform = process.platform } = {}) {
      if (ended) return closed;
      if (stopping) return stopping;
      stopping = new Promise((resolve, reject) => {
        let killer = null, treeConfirmed = platform !== 'win32' || !child.pid, closedValue, finished = false;
        const fail = () => {
          if (finished) return; finished = true; clearTimeout(timer);
          reject(Object.assign(new Error('无法确认后台进程树已退出；已暂停新请求，请重新连接插件。'), { code: 'PROCESS_EXIT_UNCONFIRMED' }));
        };
        const complete = () => { if (!finished && treeConfirmed && closedValue) { finished = true; clearTimeout(timer); resolve(closedValue); } };
        const timer = setTimeout(() => { try { killer?.kill(); } catch {} fail(); }, timeoutMs);
        closed.then(value => { closedValue = value; complete(); });
        const fallback = () => { try { child.kill(platform === 'win32' ? undefined : 'SIGKILL'); } catch {} };
        try {
          // Do not close stdin first: an EOF exit can race taskkill and hide unconfirmed descendants.
          if (platform === 'win32' && child.pid) {
            killer = spawnProcess('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' });
            killer.once('error', () => { fallback(); fail(); });
            killer.once('close', code => {
              if (code === 0) { treeConfirmed = true; complete(); }
              else { if (!ended) fallback(); fail(); }
            });
          } else fallback();
        } catch { fallback(); if (!treeConfirmed) fail(); }
      });
      return stopping;
    }
  };
  watched.set(child, lifecycle);
  return lifecycle;
}
export const terminateProcessTree = (child, options) => watchProcess(child).terminate(options);
