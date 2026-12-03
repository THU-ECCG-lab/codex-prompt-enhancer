const number = value => Number.isFinite(value) && value >= 0 ? value.toLocaleString('en-US') : '未返回';
export function modelEvidence(model = {}, language = 'zh-CN') {
  if (language === 'en') {
    if (model.confirmed) return `${model.confirmed} (service confirmed)`;
    if (model.runtime) return `${model.runtime} (runtime)`;
    if (model.requested) return `${model.requested} (configured, unconfirmed)`;
    return 'Model unconfirmed';
  }
  if (model.confirmed) return `${model.confirmed}（服务确认）`;
  if (model.runtime) return `${model.runtime}（运行时）`;
  if (model.requested) return `${model.requested}（配置，未确认）`;
  return '模型未确认';
}
export function usagePresentation(inference, configuredModel = '', language = 'zh-CN') {
  if (language === 'en') return englishUsage(inference,configuredModel);
  if (!inference) return { summary: `${modelEvidence({ requested: configuredModel })} · 尚未调用`, rows: [] };
  const usage = inference.usage;
  const cached = inference.cacheStatus === 'hit';
  const shared = inference.cacheStatus === 'shared';
  const restored = inference.restoredRecord === true;
  const previous = inference.previousQuestion === true;
  const model = modelEvidence(inference.model);
  const duration = Number.isFinite(inference.elapsedMs) ? `${(inference.elapsedMs / 1000).toFixed(1)} 秒` : '耗时未返回';
  const tokens = usage && Number.isFinite(usage.totalTokens) ? `${number(usage.totalTokens)} token` : '用量未返回';
  const prefix = restored ? `上次记录 · ${tokens}` : previous ? `上次增强 · ${tokens}` : cached ? '已复用 · 新增调用 0' : shared ? '共享结果 · 新增调用 0' : `本次 ${tokens}`;
  const rows = [
    ['模型', model],
    ['调用', restored ? '从本聊天的本地记录恢复，本次没有调用模型' : previous ? '其他原文的增强记录，不是当前新问题的用量' : cached ? '本地候选复用，没有新增模型调用' : shared ? '共用正在进行的生成，没有重复发起' : '独立增强模型调用'],
    [restored || previous || cached || shared ? '原始生成用量' : '本次总量', tokens],
    ['输入', number(usage?.inputTokens)], ['输出', number(usage?.outputTokens)],
    ['缓存输入（包含在输入内）', number(usage?.cachedInputTokens)],
    ['推理输出（包含在输出内）', number(usage?.reasoningOutputTokens)],
    [restored || cached || shared ? '原始生成耗时' : '耗时', duration],
  ];
  if (inference.status) rows.push(['状态', ({ cancelled: '已取消', failed: '未完成', completed: '已完成' })[inference.status] || inference.status]);
  return { summary: `${model} · ${prefix}${cached || shared ? '' : ` · ${duration}`}`, rows };
}

function englishUsage(inference,configuredModel) {
  if (!inference) return {summary:modelEvidence({requested:configuredModel},'en')+' · No calls yet',rows:[]};
  const count=value=>Number.isFinite(value)&&value>=0?value.toLocaleString('en-US'):'Not reported';
  const usage=inference.usage,cached=inference.cacheStatus==='hit',shared=inference.cacheStatus==='shared',restored=inference.restoredRecord===true,previous=inference.previousQuestion===true;
  const model=modelEvidence(inference.model,'en');
  const duration=Number.isFinite(inference.elapsedMs)?(inference.elapsedMs/1000).toFixed(1)+' s':'Time not reported';
  const tokens=usage&&Number.isFinite(usage.totalTokens)?count(usage.totalTokens)+' tokens':'Usage not reported';
  const prefix=restored?'Saved record · '+tokens:previous?'Earlier question · '+tokens:cached?'Reused · 0 new calls':shared?'Shared result · 0 new calls':'This call: '+tokens;
  const rows=[
    ['Model',model],
    ['Call',restored?'Restored from this chat’s local record; no model called now':previous?'Usage from a different original, not the current question':cached?'Local draft reused; no new model call':shared?'Shared an in-flight generation; no duplicate call':'Separate rewrite model call'],
    [restored||previous||cached||shared?'Original generation usage':'Total this call',tokens],
    ['Input',count(usage?.inputTokens)],['Output',count(usage?.outputTokens)],['Cached input (included in input)',count(usage?.cachedInputTokens)],['Reasoning output (included in output)',count(usage?.reasoningOutputTokens)],
    [restored||cached||shared?'Original generation time':'Time',duration],
  ];
  if(inference.status)rows.push(['Status',({cancelled:'Cancelled',failed:'Incomplete',completed:'Completed'})[inference.status]||inference.status]);
  return {summary:model+' · '+prefix+(cached||shared?'':' · '+duration),rows};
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
