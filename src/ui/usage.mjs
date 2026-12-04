
const phases={preparing:['准备输入','Preparing input'],'starting-cli':['启动 CLI','Starting CLI'],'session-started':['CLI 会话已建立','CLI session started'],'turn-started':['模型轮次已开始','Turn started'],'receiving-output':['接收输出','Receiving output'],'turn-completed':['轮次已完成','Turn completed'],'reading-output':['读取结果文件','Reading output file'],'panel-transport':['面板通信','Panel transport']};
const classifications={'unknown':['原因未确定','Cause unknown'],'model-config':['模型参数','Model settings'],'model-unavailable':['模型可用性','Model availability'],'authentication':['登录或权限','Authentication or access'],'rate-limit':['额度或频率限制','Quota or rate limit'],'proxy':['代理连接','Proxy connection'],'tls':['TLS 或证书','TLS or certificate'],'network':['网络或重连','Network or reconnect'],'cli-incompatible':['CLI 参数兼容性','CLI compatibility']};
const diagnosticCodes=new Set(['CODEX_TIMEOUT','CODEX_UNKNOWN','CODEX_MODEL_CONFIG','CODEX_MODEL_UNAVAILABLE','CODEX_AUTHENTICATION','CODEX_RATE_LIMIT','CODEX_PROXY','CODEX_TLS','CODEX_NETWORK','CODEX_CLI_INCOMPATIBLE','CODEX_NOT_FOUND','CODEX_START_FAILED','CODEX_INVALID_OVERRIDE','CODEX_OUTPUT_MISSING','CODEX_OUTPUT_INVALID','PROCESS_EXIT_UNCONFIRMED','PANEL_RESPONSE_TIMEOUT','PANEL_CONNECTION_FAILED']);
// Copy only fixed diagnostic fields, never prompts, arbitrary stderr or configuration.
export function safeDiagnosticRecord(inference) {
  const d=inference?.diagnostic;
  if(!d || typeof d!=='object')return null;
  const out={schemaVersion:1};
  if(diagnosticCodes.has(d.code))out.code=d.code;
  if(Object.hasOwn(phases,d.phase))out.phase=d.phase;
  if(Object.hasOwn(classifications,d.classification))out.classification=d.classification;
  if(['native','npm','injected','unknown'].includes(d.launcher))out.launcher=d.launcher;
  if(d.configMode==='isolated-user-config')out.configMode=d.configMode;
  if(d.authSource==='inherited-codex-home')out.authSource=d.authSource;
  for(const key of ['eventCount','inputBytes','timeoutMs'])if(Number.isSafeInteger(d[key])&&d[key]>=0)out[key]=d[key];
  if(Number.isFinite(inference.elapsedMs)&&inference.elapsedMs>=0)out.elapsedMs=Math.round(inference.elapsedMs);
  if(Number.isInteger(d.exitCode)&&Math.abs(d.exitCode)<2147483648)out.exitCode=d.exitCode;
  for(const key of ['retryObserved','cancellationAcknowledged'])if(typeof d[key]==='boolean')out[key]=d[key];
  if(d.proxyEnvironment&&typeof d.proxyEnvironment==='object'){
    out.proxyEnvironment={};
    for(const key of ['httpsProxyPresent','httpProxyPresent','allProxyPresent','noProxyPresent'])if(typeof d.proxyEnvironment[key]==='boolean')out.proxyEnvironment[key]=d.proxyEnvironment[key];
  }
  return out;
}
function diagnosticRows(inference,language) {
  const d=safeDiagnosticRecord(inference);if(!d)return [];
  const en=language==='en',index=en?1:0,rows=[];
  if(d.code)rows.push([en?'Diagnostic code':'诊断代码',d.code]);
  if(d.phase)rows.push([en?'Last observed stage':'最后观察阶段',phases[d.phase][index]]);
  if(d.classification)rows.push([en?'Failure signal':'错误线索',classifications[d.classification][index]]);
  if(typeof d.retryObserved==='boolean')rows.push([en?'Reconnect observed':'观察到重连',d.retryObserved?(en?'Yes':'是'):(en?'No evidence observed':'未观察到证据')]);
  if(d.launcher)rows.push([en?'CLI launcher':'CLI 启动入口',d.launcher]);
  if(d.inputBytes!==undefined)rows.push([en?'Submitted JSON bytes':'提交 JSON 字节数',String(d.inputBytes)]);
  if(d.configMode)rows.push([en?'User config':'用户配置',en?'Isolated; not the main chat settings':'独立隔离；不等同主聊天设置']);
  return rows;
}

