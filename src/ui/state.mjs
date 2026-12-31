import { safeDiagnosticRecord } from './usage.mjs';
import { modelConfigKey } from './preferences.mjs';
const MAX_HISTORY = 80;
const HISTORY_CHAR_BUDGET = 500000;
export const MAX_STORED_CHARS = 2000000;
export const ORIGINAL_LIMIT = 20000;
export const CANDIDATE_LIMIT = 30000;
export const FIXED_CONSTRAINT_LIMIT = 1500;
const fields = ['input', 'original', 'candidate', 'candidateOriginal', 'candidateStale', 'candidateConfigKey', 'candidateContextKey', 'manualContext', 'fixedConstraints', 'includeProject', 'assumptions', 'changes', 'contextSources'];
const clone = value => JSON.parse(JSON.stringify(value));
const snapshot = s => Object.fromEntries(fields.map(key => [key, clone(s[key])]));

export function createState({ scopeKey, initialPrompt = '', conversationContext = '', contextLabel = '当前面板', contextHandle = '', contextPacket = {} } = {}) {
  if (!scopeKey) throw new Error('需要独立的草稿范围。');
  return { scopeKey, input: initialPrompt, original: null, candidate: '', candidateOriginal: '', candidateStale: false, candidateConfigKey: '', modelConfig: {model:'',effort:''}, configRevision: 0,
    conversationContext, contextLabel, openingPrompt: initialPrompt, manualContext: '', fixedConstraints: '', candidateContextKey: '', includeProject: true, assumptions: [], changes: [], contextSources: [],
    contextHandle, contextPacket: clone(contextPacket), contextRevision: 0,
    lastInference: null, lastInferenceOriginal: null, usageLedger: {}, revision: 0, storageRevision: 0, pending: null, history: [] };
}

function boundedHistory(history) {
  let size = 0, start = history.length;
  while (start > 0 && history.length - start < MAX_HISTORY) {
    const next = JSON.stringify(history[start - 1]).length;
    if (size + next > HISTORY_CHAR_BUDGET) break;
    size += next; start -= 1;
  }
  return history.slice(start);
}
function checkpoint(s, group = '', now = Date.now()) {
  const previous = s.editGroup;
  if (group && previous?.kind === group && now - previous.last < 750 && now - previous.started < 3000) {
    previous.last = now; return;
  }
  s.editGroup = group ? {kind:group,started:now,last:now} : null;
  s.history.push(snapshot(s));
  s.history = boundedHistory(s.history);
}
function invalidate(s) { s.revision += 1; s.storageRevision += 1; s.pending = null; }
function resetCandidate(s) {
  s.candidate = ''; s.candidateOriginal = ''; s.candidateStale = false;
  s.candidateConfigKey = ''; s.candidateContextKey = '';
  s.assumptions = []; s.changes = []; s.contextSources = [];
}
export const contextKey = s => JSON.stringify([s.conversationContext,s.manualContext,s.includeProject,s.contextPacket?.projectSummary || '',s.contextPacket?.projectRules || '',s.fixedConstraints || '']);
function reconcileCandidate(s) {
  s.candidateStale = !!s.candidate && (s.candidateOriginal !== s.input || s.candidateConfigKey !== modelConfigKey(s.modelConfig) || s.candidateContextKey !== contextKey(s));
}
export function effectiveConversation(s) {
  if (s.fixedConstraints.length > FIXED_CONSTRAINT_LIMIT) throw new Error('固定约束超过 1500 字符，请精简后再生成；原文仍保留。');
  const fixed = s.fixedConstraints ? '【本聊天固定约束 · 用户优先】\n' + s.fixedConstraints + '\n\n【已绑定聊天背景】\n' : '';
  const manual = s.manualContext ? '\n\n【用户补充】\n' + s.manualContext : '';
  const marker = '[背景前部已截短，保留近期对话]\n';
  const limit = 12000 - manual.length - fixed.length;
  if (limit < marker.length) throw new Error('补充背景过长，请精简；固定约束不会被自动裁掉。');
  const base = s.conversationContext.length > limit ? marker + s.conversationContext.slice(-(limit-marker.length)) : s.conversationContext;
  return fixed + base + manual;
}
export function editFixedConstraints(s, text, now = Date.now()) {
  if (s.fixedConstraints === text) return;
  checkpoint(s, 'fixed', now); s.fixedConstraints = text; s.contextRevision += 1; reconcileCandidate(s); invalidate(s);
}
export function editManualContext(s, text, now = Date.now()) {
  if (s.manualContext === text) return;
  checkpoint(s, 'manual', now); s.manualContext = text; s.contextRevision += 1; reconcileCandidate(s); invalidate(s);
}

