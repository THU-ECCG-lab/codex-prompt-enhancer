import { spawn } from 'node:child_process';

export const APP_SERVER_EOF_GRACE_MS = 1000;
const watched = new WeakMap();

const exitUnconfirmed = () => Object.assign(
  new Error('无法确认后台进程树已退出，已暂停新请求。'), { code: 'PROCESS_EXIT_UNCONFIRMED' });

async function waitWithin(promise, timeoutMs) {
  let timer;
  const deadline = new Promise(resolve => { timer = setTimeout(resolve, timeoutMs); });
  try {
    return await Promise.race([promise, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

export function watchProcess(child) {
  if (watched.has(child)) return watched.get(child);
  let ended = false, stopping = null, exit = null, resolveClosed, resolveExited;
  const closed = new Promise(resolve => { resolveClosed = resolve; });
  const exited = new Promise(resolve => { resolveExited = resolve; });
  const recordExit = (code, signal) => {
    if (exit) return;
    exit = { code, signal };
    resolveExited(exit);
  };
  const exitStatus = () => {
    if (!exit && (child.exitCode != null || child.signalCode != null)) recordExit(child.exitCode, child.signalCode);
    return exit;
  };
  const finish = (code, signal) => {
    if (ended) return;
    ended = true;
    recordExit(code, signal);
    child.removeListener?.('close', finish);
    child.removeListener?.('exit', recordExit);
    child.removeListener?.('error', failed);
    resolveClosed({ code, signal });
  };
  const failed = () => { if (!child.pid) finish(null, null); };
  child.once('exit', recordExit);
  child.once('close', finish);
  child.on('error', failed);
  // Pure injected transports have no OS process. Real ChildProcess objects have kill().
  if (!child.pid && typeof child.kill !== 'function') finish(null, null);
  const lifecycle = { closed, isClosed: () => ended,
    terminate({ timeoutMs = 3000, stdinGraceMs = 0, spawnProcess = spawn, platform = process.platform } = {}) {
      if (stopping) return stopping;
      if (ended) return closed;
      const waitForPipes = async status => {
        const result = await waitWithin(closed, timeoutMs);
        if (result) return result;
        if (stdinGraceMs > 0 && status.code === 0 && !status.signal) {
          throw Object.assign(new Error('后台进程已退出，连接还在关闭，请稍后重试。'),
            { code: 'PROCESS_CLOSE_PENDING', whenClosed: closed });
        }
        throw exitUnconfirmed();
      };
      const finishOrStop = () => {
        if (ended) return closed;
        // ChildProcess exit can precede close by the lifetime of inherited stdio handles.
        const status = exitStatus();
        if (status) return waitForPipes(status);
        return new Promise((resolve, reject) => {
          let killer = null, treeConfirmed = platform !== 'win32' || !child.pid, closedValue, finished = false;
          const fail = () => {
            if (finished) return; finished = true; clearTimeout(timer);
            reject(exitUnconfirmed());
          };
          const complete = () => { if (!finished && treeConfirmed && closedValue) { finished = true; clearTimeout(timer); resolve(closedValue); } };
          const timer = setTimeout(() => { try { killer?.kill(); } catch {} fail(); }, timeoutMs);
          closed.then(value => { closedValue = value; complete(); });
          const fallback = () => {
            if (exitStatus()) return;
            try { child.kill(platform === 'win32' ? undefined : 'SIGKILL'); } catch {}
          };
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
      const gracefulStop = async () => {
        if (!exitStatus()) {
          // App Server shuts down on EOF. Wait for exit before deciding whether to force-stop.
          try {
            if (!child.stdin.destroyed && !child.stdin.writableEnded) child.stdin.end();
          } catch {
            return finishOrStop();
          }
          await waitWithin(exited, stdinGraceMs);
        }
        return finishOrStop();
      };
      // After forced Windows cleanup starts, a parent close alone does not confirm the tree.
      stopping = stdinGraceMs > 0 && child.stdin ? gracefulStop() : finishOrStop();
      return stopping;
    }
  };
  watched.set(child, lifecycle);
  return lifecycle;
}
export const terminateProcessTree = (child, options) => watchProcess(child).terminate(options);