const number = value => Number.isFinite(value) && value >= 0 ? value.toLocaleString('en-US') : '未返回';
// Display labels never replace the exact request or response model identifiers.
export function modelDisplayName(id = '', options = []) {
  if (!id) return '';
  const label = options.find(option => option.id === id)?.label;
  if (typeof label === 'string' && label && label !== id) return label;
  return id === 'gpt-6.2-sol' ? 'GPT-6.2 Sol' : id;
}
function modelIdentity(id, options, missing) {
  if (!id) return missing;
  const label = modelDisplayName(id, options);
  return label === id ? id : label + ' (' + id + ')';
}
export function modelEvidence(model = {}, language = 'zh-CN', options = []) {
  const en = language === 'en';
  if (model.confirmed) return (en ? 'Service returned: ' : '服务返回：') + modelDisplayName(model.confirmed, options);
  if (model.runtime) return (en ? 'CLI reported: ' : 'CLI 报告：') + modelDisplayName(model.runtime, options);
  if (model.requested) return (en ? 'Requested: ' : '请求模型：') + modelDisplayName(model.requested, options);
  return en ? 'Model not reported' : '模型信息未返回';
}
function modelRows(inference, selectedModel, language, options) {
  const en = language === 'en', model = inference?.model || {};
  const rows = [[en ? 'Next request model' : '下次请求模型', modelIdentity(selectedModel, options, en ? 'Not selected' : '未选择')]];
  if (!inference) return rows;
  rows.push(
    [en ? 'Recorded request model' : '本条记录请求模型', modelIdentity(model.requested, options, en ? 'Not recorded' : '未记录')],
    [en ? 'CLI reported model' : 'CLI 报告模型', modelIdentity(model.runtime, options, en ? 'Not reported' : '未返回')],
    [en ? 'Service returned model' : '服务返回模型', modelIdentity(model.confirmed, options, en ? 'Not reported; actual model unconfirmed' : '未返回；实际模型尚未确认')],
  );
  return rows;
}
export function usagePresentation(inference, configuredModel = '', language = 'zh-CN', modelOptions = []) {
  if (language === 'en') return englishUsage(inference,configuredModel,modelOptions);
  if (!inference) return { summary: `待调用：${modelDisplayName(configuredModel,modelOptions) || '未选择模型'} · 尚未调用`, rows: modelRows(null,configuredModel,language,modelOptions) };
  const usage = inference.usage;
  const cached = inference.cacheStatus === 'hit';
  const shared = inference.cacheStatus === 'shared';
  const restored = inference.restoredRecord === true;
  const previous = inference.previousQuestion === true;
  const previousSettings = inference.previousSettings === true || Boolean(configuredModel && inference.model?.requested && configuredModel !== inference.model.requested);
  const model = modelEvidence(inference.model,language,modelOptions);
  const duration = Number.isFinite(inference.elapsedMs) ? `${(inference.elapsedMs / 1000).toFixed(1)} 秒` : '耗时未返回';
  const tokens = usage && Number.isFinite(usage.totalTokens) ? `${number(usage.totalTokens)} token` : '用量未返回';
  const prefix = restored ? `上次记录 · ${tokens}` : previous ? `上次增强 · ${tokens}` : previousSettings ? `上次配置 · ${tokens}` : cached ? '已复用 · 新增调用 0' : shared ? '共享请求 · 新增调用 0' : `本次 ${tokens}`;
  const rows = [
    ...modelRows(inference,configuredModel,language,modelOptions),
    ['调用', restored ? '从本聊天的本地记录恢复，本次没有调用模型' : previous ? '其他原文的增强记录，不是当前新问题的用量' : previousSettings ? '之前配置的增强记录，不是下次请求的用量' : cached ? '本地候选复用，没有新增模型调用' : shared ? '共享同一次增强请求，没有重复发起' : inference.newModelCalls === 0 ? '本请求未新增独立生成；用量以返回记录为准' : '独立增强请求'],
    [restored || previous || previousSettings || cached || shared ? '原始生成用量' : '本次总量', tokens],
    ['输入', number(usage?.inputTokens)], ['输出', number(usage?.outputTokens)],
    ['缓存输入（包含在输入内）', number(usage?.cachedInputTokens)],
    ['推理输出（包含在输出内）', number(usage?.reasoningOutputTokens)],
    [restored || previous || previousSettings || cached || shared ? '原始生成耗时' : '耗时', duration],
  ];
  if (inference.status) rows.push(['状态', ({ cancelled: '已取消', failed: '未完成', completed: '已完成' })[inference.status] || inference.status]);
  rows.push(...diagnosticRows(inference,language));
  return { summary: `${model} · ${inference.status === 'failed' ? '未完成 · ' : inference.status === 'cancelled' ? '已取消 · ' : ''}${prefix}${cached || shared ? '' : ` · ${duration}`}`, rows };
}