export function editInput(s, text, now = Date.now()) {
  if (s.input === text) return false;
  // Replacing the original starts a new input revision without requiring New question.
  // The previous input/candidate remains recoverable through undo.
  checkpoint(s, 'input', now); s.input = text; s.original = null; resetCandidate(s); invalidate(s);
  return true;
}
export function editCandidate(s, text, now = Date.now()) {
  if (s.candidate === text) return;
  const needsReview = s.candidateStale;
  checkpoint(s, 'candidate', now); s.candidate = text;
  if (!needsReview) { s.candidateOriginal = s.input; s.candidateConfigKey = modelConfigKey(s.modelConfig); s.candidateContextKey = contextKey(s); }
  reconcileCandidate(s); invalidate(s);
}
export function acknowledgeCandidate(s) {
  if (!s.candidate.trim() || s.pending) return false;
  checkpoint(s); s.candidateOriginal = s.input; s.candidateConfigKey = modelConfigKey(s.modelConfig); s.candidateContextKey = contextKey(s);
  s.candidateStale = false; invalidate(s); return true;
}
export function setModelConfig(s, config) {
  if (modelConfigKey(s.modelConfig) === modelConfigKey(config)) return false;
  s.modelConfig = { model: config.model || '', effort: config.effort || '' };
  s.configRevision += 1; reconcileCandidate(s); invalidate(s); return true;
}
export function editContext(s, { conversationContext = s.conversationContext, contextLabel = s.contextLabel, includeProject = s.includeProject } = {}) {
  if (s.conversationContext === conversationContext && s.contextLabel === contextLabel && s.includeProject === includeProject) return;
  checkpoint(s); Object.assign(s, { conversationContext, contextLabel, includeProject });
  s.contextSources = []; s.contextRevision += 1; reconcileCandidate(s); invalidate(s);
}
// Handles are session capabilities, never restored from draft storage or undo history.
export function bindContext(s, { contextHandle = '', contextPacket = {} } = {}) {
  const before = contextKey(s), handleChanged = s.contextHandle !== contextHandle;
  s.contextHandle = contextHandle; s.contextPacket = clone(contextPacket);
  if (typeof contextPacket.conversationSummary === 'string') s.conversationContext = contextPacket.conversationSummary;
  if (typeof contextPacket.label === 'string') s.contextLabel = contextPacket.label;
  const changed = before !== contextKey(s);
  if (changed) { s.contextSources = []; s.contextRevision += 1; reconcileCandidate(s); }
  if (changed || handleChanged) invalidate(s);
}
export function acceptInitialPrompt(s, text) {
  if (typeof text !== 'string' || !text || text === s.openingPrompt) return false;
  s.openingPrompt = text;
  s.storageRevision += 1;
  if (text === s.input) return false;
  // A new explicit question wins over a saved draft; one undo recovers the prior question.
  checkpoint(s); s.input = text; s.original = null; resetCandidate(s); invalidate(s); return true;
}
export function beginRequest(s, id) {
  if (!s.input.trim()) throw new Error('先写下你想问的问题。');
  if (s.input.length > ORIGINAL_LIMIT) throw new Error('原文超过 20000 字符，请精简后再生成；完整原文仍保留，可复制。');
  if (!id) throw new Error('缺少请求标记。');
  s.original = s.input;
  const token = { id, original:s.input, revision: s.revision, scopeKey: s.scopeKey, contextHandle: s.contextHandle, contextRevision: s.contextRevision, configRevision: s.configRevision };
  s.pending = token;
  s.storageRevision += 1;
  return { ...token };
}
export function cancelRequest(s) { invalidate(s); }
export function applyResult(s, token, result) {
  if (!s.pending || s.pending.id !== token.id || s.input !== token.original || s.scopeKey !== token.scopeKey || s.revision !== token.revision || s.contextHandle !== token.contextHandle || s.contextRevision !== token.contextRevision || s.configRevision !== token.configRevision || result.requestId !== token.id) return false;
  if (result.sourceOriginal !== undefined && result.sourceOriginal !== token.original) return false;
  if (typeof result.enhanced !== 'string' || !result.enhanced.trim()) throw new Error('增强结果为空，请重试。');
  checkpoint(s);
  s.candidate = result.enhanced;
  s.candidateOriginal = token.original;
  s.candidateStale = false;
  s.candidateConfigKey = modelConfigKey(s.modelConfig);
  s.candidateContextKey = contextKey(s);
  s.assumptions = Array.isArray(result.assumptions) ? result.assumptions.map(String) : [];
  s.changes = Array.isArray(result.changes) ? result.changes.map(String) : [];
  s.contextSources = Array.isArray(result.contextSources) ? clone(result.contextSources) : [];
  invalidate(s);
  return true;
}
// Generation metadata is not draft content: undo/restore must not roll it back or charge twice.
export function recordInference(s, inference, original = s.input) {
  if (!inference || typeof inference !== 'object') return;
  const diagnostic = safeDiagnosticRecord(inference);
  s.lastInference = {...storedInference(inference),restoredRecord:false,...(diagnostic?{diagnostic}:{})};
  // The latest safe diagnostic lives only in memory; storedInference intentionally
  // excludes it from persisted drafts, undo snapshots and the usage ledger.
  s.lastInferenceOriginal = typeof original === 'string' ? original : null;
  s.storageRevision += 1;
  const id = inference.generationId;
  if (typeof id === 'string' && id && id !== '__proto__' && id !== 'constructor' && (inference.newModelCalls === 1 || Object.hasOwn(s.usageLedger,id))) {
    s.usageLedger[id] = storedInference(inference);
    const ids = Object.keys(s.usageLedger);
    for (let i = 0; i < ids.length - 64; i++) delete s.usageLedger[ids[i]];
  }
}
export function restoreOriginal(s) {
  if (s.original === null || s.original !== s.input) return false;
  checkpoint(s); s.input = s.original; s.candidate = s.original; s.candidateOriginal = s.original; s.candidateStale = false; s.candidateConfigKey = modelConfigKey(s.modelConfig); s.candidateContextKey = contextKey(s);
  s.assumptions = []; s.changes = []; s.contextSources = []; invalidate(s); return true;
}
export function undo(s) {
  s.editGroup = null;
  const previous = s.history.pop();
  if (!previous) return false;
  for (const key of fields) if (previous[key] !== undefined) s[key] = previous[key];
  s.candidateOriginal = previous.candidateOriginal ?? (previous.original === previous.input ? previous.input : '');
  if (s.original !== s.input) s.original = null;
  if (s.candidate && s.candidateOriginal !== s.input) s.candidateStale = true;
  s.candidateConfigKey = previous.candidateConfigKey || '';
  if (s.candidate && s.candidateConfigKey !== modelConfigKey(s.modelConfig)) s.candidateStale = true;
  if (s.candidate && s.candidateContextKey !== contextKey(s)) s.candidateStale = true;
  invalidate(s); return true;
}
// Bring back text only. Runtime capabilities, settings and usage remain with the active chat.
export function restoreTextPreview(s, previous) {
  if (s.pending || !s.history.includes(previous) || typeof previous.input !== 'string' ||
      typeof previous.candidate !== 'string' || (!previous.input && !previous.candidate)) return false;
  if (JSON.stringify(snapshot(s)).length > HISTORY_CHAR_BUDGET) return false;
  checkpoint(s);
  s.input = previous.input; s.original = previous.original === previous.input ? previous.original : null;
  resetCandidate(s); s.candidate = previous.candidate;
  if (s.candidate) {
    s.candidateOriginal = previous.candidateOriginal ?? previous.input;
    s.candidateStale = true;
  }
  invalidate(s);
  return true;
}
export function clearDraft(s) {
  checkpoint(s); s.input = ''; s.original = null; resetCandidate(s); invalidate(s);
}
export function stageText(s) {
  if (!s.candidate.trim()) throw new Error('先生成或填写候选稿。');
  if (s.pending) throw new Error('请等待当前增强完成，或取消后再采用。');
  if (s.candidate.length > CANDIDATE_LIMIT) throw new Error('候选稿超过 30000 字符，请精简后再采用；完整内容仍保留，可复制。');
  if (s.candidateStale || s.candidateOriginal !== s.input) throw new Error('原话或上下文已改变，请重新增强，或核对后点击“已核对，保留此稿”。');
  return s.candidate;
}
function storedInference(value) {
  if (!value || typeof value !== 'object') return null;
  const out = {model:{},usage:null};
  for (const key of ['requested','runtime','confirmed']) out.model[key] = typeof value.model?.[key] === 'string' ? value.model[key].slice(0,128) : null;
  if (value.usage && typeof value.usage === 'object') {
    out.usage = {};
    for (const key of ['inputTokens','outputTokens','totalTokens','cachedInputTokens','reasoningOutputTokens']) {
      const n = value.usage[key]; out.usage[key] = Number.isFinite(n) && n >= 0 ? n : null;
    }
  }
  for (const key of ['elapsedMs','newModelCalls']) if (Number.isFinite(value[key]) && value[key] >= 0) out[key] = value[key];
  for (const key of ['generationId','requestedEffort','cacheStatus','status']) if (typeof value[key] === 'string') out[key] = value[key].slice(0,100);
  return out;
}
export function serializeState(s) {
  for (const key of ['input','original','candidate','candidateOriginal','candidateContextKey','manualContext','fixedConstraints']) {
    if (typeof s[key] === 'string' && s[key].length > 500000) throw new Error('文字超出本地保存上限，完整内容仍在面板，请先复制。');
  }
  const encoded = JSON.stringify({ schemaVersion: 5, scopeKey: s.scopeKey, ...snapshot(s), openingPrompt:s.openingPrompt, conversationContext:s.conversationContext, contextLabel:s.contextLabel, contextPacket:s.contextPacket, lastInference:storedInference(s.lastInference), lastInferenceOriginal:s.lastInferenceOriginal, history: boundedHistory(s.history) });
  if (encoded.length > MAX_STORED_CHARS) throw new Error('草稿超出本地保存上限，完整内容仍在面板，请复制后精简。');
  return encoded;
}
function validDraftFields(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  for (const key of ['input','candidate','candidateOriginal','candidateConfigKey','candidateContextKey','manualContext','fixedConstraints']) if (data[key] !== undefined && (typeof data[key] !== 'string' || data[key].length > 500000)) return false;
  if (typeof data.input !== 'string' || typeof data.candidate !== 'string' || !(data.original === null || typeof data.original === 'string' && data.original.length <= 500000)) return false;
  for (const key of ['candidateStale','includeProject']) if (data[key] !== undefined && typeof data[key] !== 'boolean') return false;
  for (const key of ['assumptions','changes']) if (data[key] !== undefined && (!Array.isArray(data[key]) || data[key].length > 64 || data[key].some(x => typeof x !== 'string' || x.length > 4000))) return false;
  if (data.contextSources !== undefined && (!Array.isArray(data.contextSources) || data.contextSources.length > 64 || data.contextSources.some(x => typeof x !== 'string' && (!x || typeof x !== 'object' || Array.isArray(x))) || JSON.stringify(data.contextSources).length > 50000)) return false;
  return true;
}
export function hydrateState(serialized, expectedScope) {
  if (typeof serialized !== 'string' || serialized.length > MAX_STORED_CHARS) throw new Error('保存的草稿过大，未自动载入；原始记录未删除，可复制取回。');
  const data = JSON.parse(serialized);
  if (!data || ![1,2,3,4,5].includes(data.schemaVersion) || data.scopeKey !== expectedScope) throw new Error('草稿所属聊天不匹配。');
  if (!validDraftFields(data) || (data.contextPacket !== undefined && (!data.contextPacket || typeof data.contextPacket !== 'object' || Array.isArray(data.contextPacket) || JSON.stringify(data.contextPacket).length > 300000))) throw new Error('草稿数据不完整，原始记录未删除，可复制取回。');
  const state = createState({ scopeKey: expectedScope, conversationContext:typeof data.conversationContext === 'string' ? data.conversationContext : '', contextLabel:data.contextLabel, contextPacket:data.contextPacket || {} });
  state.openingPrompt = typeof data.openingPrompt === 'string' ? data.openingPrompt : '';
  for (const key of fields) if (data[key] !== undefined) state[key] = clone(data[key]);
  state.history = Array.isArray(data.history) ? boundedHistory(data.history.slice(-MAX_HISTORY).filter(validDraftFields)) : [];
  state.candidateOriginal = typeof data.candidateOriginal === 'string' ? data.candidateOriginal : data.original === data.input ? data.input : '';
  if (state.original !== null && state.original !== state.input) {
    checkpoint(state); state.original = null; resetCandidate(state);
  }
  if (state.candidate && state.candidateOriginal !== state.input) state.candidateStale = true;
  const inference = storedInference(data.lastInference);
  if (inference) state.lastInference = {...inference,restoredRecord:true};
  state.lastInferenceOriginal = typeof data.lastInferenceOriginal === 'string' && data.lastInferenceOriginal.length <= 20000 ? data.lastInferenceOriginal : null;
  return state;
}

// Show actual text changes. Bound quadratic work for long pasted source text.
export function diffText(before, after) {
  if (before === after) return [{ type: 'same', text: before }];
  if (before.length + after.length > 60000) return [{type:'remove',text:before},{type:'add',text:after}];
  const tokenize = text => text.match(/[\u3400-\u9fff]|[A-Za-z0-9_]+|\s+|[^\s]/gu) || [];
  const a = tokenize(before); const b = tokenize(after);
  if (a.length * b.length > 250000) return [{ type: 'remove', text: before }, { type: 'add', text: after }];
  const rows = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) rows[i][j] = a[i] === b[j] ? rows[i + 1][j + 1] + 1 : Math.max(rows[i + 1][j], rows[i][j + 1]);
  const out = []; let i = 0; let j = 0;
  const add = (type, text) => { if (out.at(-1)?.type === type) out.at(-1).text += text; else out.push({ type, text }); };
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { add('same', a[i++]); j++; }
    else if (i < a.length && (j === b.length || rows[i + 1][j] >= rows[i][j + 1])) add('remove', a[i++]);
    else add('add', b[j++]);
  }
  return out;
}
