import { VERSION } from './version.mjs';
import { spawn } from 'node:child_process';
import { resolveCodexForSpawn } from './codex-command.mjs';
import { tmpdir } from 'node:os';
import { APP_SERVER_EOF_GRACE_MS, watchProcess } from './process-lifecycle.mjs';
import { createWorkQueue } from './work-queue.mjs';
const discoveryQueue = createWorkQueue({ concurrency: 1, maxQueued: 4 });

const idPattern = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/;
// Ultra enables task delegation in the host; this editor deliberately has no execution tools.
const directEfforts = new Set(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']);
const clone = value => structuredClone(value);

export function normalizeModelOptions(items) {
  if (!Array.isArray(items)) throw new Error('模型列表格式无效。');
  const seen = new Set();
  return items.flatMap(item => {
    if (!item || item.hidden || (Array.isArray(item.inputModalities) && !item.inputModalities.includes('text'))) return [];
    const id = item.model || item.id;
    if (typeof id !== 'string' || !idPattern.test(id) || seen.has(id)) return [];
    seen.add(id);
    const entries = item.reasoningEfforts ?? item.supportedReasoningEfforts ?? [];
    const reasoningEfforts = [...new Set(entries.map(x => typeof x === 'string' ? x : x?.reasoningEffort).filter(x => directEfforts.has(x)))];
    const wanted = item.defaultEffort ?? item.defaultReasoningEffort ?? '';
    const defaultEffort = reasoningEfforts.includes(wanted) ? wanted : reasoningEfforts.includes('low') ? 'low' : reasoningEfforts[0] || '';
    return [{ id, label: String(item.label || item.displayName || id).slice(0, 180), reasoningEfforts, defaultEffort,
      availability: item.availability === 'configured' ? 'configured' : 'discovered' }];
  });
}

export function discoverCodexModels({ binary, timeoutMs = 8000, terminateTimeoutMs = 3000, spawnProcess = spawn, resolveCommand, signal } = {}) {
  return discoveryQueue.run(() => new Promise((resolve, reject) => {
    const command = resolveCodexForSpawn({ binary, spawnProcess, resolveCommand });
    const child = spawnProcess(command.command, [...command.argsPrefix, 'app-server', '--listen', 'stdio://'], { cwd: tmpdir(), windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'pipe'], env: process.env });
    const lifecycle = watchProcess(child);
    let settled = false, pending = '', expected = 0, pages = 0;
    const models = [];
    const finish = (error, value) => {
      if (settled) return;
      settled = true; clearTimeout(timer); signal?.removeEventListener('abort', abort);
      lifecycle.terminate({ timeoutMs: terminateTimeoutMs, stdinGraceMs: APP_SERVER_EOF_GRACE_MS })
        .then(() => error ? reject(error) : resolve(value), reject);
    };
    const abort = () => finish(new Error('已取消模型列表查询。'));
    const timer = setTimeout(() => finish(new Error('模型列表读取超时。')), timeoutMs);
    signal?.addEventListener('abort', abort, { once: true });
    const send = message => { if (!settled) child.stdin.write(JSON.stringify(message) + '\n'); };
    const list = cursor => {
      expected++; pages++;
      send({ id: expected, method: 'model/list', params: { limit: 100, includeHidden: false, modelProvider: 'openai', ...(cursor ? { cursor } : {}) } });
    };
    child.on('error', () => finish(new Error('无法启动模型列表查询。')));
    child.on('close', () => finish(new Error('模型列表查询提前结束。')));
    child.stdin.on('error', () => finish(new Error('模型列表连接已关闭。')));
    // Read/drain stderr without retaining authentication or configuration diagnostics.
    child.stderr.on('data', () => {});
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      if (settled) return;
      if (Buffer.byteLength(pending) + Buffer.byteLength(chunk) > 1024 * 1024) return finish(new Error('模型列表响应过长。'));
      pending += chunk;
      const lines = pending.split('\n'); pending = lines.pop();
      for (const line of lines) {
        let message; try { message = JSON.parse(line); } catch { continue; }
        if (settled || message.id !== expected) continue;
        if (message.error) return finish(new Error('当前登录无法读取模型列表。'));
        if (!message.result) continue;
        if (expected === 0) { send({ method: 'initialized', params: {} }); list(); }
        else {
          if (!Array.isArray(message.result.data)) return finish(new Error('模型列表响应格式无效。'));
          if (message.result.data.length > 100 || models.length + message.result.data.length > 500) return finish(new Error('模型列表条数超过上限。'));
          // Retain only picker fields, not provider metadata across all pages.
          models.push(...normalizeModelOptions(message.result.data));
          if (message.result.nextCursor && pages < 5) list(message.result.nextCursor);
          else return finish(null, normalizeModelOptions(models));
        }
      }
    });
    send({ id: 0, method: 'initialize', params: { clientInfo: { name: 'prompt-enhancer-model-picker', title: 'Prompt Enhancer Model Picker', version: VERSION } } });
  }), { signal });
}