function englishUsage(inference,configuredModel,modelOptions) {
  if (!inference) return {summary:'Next request: '+(modelDisplayName(configuredModel,modelOptions)||'No model selected')+' · No calls yet',rows:modelRows(null,configuredModel,'en',modelOptions)};
  const count=value=>Number.isFinite(value)&&value>=0?value.toLocaleString('en-US'):'Not reported';
  const usage=inference.usage,cached=inference.cacheStatus==='hit',shared=inference.cacheStatus==='shared',restored=inference.restoredRecord===true,previous=inference.previousQuestion===true;
  const previousSettings=inference.previousSettings===true || Boolean(configuredModel && inference.model?.requested && configuredModel!==inference.model.requested);
  const model=modelEvidence(inference.model,'en',modelOptions);
  const duration=Number.isFinite(inference.elapsedMs)?(inference.elapsedMs/1000).toFixed(1)+' s':'Time not reported';
  const tokens=usage&&Number.isFinite(usage.totalTokens)?count(usage.totalTokens)+' tokens':'Usage not reported';
  const prefix=restored?'Saved record · '+tokens:previous?'Earlier question · '+tokens:previousSettings?'Previous settings · '+tokens:cached?'Reused · 0 new calls':shared?'Shared request · 0 new calls':'This call: '+tokens;
  const rows=[
    ...modelRows(inference,configuredModel,'en',modelOptions),
    ['Call',restored?'Restored from this chat’s local record; no model called now':previous?'Usage from a different original, not the current question':previousSettings?'Usage from earlier settings, not the next request':cached?'Local draft reused; no new model call':shared?'Shared the same rewrite request; no duplicate call':inference.newModelCalls === 0 ? 'No separate generation started for this request; see reported usage' : 'Separate rewrite request'],
    [restored||previous||previousSettings||cached||shared?'Original generation usage':'Total this call',tokens],
    ['Input',count(usage?.inputTokens)],['Output',count(usage?.outputTokens)],['Cached input (included in input)',count(usage?.cachedInputTokens)],['Reasoning output (included in output)',count(usage?.reasoningOutputTokens)],
    [restored||previous||previousSettings||cached||shared?'Original generation time':'Time',duration],
  ];
  if(inference.status)rows.push(['Status',({cancelled:'Cancelled',failed:'Incomplete',completed:'Completed'})[inference.status]||inference.status]);
  rows.push(...diagnosticRows(inference,'en'));
  return {summary:model+' · '+(inference.status==='failed'?'Incomplete · ':inference.status==='cancelled'?'Cancelled · ':'')+prefix+(cached||shared?'':' · '+duration),rows};
}

// A small scheduler keeps only the newest edit while a generation is running.
export function createAutoScheduler({ run, clock = () => Date.now(), setTimer = setTimeout, clearTimer = clearTimeout, delay = 3000, interval = 8000 }) {
  let timer, queued = false, enabled = false, composing = false, busy = false, lastEdit = 0, lastCall = -Infinity;
  function stopTimer() { if (timer !== undefined) clearTimer(timer); timer = undefined; }
  function arm() {
    stopTimer();
    if (!enabled || !queued || composing || busy) return;
    const wait = Math.max(0, lastEdit + delay - clock(), lastCall + interval - clock());
    timer = setTimer(() => {
      timer = undefined;
      if (!enabled || !queued || composing || busy) return;
      queued = false; lastCall = clock(); run();
    }, wait);
  }
  return {
    enable(value) { enabled = !!value; if (!enabled) queued = false; arm(); },
    edit() { queued = true; lastEdit = clock(); arm(); },
    composition(value) { composing = !!value; if (!composing && queued) lastEdit = clock(); arm(); },
    busy(value) { busy = !!value; arm(); },
    started() { lastCall = clock(); busy = true; queued = false; arm(); },
    cancel() { queued = false; stopTimer(); },
  };
}
