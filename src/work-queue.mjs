const cancelled = () => Object.assign(new Error('已取消排队，未调用模型。'), { code: 'REQUEST_CANCELLED' });
export function createWorkQueue({ concurrency = 1, maxQueued = 4 } = {}) {
  let active = 0, blocked = null;
  const waiting = [];
  const pendingCloses = new Set();
  const blockingError = () => blocked ?? pendingCloses.values().next().value;
  const rejectWaiting = error => { for (const job of waiting.splice(0)) { job.signal?.removeEventListener('abort', job.abort); job.reject(error); } };
  const drain = () => {
    while (!blockingError() && active < concurrency && waiting.length) {
      const job = waiting.shift(); job.signal?.removeEventListener('abort', job.abort);
      if (job.signal?.aborted) { job.reject(cancelled()); continue; }
      active++;
      // Work owns cancellation and reports any stdio cleanup that remains pending.
      let work;
      try { work = job.work(); } catch (error) { work = Promise.reject(error); }
      Promise.resolve(work).then(value => { active--; job.resolve(value); drain(); }, error => {
        active--;
        if (error.code === 'PROCESS_EXIT_UNCONFIRMED') {
          blocked = error;
          rejectWaiting(error);
        } else if (error.code === 'PROCESS_CLOSE_PENDING' && error.whenClosed) {
          // Hold the queue until these pipes close, without starting a new process or retrying a job.
          pendingCloses.add(error);
          rejectWaiting(error);
          void error.whenClosed.then(() => pendingCloses.delete(error));
        }
        job.reject(error); drain();
      });
    }
  };
  return {
    run(work, { signal } = {}) {
      const unavailable = blockingError();
      if (unavailable) return Promise.reject(unavailable);
      if (signal?.aborted) return Promise.reject(cancelled());
      if (active >= concurrency && waiting.length >= maxQueued) return Promise.reject(Object.assign(new Error('后台队列已满，请稍后重试；原文已保留。'), { code: 'QUEUE_FULL' }));
      return new Promise((resolve, reject) => {
        const job = { work, signal, resolve, reject, abort: null };
        job.abort = () => { const index = waiting.indexOf(job); if (index >= 0) { waiting.splice(index, 1); signal.removeEventListener('abort', job.abort); reject(cancelled()); } };
        waiting.push(job); signal?.addEventListener('abort', job.abort, { once: true }); drain();
      });
    },
    stats: () => ({ active, queued: waiting.length, blocked: Boolean(blockingError()) })
  };
}