export function createModelCatalog({ configuredModel, configuredEffort = 'low', backend = 'codex', modelOptions,
  discover = discoverCodexModels, now = Date.now, ttlMs = 300000 } = {}) {
  const fallback = configuredModel ? [{ id: configuredModel, label: configuredModel,
    reasoningEfforts: backend === 'codex' && configuredEffort ? [configuredEffort] : [],
    defaultEffort: backend === 'codex' ? configuredEffort : '', availability: 'configured' }] : [];
  const supplied = Array.isArray(modelOptions);
  let options = supplied ? normalizeModelOptions(modelOptions) : clone(fallback);
  let note = supplied ? '模型列表由当前测试或宿主提供。' : backend === 'codex' ? '尚未读取模型目录，当前只显示配置模型。' : 'API 模式仅使用服务端配置模型。';
  let fetchedAt = null, refreshAfter = 0, inflight = null, blockedError = null;
  const snapshot = () => ({ modelOptions: clone(options), modelCatalogNote: note, modelCatalogUpdatedAt: fetchedAt });
  return {
    snapshot,
    async refresh() {
      if (blockedError) throw blockedError;
      if (supplied || backend !== 'codex' || !discover) return snapshot();
      if (now() < refreshAfter) return snapshot();
      if (inflight) { await inflight; return snapshot(); }
      inflight = Promise.resolve().then(discover).then(found => {
        const normalized = normalizeModelOptions(found);
        if (!normalized.length) throw new Error('可用模型目录为空。');
        options = normalized;
        if (configuredModel && !options.some(x => x.id === configuredModel)) options.unshift(...clone(fallback));
        fetchedAt = new Date(now()).toISOString();
        note = '来自当前登录的模型目录；列出不等于已逐一调用验证。高推理强度通常更慢；本插件不启用自动任务分派。';
      }).catch(error => {
        if (error.code === 'PROCESS_EXIT_UNCONFIRMED') { blockedError = error; throw error; }
        // Delayed stdio is temporary. Keep the current snapshot and allow the next request to retry.
        if (error.code === 'PROCESS_CLOSE_PENDING') return false;
        // Do not keep stale alternate choices after a failed refresh/account change.
        options = clone(fallback); fetchedAt = null;
        note = '暂时无法读取模型目录，仅保留当前配置模型；未验证其他模型权限。';
      }).then(cacheResult => {
        if (cacheResult !== false) refreshAfter = now() + ttlMs;
      }).finally(() => { inflight = null; });
      await inflight; return snapshot();
    },
    resolve({ model, effort } = {}) {
      const selectedModel = model || configuredModel;
      const selected = options.find(x => x.id === selectedModel);
      if (!selected) throw new Error('所选模型不在当前目录中，请重新打开面板刷新模型列表。');
      const selectedEffort = effort ?? (selectedModel === configuredModel && selected.reasoningEfforts.includes(configuredEffort) ? configuredEffort : selected.defaultEffort);
      if (selected.reasoningEfforts.length ? !selected.reasoningEfforts.includes(selectedEffort) : !!selectedEffort) throw new Error('所选推理强度不适用于当前模型，请重新选择。');
      return { model: selectedModel, effort: selectedEffort };
    }
  };
}
