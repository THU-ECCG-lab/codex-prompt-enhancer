import { VERSION } from '../version.mjs';
import {createMotionPanel} from './motion.mjs';
import {restoreTextPreview} from './state.mjs';
import { createBridge } from './bridge.js';
import {createUiTranslator,applyStaticTranslations} from './i18n.mjs';
import { createDraftPersistence, retainScope, countCharacters, createLifecycle } from './retention.mjs';
import { intentHints } from './intent-check.mjs';
import { editFixedConstraints, acknowledgeCandidate, ORIGINAL_LIMIT, CANDIDATE_LIMIT, FIXED_CONSTRAINT_LIMIT } from './state.mjs';
import { adoptReviewedDraft } from './adoption.mjs';
import { syncPresentation } from './sync-status.mjs';
import { commitEditorText, renderEditorText } from './editor-input.mjs';
import { createState, editInput, editCandidate, editContext, editManualContext, effectiveConversation, bindContext, acceptInitialPrompt, setModelConfig, beginRequest, cancelRequest, applyResult, recordInference, restoreOriginal, undo, clearDraft, serializeState, hydrateState, diffText } from './state.mjs';
import { usagePresentation, modelDisplayName, createAutoScheduler, safeDiagnosticRecord } from './usage.mjs';
import { PREFERENCES_KEY, LANGUAGE_KEY, normalizeLanguage, readPreferences, normalizeTheme, resolveTheme, modelOptionsFromStatus, selectModelConfig } from './preferences.mjs';

const $ = id => document.getElementById(id);
const elements = Object.fromEntries(['connectionDot','connectionText','modelText','projectName','scopeName','contextDetails','contextCount','conversationContext','includeProject','contextSources','autoEnhance','originalInput','candidateInput','originalStatus','originalCount','candidateStatus','candidateCount','enhance','cancel','restoreOriginal','undo','stageDraft','clearDraft','notice','storageWarning','storageStatus','reviewDetails','reviewSummary','textDiff','changes','assumptions','workspace','panelBody','panelActivity','collapsePanel','editorTabs','originalTab','candidateTab','originalPanel','candidatePanel','compareToggle'].map(id => [id, $(id)]));
for (const id of ['usageDetails','usageSummary','usageBreakdown','copyDiagnostic','regenerate','contextUpdated','projectContext','settingsDetails','settingsSummary','themeSelect','modelSelect','effortSelect','modelSelectionNote','modelCatalogNote','settingsStorageWarning']) elements[id] = $(id);
for (const id of ['openWorkspace','displayNote','syncStatus','refreshContext','autoSync','liveContext','reviewAlert']) elements[id] = $(id);
for (const id of ['fixedConstraints','fixedCount','fixedDetails','acknowledgeCandidate','intentSummary','intentHints','inputWarning','copyOriginal','copyCandidate','recoverStored','reconnect','draftTarget','contextBudget','diagnosticsDetails','diagnosticsText','reloadWarning']) elements[id] = $(id);
elements.languageSelect = $('languageSelect');
const lifecycle = createLifecycle();
const listen = (target, event, handler) => lifecycle.listen(target, event, handler);
const instanceKey = `panel-${crypto.randomUUID()}`;
let state = createState({ scopeKey: instanceKey });
let stableScope = false;
const scopes = new Map([[instanceKey, state]]);
let bridge;
let backendReady = false;
let requestBusy = false;
let stageBusy = false;
let activeCall = null;
let configuredModel = '';
let modelOptions = [];
let hostTheme;
let preferences = readPreferences();
try { preferences = readPreferences(localStorage.getItem(PREFERENCES_KEY)); } catch { /* Current-panel settings remain usable. */ }
let savedLanguage = 'zh-CN';
try { savedLanguage=normalizeLanguage(localStorage.getItem(LANGUAGE_KEY)); } catch { /* Use Chinese when storage is unavailable. */ }
const ui = createUiTranslator(savedLanguage);
const t = (text, options) => ui.text(text, options);
const setUiText = (element, text, options) => ui.write(element,text,options);
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
const themeNames = {system:'跟随系统',light:'浅色',dark:'深色'};
let composing = false;
let compositionTarget = null;
let persistTimer;
let sourceDefaults = [];
let activeEditor = 'original';
let comparing = false;
let collapsed = false;
let adoptedLabel = '', deliveryKind = '', motionKit = null;
let completedEnhancementRevision = -1, completedEnhancementScope = '';
let displayMode = 'inline';
let syncInfo = null;
let refreshing = null;
let preparing = false;
let interactionRevision = 0;
let refreshForced = false;
let renderedModelSettings = '';
let renderedReview = null, renderedUsage = '', renderedSources = '';
let renderedCounts = {input:null,candidate:null,fixed:null};
let connecting = false, reconnectAttempts = 0, reconnectTimer;
let reloadRequired = false;
const storageKey = scope => `research-prompt-preview:v1:${scope}`;
const automatic = createAutoScheduler({ run: () => { if (backendReady && state.contextHandle && state.input.trim()) void enhance(); } });
const persistence = createDraftPersistence({serialize:serializeState,write:(scope,text)=>localStorage.setItem(storageKey(scope),text)});

function persistPreferences() {
  try { localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences)); elements.settingsStorageWarning.hidden = true; }
  catch { elements.settingsStorageWarning.hidden = false; setUiText(elements.settingsStorageWarning, '当前客户端未能保存设置，本次选择仍有效。'); }
}
function applyTheme() {
  const theme = resolveTheme(preferences.theme, hostTheme, systemTheme.matches);
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  elements.themeSelect.value = preferences.theme;
  renderSettingsSummary();
}
function renderSettingsSummary() {
  let summary = t(themeNames[preferences.theme]);
  if (elements.autoEnhance.checked) summary += ' · ' + t('自动增强已开启');
  setUiText(elements.settingsSummary, summary);
}
function renderModelSettings() {
  const signature = JSON.stringify([ui.language,modelOptions,state.modelConfig]);
  if (signature === renderedModelSettings) return;
  renderedModelSettings = signature;
  elements.modelSelect.value = state.modelConfig.model;
  const selected = modelOptions.find(option => option.id === state.modelConfig.model);
  elements.effortSelect.replaceChildren();
  const labels = {none:'无',minimal:'最低',low:'低',medium:'中',high:'高',xhigh:'很高',max:'最高'};
  for (const effort of selected?.reasoningEfforts || []) {
    const option = document.createElement('option'); option.value = effort; option.textContent = `${t(labels[effort] || effort)} · ${effort}`; elements.effortSelect.append(option);
  }
  if (!elements.effortSelect.options.length) { const option = document.createElement('option'); option.value = ''; option.textContent = t('模型默认'); elements.effortSelect.append(option); }
  elements.effortSelect.value = state.modelConfig.effort;
  elements.effortSelect.disabled = !selected?.reasoningEfforts.length;
  elements.modelSelect.disabled = !modelOptions.length;
  const selection = state.modelConfig.model ? `${state.modelConfig.model}${state.modelConfig.effort ? ' / ' + state.modelConfig.effort : ''}` : t('未取得模型配置');
  setUiText(elements.modelSelectionNote, `下次增强：${selection}。仅影响本插件，不改变主聊天；切换后手动生成。`);
}
function applyModelSelection(config) {
  stopAutomatic();
  void cancelActive({quiet:true});
  preferences = {...preferences,...config};
  for (const item of scopes.values()) setModelConfig(item, config);
  adoptedLabel = '';
  persistPreferences(); render(); persist();
  notice('模型配置已更新。现有候选仍保留；点击“生成增强稿”使用新配置。');
}
applyStaticTranslations(document,ui.language);
if(elements.languageSelect)elements.languageSelect.value=ui.language;
setUiText(elements.connectionText,'连接中');
notice('正在检查连接。');
applyTheme();
renderModelOptionLabels();
listen(systemTheme, 'change', applyTheme);

function renderModelOptionLabels() {
  for (const option of elements.modelSelect.options) {
    const model=modelOptions.find(item=>item.id===option.value);
    option.textContent=model ? modelDisplayName(model.id,modelOptions)+(model.availability==='configured'?t('（仅配置）'):'') : t(backendReady?'未取得可选模型':'正在读取可选模型…');
  }
}
function changeInterfaceLanguage(value) {
  const next=normalizeLanguage(value);
  if (next===ui.language) return;
  applyStaticTranslations(document,next);
  ui.setLanguage(next);
  if(elements.languageSelect)elements.languageSelect.value=next;
  renderedModelSettings=''; renderedUsage=''; renderedSources=''; renderedReview=null;
  renderedCounts={input:null,candidate:null,fixed:null};
  applyTheme(); renderModelOptionLabels(); render();
  try { localStorage.setItem(LANGUAGE_KEY,next); }
  catch { setUiText(elements.settingsStorageWarning,'当前客户端未能保存设置，本次选择仍有效。'); elements.settingsStorageWarning.hidden=false; }
}
if(elements.languageSelect)listen(elements.languageSelect,'change',event=>changeInterfaceLanguage(event.target.value));

function renderView() {
  renderSettingsSummary();
  elements.workspace.dataset.draftState = requestBusy || preparing ? 'busy' : state.candidateStale ? 'stale' : adoptedLabel ? 'adopted' : state.candidate ? 'ready' : 'empty';
  elements.enhance.setAttribute('aria-busy', String(requestBusy || preparing));
  elements.workspace.classList.toggle('comparing', comparing);
  elements.workspace.classList.toggle('collapsed', collapsed);
  elements.panelBody.inert = collapsed;
  elements.panelBody.setAttribute('aria-hidden', String(collapsed));
  elements.panelBody.hidden = collapsed;
  elements.stageDraft.setAttribute('aria-busy', String(stageBusy));
  elements.enhance.dataset.progress = requestBusy || preparing ? 'pending'
    : completedEnhancementRevision === interactionRevision && completedEnhancementScope === state.scopeKey && !state.candidateStale && state.candidate ? 'complete' : 'idle';
  elements.stageDraft.dataset.progress = stageBusy ? 'pending' : adoptedLabel ? 'complete' : 'idle';
  elements.refreshContext.setAttribute('aria-busy', String(!!refreshing && refreshForced && !preparing && !stageBusy));
  setUiText(elements.collapsePanel, collapsed ? '展开面板' : '收起面板');
  elements.collapsePanel.setAttribute('aria-expanded', String(!collapsed));
  setUiText(elements.compareToggle, comparing ? '收起对照' : '展开对照');
  elements.compareToggle.setAttribute('aria-pressed', String(comparing));
  elements.editorTabs.hidden = comparing;
  elements.editorTabs.dataset.activeEditor = activeEditor;
  for (const name of ['original', 'candidate']) {
    const selected = name === activeEditor;
    elements[`${name}Tab`].setAttribute('aria-selected', String(selected));
    elements[`${name}Tab`].tabIndex = selected ? 0 : -1;
    elements[`${name}Panel`].hidden = !comparing && !selected;
    elements[`${name}Panel`].setAttribute('role', comparing ? 'region' : 'tabpanel');
    elements[`${name}Panel`].setAttribute('aria-labelledby', `${name}${comparing ? 'Heading' : 'Tab'}`);
  }
  setUiText(elements.panelActivity, requestBusy && activeCall?.targetState === state ? '正在增强，可稍后展开查看' : adoptedLabel || (state.candidateStale ? '输入或配置已更新，候选稿待核对' : state.candidate ? '候选稿已就绪 · 尚未发送' : '只预览，不自动发送'));
  motionKit?.draw();
}
function selectEditor(name, focus = false) {
  activeEditor = name;
  renderView();
  if (focus && !collapsed) elements[`${name}Input`].focus();
}
function setCollapsed(value) {
  collapsed = value;
  renderView();
  if (!collapsed && elements.reviewDetails.open) renderReview();
  if (collapsed) elements.collapsePanel.focus();
}
function notice(text, error = false) { setUiText(elements.notice,text,{diagnostic:true}); elements.notice.classList.toggle('error', error); }
// Explicit edit actions acknowledge once; typing and background sync never replay it.
function acknowledgeEdit() {
  if (motionPreference.matches || document.hidden || collapsed || !elements.notice.animate) return;
  for (const animation of elements.notice.getAnimations()) if (animation.id === 'edit-feedback') animation.cancel();
  const animation = elements.notice.animate([{opacity:.65},{opacity:1}],{duration:180,easing:'ease-out'});
  animation.id = 'edit-feedback';
  animation.onfinish = () => animation.cancel();
}
listen(motionPreference,'change',() => {
  if (motionPreference.matches) for (const animation of elements.notice.getAnimations()) if (animation.id === 'edit-feedback') animation.cancel();
});
function requireReload() {
  reloadRequired = true; backendReady = false; stopAutomatic();
  syncInfo = {...syncInfo,status:'error',code:'PROCESS_EXIT_UNCONFIRMED',requiresReload:true};
  lifecycle.clearTimeout(reconnectTimer); reconnectTimer = undefined;
  setUiText(elements.connectionText,'后台已暂停');
  elements.connectionDot.className = 'status-dot error';
  setUiText(elements.reloadWarning, bridge?.isHost === false
    ? '无法确认后台进程已退出。请先复制原文和增强稿，然后重启本地预览服务。'
    : '无法确认后台进程已退出。请先复制原文和增强稿，然后完全退出桌面应用。重新启动后，在原聊天中打开增强面板。');
  notice('后台进程退出未确认，已暂停增强。',true);
}
function storageWarning(text) { setUiText(elements.storageWarning, text); elements.storageWarning.hidden = !text; }
function persist() {
  clearTimeout(persistTimer);
  return persistState(state);
}
function persistState(target) {
  if (target.scopeKey === instanceKey) return true;
  if (target.storageBlocked) { storageWarning('已保存记录未能安全载入，未覆盖它。可复制取回原记录；当前输入请另行复制。'); return false; }
  try { persistence.save(target); storageWarning(''); return true; }
  catch { storageWarning('未能保存草稿，完整原文仍在面板；请先复制。为保护未保存内容，暂不移出相关聊天草稿。'); return false; }
}
function deferredPersist() { clearTimeout(persistTimer); persistTimer = setTimeout(persist, 300); }
function updateTextArea(element, value) { renderEditorText(element,value,compositionTarget === element); }
function syncOriginalEditor() {
  if (!commitEditorText(state,elements.originalInput,editInput)) return false;
  stopAutomatic(); adoptedLabel = ''; deferredPersist();
  notice(requestBusy ? '原文已更新；上一请求的结果不会覆盖它，结束或取消后可再次生成。' : '原文已更新，下一次生成使用当前内容；上一稿可通过撤销恢复。');
  return true;
}
function fillList(element, items, emptyText) {
  element.replaceChildren();
  for (const item of items.length ? items : [t(emptyText)]) { const li = document.createElement('li'); li.textContent = item; element.append(li); }
}
function renderSources() {
  const actual = state.contextSources.length && !state.candidateStale;
  const sources = actual ? state.contextSources : sourceDefaults.filter(source => state.includeProject || !['project', 'rule', 'rules', 'projectRules'].includes(source.kind || source.type));
  const signature = JSON.stringify([ui.language,actual,sources]);
  if (signature === renderedSources) return;
  renderedSources = signature;
  elements.contextSources.replaceChildren();
  for (const source of sources) {
    const p = document.createElement('p');
    p.textContent = `${ui.language === 'en' ? actual ? 'Used source: ' : 'Snapshot source: ' : actual ? '本次来源：' : '快照来源：'}${typeof source === 'string' ? source : [source.label || source.name || source.path || source.title, source.status].filter(Boolean).join(' · ')}`;
    elements.contextSources.append(p);
  }
}
function renderReview() {
  if (collapsed || !elements.reviewDetails.open) return;
  if (renderedReview?.input === state.input && renderedReview?.candidate === state.candidate && renderedReview?.changes === state.changes && renderedReview?.assumptions === state.assumptions) return;
  renderedReview = {input:state.input,candidate:state.candidate,changes:state.changes,assumptions:state.assumptions};
  elements.textDiff.replaceChildren();
  if (!state.candidate) setUiText(elements.textDiff, '增强稿生成后，会在这里显示实际文字差异。');
  else for (const part of diffText(state.input, state.candidate)) {
    const node = document.createElement(part.type === 'add' ? 'ins' : part.type === 'remove' ? 'del' : 'span');
    node.textContent = part.text; elements.textDiff.append(node);
  }
  fillList(elements.changes, state.changes, '暂无改写说明。');
  fillList(elements.assumptions, state.assumptions, state.candidate ? '模型未列出额外假设，请仍核对问题范围。' : '生成后检查补充假设。');
  setUiText(elements.reviewSummary, state.candidate ? `${state.changes.length} 项改动 · ${state.assumptions.length} 项假设` : '生成后查看');
}
function releaseReview() {
  if (!renderedReview) return;
  renderedReview = null; elements.textDiff.replaceChildren(); elements.changes.replaceChildren(); elements.assumptions.replaceChildren();
}
function renderUsage() {
  const lastConfig = state.lastInference;
  const differentSelection = lastConfig && (lastConfig.model?.requested !== state.modelConfig.model || (lastConfig.requestedEffort && lastConfig.requestedEffort !== state.modelConfig.effort));
  const inference = lastConfig ? {...lastConfig,previousQuestion:state.lastInferenceOriginal !== state.input,previousSettings:!!differentSelection} : null;
  const display = usagePresentation(inference, state.modelConfig.model || configuredModel,ui.language,modelOptions);
  setUiText(elements.usageSummary, display.summary);
  const signature = JSON.stringify(display.rows);
  if (signature !== renderedUsage) {
  renderedUsage = signature;
  elements.usageBreakdown.replaceChildren();
  for (const [label, value] of display.rows) {
    const dt = document.createElement('dt'); dt.textContent = label;
    const dd = document.createElement('dd'); dd.textContent = value;
    elements.usageBreakdown.append(dt, dd);
  }
  }
  elements.regenerate.hidden = !state.candidate;
  elements.copyDiagnostic.hidden = !safeDiagnosticRecord(state.lastInference);
  elements.regenerate.disabled = !backendReady || !state.contextHandle || requestBusy || preparing || stageBusy || !state.input.trim();
}
function render({ review = true } = {}) {
  if (lifecycle.disposed) return;
  if ((collapsed || !elements.reviewDetails.open) && renderedReview && (renderedReview.input !== state.input || renderedReview.candidate !== state.candidate)) releaseReview();
  updateTextArea(elements.originalInput, state.input);
  updateTextArea(elements.candidateInput, state.candidate);
  updateTextArea(elements.conversationContext, state.manualContext);
  updateTextArea(elements.fixedConstraints, state.fixedConstraints);
  elements.liveContext.textContent = state.conversationContext || t('尚无聊天背景。');
  elements.includeProject.checked = state.includeProject;
  elements.scopeName.textContent = state.contextLabel || t('当前面板');
  const packet = state.contextPacket || {};
  const projectText = [packet.projectSummary, packet.projectRules].filter(Boolean).join('\n\n');
  const live = state.contextPacket?.threadSource === 'codex' && !!state.contextPacket?.chatId;
  const synchronization = syncPresentation(reloadRequired ? {requiresReload:true} : syncInfo,
    {live,enabled:elements.autoSync.checked,refreshing:!!refreshing,language:ui.language});
  setUiText(elements.contextCount, synchronization.label);
  elements.projectName.textContent = projectText ? packet.projectId || t('已提供项目快照') : t('未提供项目背景');
  elements.projectContext.textContent = projectText;
  elements.projectContext.hidden = !projectText;
  elements.includeProject.disabled = !projectText;
  const captured = packet.capturedAt && new Date(packet.capturedAt);
  setUiText(elements.contextUpdated, captured && !Number.isNaN(captured.getTime()) ? `快照时间：${captured.toLocaleString(ui.language)}` : '快照时间未提供');
  if (renderedCounts.input !== state.input) { setUiText(elements.originalCount, `${countCharacters(state.input)} 字`); renderedCounts.input = state.input; }
  if (renderedCounts.candidate !== state.candidate) { setUiText(elements.candidateCount, `${countCharacters(state.candidate)} 字`); renderedCounts.candidate = state.candidate; }
  if (renderedCounts.fixed !== state.fixedConstraints) { setUiText(elements.fixedCount, `${state.fixedConstraints.length} / 1500`); renderedCounts.fixed = state.fixedConstraints; }
  const tooLong = state.input.length > ORIGINAL_LIMIT || state.candidate.length > CANDIDATE_LIMIT || state.fixedConstraints.length > FIXED_CONSTRAINT_LIMIT;
  elements.inputWarning.hidden = !tooLong;
  setUiText(elements.inputWarning, tooLong ? '内容超出请求范围：原文 20000、候选 30000、固定约束 1500 字符。完整文字仍保留，请复制后精简；不会自动截断。' : '');
  elements.acknowledgeCandidate.hidden = !state.candidateStale || !state.candidate;
  elements.acknowledgeCandidate.disabled = reloadRequired || composing || preparing || requestBusy || stageBusy;
  elements.autoEnhance.disabled = reloadRequired;
  elements.copyOriginal.disabled = !state.input;
  elements.copyCandidate.disabled = !state.candidate;
  if (renderedCounts.hintInput !== state.input || renderedCounts.hintCandidate !== state.candidate) {
    const hints = intentHints(state.input,state.candidate);
    elements.intentSummary.hidden = !hints.length;
    setUiText(elements.intentSummary, hints.length ? `${hints.length} 项意图变化提示 · 仅供核对` : '');
    fillList(elements.intentHints,hints.map(hint=>t(hint)),'未发现规则能识别的变化，仍需你核对。');
    renderedCounts.hintInput = state.input; renderedCounts.hintCandidate = state.candidate;
  }
  const usedContext = state.conversationContext.length + state.manualContext.length + state.fixedConstraints.length + (state.fixedConstraints ? '【本聊天固定约束 · 用户优先】\n\n\n【已绑定聊天背景】\n'.length : 0) + (state.manualContext ? '\n\n【用户补充】\n'.length : 0);
  setUiText(elements.contextBudget, usedContext > 12000 ? '本次 12000 字符聊天背景预算内：固定约束与补充优先保留，背景前部已截短，保留近期对话。' : '固定约束仅作用于本聊天，随近期背景自动更新而保留；共用 12000 字符聊天背景预算。');
  elements.reviewDetails.hidden = !state.candidate;
  elements.recoverStored.hidden = !state.storageBlocked;
  setUiText(elements.originalStatus, state.original === null ? '生成时保存当前这条原文' : '本次增强原文已保留，可恢复');
  setUiText(elements.candidateStatus, state.pending ? '正在整理你的问题…' : state.candidateStale ? '原话、背景或模型有变化，需重新核对' : state.candidate ? '候选稿 · 尚未发送' : '尚未生成');
  setUiText(elements.enhance, preparing ? '更新背景…' : requestBusy ? '正在增强…' : '生成增强稿');
  elements.enhance.disabled = !backendReady || !state.contextHandle || !state.input.trim() || requestBusy || preparing || stageBusy || composing || state.input.length > ORIGINAL_LIMIT || state.fixedConstraints.length > FIXED_CONSTRAINT_LIMIT;
  elements.cancel.hidden = !preparing && (!requestBusy || activeCall?.targetState !== state);
  elements.cancel.disabled = !!activeCall?.cancelled;
  elements.restoreOriginal.disabled = state.original === null || state.original !== state.input;
  elements.undo.disabled = !state.history.length;
  elements.stageDraft.disabled = !bridge || reloadRequired || stageBusy || preparing || composing || !!adoptedLabel || !state.candidate.trim() || state.candidateStale || !!state.pending || state.candidate.length > CANDIDATE_LIMIT;
  setUiText(elements.stageDraft, stageBusy ? '正在核对背景…' : adoptedLabel ? (bridge?.isHost ? '已加入草稿' : '已复制') : bridge?.isHost === false ? '复制候选稿' : '采用为草稿');
  elements.clearDraft.disabled = !state.input && !state.candidate;
  setUiText(elements.storageStatus, stableScope ? '草稿按绑定的聊天保存' : '草稿按本面板保存，可恢复');
  elements.autoSync.disabled = !live || reloadRequired;
  // A focus-triggered background refresh must not disable the button between pointerdown and click.
  // Manual refresh already waits for an automatic read and follows it with one forced read.
  elements.refreshContext.disabled = !bridge || (!!refreshing && refreshForced) || requestBusy || stageBusy || reloadRequired;
  setUiText(elements.syncStatus, synchronization.summary);
  setUiText(elements.reviewSummary, state.candidate ? `${state.changes.length} 项改动 · ${state.assumptions.length} 项假设` : '生成后查看');
  elements.reviewAlert.hidden = !state.candidate || state.candidateStale || !state.assumptions.length;
  setUiText(elements.reviewAlert, `${state.assumptions.length} 项待澄清 · 发送前点此核对`);
  elements.reconnect.disabled = connecting || requestBusy || preparing || stageBusy;
  elements.reconnect.hidden = backendReady || reloadRequired;
  elements.reloadWarning.hidden = !reloadRequired;
  setUiText(elements.draftTarget, bridge?.isHost === false ? '采用后复制，由你粘贴并手动发送。' : '仅加入当前活动聊天草稿。请核对聊天，再手动发送。');
  if (review) renderReview();
  renderSources();
  renderUsage();
  renderModelSettings();
  renderView();
}
function stopAutomatic() { automatic.cancel(); interactionRevision += 1; }
async function refreshContext({ quiet = true, forceRead = false } = {}) {
  if (!bridge || !state.contextHandle || reloadRequired) return false;
  if (refreshing) {
    const wasForced = refreshForced;
    const result = await refreshing;
    if (!forceRead || wasForced) return result;
    return refreshContext({quiet,forceRead});
  }
  const target = state;
  const requestedHandle = target.contextHandle;
  const task = (async () => {
    try {
      const data = await bridge.refreshContext({contextHandle:target.contextHandle,scopeKey:target.scopeKey,contextPacket:target.contextPacket,forceRead});
      if (state !== target || data.scopeKey !== target.scopeKey || target.contextHandle !== requestedHandle) return false;
      const oldRevision = target.contextRevision;
      bindContext(target, data);
      syncInfo = data.sync;
      sourceDefaults = data.contextPacket?.sources || [];
      if (data.sync?.requiresReload || data.sync?.code === 'PROCESS_EXIT_UNCONFIRMED') {
        requireReload();
        persist();
        return false;
      }
      if (target.contextRevision !== oldRevision) {
        motionKit.changedContext();
        automatic.cancel();
        if (activeCall) void cancelActive({quiet:true});
        adoptedLabel = '';
        notice(target.candidate ? '已更新本聊天背景；原文和手工补充已保留，旧候选需重新核对。' : '已更新本聊天背景；原文和手工补充已保留。');
      } else if (!quiet) notice(data.sync?.message || '背景已检查；没有新增模型调用。');
      persist();
      return data.sync?.status !== 'error';
    } catch (error) {
      if (state === target) { syncInfo = {...syncInfo,status:'error',message:'暂未同步，保留原背景。可点击“更新背景”重试。'}; if (error?.code === 'PROCESS_EXIT_UNCONFIRMED') requireReload(); else if (!quiet) notice(error.message, true); }
      return false;
    }
  })();
  refreshing = task; refreshForced = forceRead; render({review:false});
  try { return await task; } finally { if (refreshing === task) refreshing = null; render(); }
}
function scheduleAutomatic() {
  if (!elements.autoEnhance.checked || !backendReady || !state.contextHandle || !state.input.trim()) { stopAutomatic(); return; }
  automatic.edit();
}
async function enhance({ forceRegenerate = false } = {}) {
  if (!composing) syncOriginalEditor();
  if (!bridge || !backendReady || !state.contextHandle || requestBusy || preparing || stageBusy || composing || !state.input.trim()) return;
  if (state.input.length > ORIGINAL_LIMIT || state.fixedConstraints.length > FIXED_CONSTRAINT_LIMIT) { notice('内容超出请求范围，请复制完整文字并精简后生成；没有调用模型。',true); return; }
  try { effectiveConversation(state); } catch(error) { notice(error.message,true); return; }
  stopAutomatic();
  const targetState = state;
  const requestedOriginal = state.input;
  completedEnhancementRevision = -1;
  const beforePrepare = interactionRevision;
  preparing = true; automatic.busy(true); render();
  const fresh = await refreshContext({forceRead:true});
  if (state === targetState && !composing) syncOriginalEditor();
  preparing = false; render();
  if (!fresh || state !== targetState || targetState.input !== requestedOriginal || interactionRevision !== beforePrepare || composing) {
    automatic.busy(false);
    if (!fresh && state === targetState && !reloadRequired) notice('背景更新未完成，未调用模型。请点击“更新背景”后重试。',true);
    return;
  }
  const token = beginRequest(targetState, crypto.randomUUID());
  const call = { targetState, token, contextHandle: targetState.contextHandle, modelConfig: {...targetState.modelConfig}, cancelled: false, accepted:false };
  activeCall = call;
  adoptedLabel = '';
  requestBusy = true; automatic.started(); persist(); render();
  notice('正在生成预览。你可以继续修改；旧结果不会覆盖新的输入。');
  try {
    const result = await bridge.enhance({ original: token.original, contextHandle: call.contextHandle, conversationContext: effectiveConversation(targetState), contextLabel: targetState.contextLabel, includeProject: targetState.includeProject, requestId: token.id, forceRegenerate, ...(call.modelConfig.model ? {model:call.modelConfig.model} : {}), effort:call.modelConfig.effort });
    if (state === targetState && !composing) syncOriginalEditor();
    recordInference(targetState, {...result.inference,status:call.cancelled?'cancelled':'completed'}, token.original);
    if (state !== targetState || !applyResult(targetState, token, result)) {
      if (state === targetState) notice('输入或上下文已变化，本次旧结果已忽略。');
      return;
    }
    completedEnhancementRevision = interactionRevision;
    completedEnhancementScope = state.scopeKey;
    call.accepted = true;
    notice(result.inference?.cacheStatus === 'hit' ? '已复用相同问题与背景的候选稿，新增模型调用 0 次。' : '候选稿可编辑。');
    const moveFocus = document.activeElement === elements.originalInput || document.activeElement === elements.enhance;
    selectEditor('candidate', moveFocus);
    persist();
  } catch (error) {
    if (error?.code === 'PROCESS_EXIT_UNCONFIRMED') requireReload();
    recordInference(targetState, {model:{requested:call.modelConfig.model || configuredModel},requestedEffort:call.modelConfig.effort,usage:null,...error?.inference,status:call.cancelled || error?.inference?.cancelled ? 'cancelled' : 'failed'}, token.original);
    if (state === targetState && targetState.pending?.id === token.id) {
      cancelRequest(targetState);
      if (!reloadRequired) notice(error?.message || '增强未完成，请稍后重试。', true);
    }
  } finally {
    if (activeCall === call) { activeCall = null; requestBusy = false; automatic.busy(false); }
    persistState(targetState); render();
    if (call.accepted && state===targetState && !call.cancelled && !state.candidateStale && !lifecycle.disposed) motionKit.pulse('generate');
  }
}
async function cancelActive({ quiet = false } = {}) {
  const call = activeCall;
  if (!call || call.cancelled) return;
  const cancelRevision=interactionRevision;
  const stillCurrent=()=>!lifecycle.disposed&&!reloadRequired&&state===call.targetState&&interactionRevision===cancelRevision&&(!activeCall||activeCall===call);
  call.cancelled = true; cancelRequest(call.targetState); render();
  if(!quiet && stillCurrent() && motionKit.has('cancel'))notice('正在停止本次请求…');
  try {
    const result = await bridge.cancel({ contextHandle: call.contextHandle, requestId: call.token.id });
    if (result?.inference && stillCurrent()) recordInference(call.targetState, {...result.inference,status:'cancelled'}, call.token.original);
    if (!quiet && stillCurrent()) {
      // The server confirms cancellation of this subscriber only. Shared jobs can remain active.
      if(result?.cancelled===true)notice('已停止本次等待，原文已保留。');
      else notice('本次结果已作废，停止请求未确认。',true);
    }
  } catch (error) {
    if(error?.code==='PROCESS_EXIT_UNCONFIRMED')requireReload();
    else if (!quiet && stillCurrent()) notice(`候选结果已作废，但停止后台请求未确认：${error.message}`, true);
  }
  render();
}
function receiveContext(data = {}) {
  stopAutomatic();
  if (!data.contextHandle) return;
  const nextScope = typeof data.scopeKey === 'string' && data.scopeKey ? data.scopeKey : instanceKey;
  const isStable = data.scopeStable === true && nextScope !== instanceKey;
  if (state.scopeKey !== nextScope) {
    let next = scopes.get(nextScope);
    let storageBlocked = false;
    if (!next) {
      try { const stored = localStorage.getItem(storageKey(nextScope)); if (stored) next = hydrateState(stored, nextScope); }
      catch { storageBlocked = true; storageWarning('已保存草稿未能安全载入，原始记录未覆盖；可复制取回。'); }
    }
    if (!next) next = createState({ scopeKey: nextScope, initialPrompt: typeof data.initialPrompt === 'string' ? data.initialPrompt : '', conversationContext: typeof data.conversationContext === 'string' ? data.conversationContext : '', contextLabel: typeof data.contextLabel === 'string' ? data.contextLabel : '当前聊天' });
    if (storageBlocked) next.storageBlocked = true;
    if (!retainScope(scopes,nextScope,next,{save:persistState,protect:state.scopeKey})) { notice('当前最多保留三个聊天草稿；旧草稿保存失败，暂未切换，以免丢失原文。请先复制未保存的文字。',true); return; }
    void cancelActive({ quiet: true });
    cancelRequest(state); persist();
    clearCopyFeedback();
    state = next; stableScope = isStable; releaseReview();
    setModelConfig(state, {model:preferences.model,effort:preferences.effort});
    sourceDefaults = [];
    elements.autoEnhance.checked = false;
    automatic.enable(false);
    activeEditor = next.candidate ? 'candidate' : 'original';
    comparing = false; collapsed = false; adoptedLabel = '';
    elements.contextDetails.open = false;
    elements.reviewDetails.open = false;
    elements.fixedDetails.open = false;
  }
  stableScope = isStable;
  if (activeCall && activeCall.contextHandle !== data.contextHandle) void cancelActive({ quiet: true });
  const priorContextRevision=state.contextRevision;
  bindContext(state, { contextHandle: data.contextHandle, contextPacket: data.contextPacket || {} });
  if(state.contextRevision!==priorContextRevision)motionKit.changedContext();
  syncInfo = data.sync || null;
  if (acceptInitialPrompt(state, data.initialPrompt)) { activeEditor = 'original'; adoptedLabel = ''; }
  sourceDefaults = Array.isArray(data.contextPacket?.sources) ? data.contextPacket.sources : Array.isArray(data.contextSources) ? data.contextSources : [];
  render(); persist();
}

let copySerial=0, copyTimer, copiedButton;
const morpho=$('morpho');
function clearCopyFeedback() {
  copySerial++;
  clearTimeout(copyTimer);
  copiedButton?.classList.remove('is-copied');
  morpho.classList.remove('flutter');
  copiedButton=null;
}
async function copyText(button,text,label) {
  clearCopyFeedback();
  const serial=copySerial, revision=interactionRevision;
  // An old clipboard promise must not overwrite a later edit or another chat.
  const current=()=>serial===copySerial && !lifecycle.disposed && revision===interactionRevision;
  try { await navigator.clipboard.writeText(text); }
  catch {
    if(current())notice('无法访问剪贴板；请在对应文字框中全选复制。完整原文仍保留。',true);
    return;
  }
  if(!current())return;
  notice(label+'已复制，未发送。');
  copiedButton=button;
  button.classList.add('is-copied');
  morpho.classList.add('flutter');
  copyTimer=setTimeout(clearCopyFeedback,1750);
}

listen(elements.copyDiagnostic,'click',()=>{
  const record=safeDiagnosticRecord(state.lastInference);
  if(record)void copyText(elements.copyDiagnostic,JSON.stringify({pluginVersion:VERSION,...record},null,2),'脱敏诊断');
});
listen(elements.copyOriginal,'click',()=>void copyText(elements.copyOriginal,state.input,'完整原文'));
listen(elements.copyCandidate,'click',()=>void copyText(elements.copyCandidate,state.candidate,'完整候选'));
listen(elements.recoverStored,'click',()=>{
  try { const raw=localStorage.getItem(storageKey(state.scopeKey)); if (raw) void copyText(elements.recoverStored,raw,'原始保存记录'); }
  catch { notice('暂时无法读取本地记录；原记录未删除。',true); }
});
listen(elements.fixedConstraints,'input',event=>{
  interactionRevision += 1; adoptedLabel=''; editFixedConstraints(state,event.target.value);
  render({review:false}); deferredPersist(); scheduleAutomatic();
});
listen(elements.acknowledgeCandidate,'click',async()=>{
  if (reloadRequired || composing || requestBusy || preparing || stageBusy) return;
  const target=state, revision=state.contextRevision;
  stopAutomatic(); const reviewVersion=interactionRevision;
  preparing=true; render();
  try {
    const fresh = await refreshContext({forceRead:true});
    if (reloadRequired) return;
    if (!fresh || target!==state || target.contextRevision!==revision || interactionRevision!==reviewVersion) { notice('核对期间背景或文字有变化，请查看最新背景后再次确认。',true); return; }
    acknowledgeCandidate(state); adoptedLabel=''; persist(); notice('已将此稿标记为核对过当前原文、背景和模型；仍需你手动采用和发送。');
  } finally { preparing=false; render(); }
});
listen(elements.intentSummary,'click',()=>{ elements.reviewDetails.open=true; renderReview(); });
listen(elements.diagnosticsDetails,'toggle',()=>{
  if (!elements.diagnosticsDetails.open) return;
  setUiText(elements.diagnosticsText, '本面板内存中保留 '+scopes.size+' / 3 个聊天状态；本聊天撤销 '+state.history.length+' / 80 步，历史上限 500000 序列化字符；调用去重记录 '+Object.keys(state.usageLedger).length+' / 64 条。这里不是进程 RAM 实测；同步仍每 10 秒检查，背景不变不重存整份草稿。');
});
function originalEdited() { syncOriginalEditor(); render({ review: elements.reviewDetails.open }); deferredPersist(); scheduleAutomatic(); }
listen(elements.originalInput, 'input', originalEdited);
listen(elements.originalInput, 'change', originalEdited);
listen(elements.candidateInput, 'input', event => { adoptedLabel = ''; stopAutomatic(); editCandidate(state, event.target.value); render({ review: elements.reviewDetails.open }); deferredPersist(); });
listen(elements.conversationContext, 'input', event => { interactionRevision += 1; adoptedLabel = ''; editManualContext(state, event.target.value); render({ review: false }); deferredPersist(); scheduleAutomatic(); });
listen(elements.includeProject, 'change', event => { interactionRevision += 1; adoptedLabel = ''; editContext(state, { includeProject: event.target.checked }); render(); persist(); scheduleAutomatic(); });
listen(elements.themeSelect, 'change', event => { preferences.theme = normalizeTheme(event.target.value); applyTheme(); persistPreferences(); });
listen(elements.modelSelect, 'change', event => applyModelSelection(selectModelConfig({model:event.target.value}, modelOptions)));
listen(elements.effortSelect, 'change', event => applyModelSelection(selectModelConfig({model:state.modelConfig.model,effort:event.target.value}, modelOptions)));
for (const input of [elements.originalInput, elements.conversationContext, elements.fixedConstraints, elements.candidateInput]) {
  listen(input, 'compositionstart', () => { compositionTarget = input; composing = true; automatic.composition(true); render({ review: false }); });
  listen(input, 'compositionend', () => {
    // Some IMEs dispatch their final input event after compositionend.
    // Capture the DOM value before render can write the previous state over it.
    if (input === elements.originalInput) syncOriginalEditor();
    else if (input === elements.conversationContext && input.value !== state.manualContext) { stopAutomatic(); editManualContext(state,input.value); }
    else if (input === elements.fixedConstraints && input.value !== state.fixedConstraints) { stopAutomatic(); editFixedConstraints(state,input.value); }
    else if (input === elements.candidateInput && input.value !== state.candidate) { stopAutomatic(); editCandidate(state,input.value); }
    composing = false; compositionTarget = null; automatic.composition(false);
    deferredPersist(); render({ review: elements.reviewDetails.open });
    if (input !== elements.candidateInput) scheduleAutomatic(); else stopAutomatic();
  });
}
listen(elements.autoEnhance, 'change', () => { automatic.enable(elements.autoEnhance.checked); if (elements.autoEnhance.checked) { notice('自动预览已开启：停顿 3 秒后生成，调用间隔至少 8 秒，仍需手动采用。'); scheduleAutomatic(); } else { stopAutomatic(); notice('自动预览已关闭，可以手动生成增强稿。'); } renderView(); });
listen(elements.enhance, 'click', () => void enhance());
listen(elements.regenerate, 'click', () => void enhance({ forceRegenerate: true }));
listen(elements.cancel, 'click', () => {
  stopAutomatic();
  if(preparing&&!activeCall&&motionKit.has('cancel')){
    notice('已取消准备，未发起新的增强请求。');
    motionKit.pulse('cancel');
  }
  void cancelActive();
});
listen(elements.restoreOriginal, 'click', () => { if (composing) return; syncOriginalEditor(); adoptedLabel = ''; stopAutomatic(); void cancelActive({ quiet: true }); const restored = restoreOriginal(state); activeEditor = 'original'; render(); persist(); notice(restored ? '已恢复本次增强前的原文，恢复操作未调用模型。' : '当前原文尚未生成增强稿，没有可恢复的本次原文。'); elements.originalInput.focus(); acknowledgeEdit(); });
listen(elements.undo, 'click', () => {
  if(composing||!state.history.length)return;
  const previous=state.history.at(-1);
  const fields=[['input',elements.originalInput],['candidate',elements.candidateInput],['fixedConstraints',elements.fixedCount],['manualContext',elements.contextCount]];
  const affected=fields.filter(([key])=>previous[key]!==state[key]).map(([,node])=>node);
  adoptedLabel='';stopAutomatic();void cancelActive({quiet:true});
  if(!undo(state))return;
  if(!state.candidate)activeEditor='original';
  render();persist();notice('已撤销上一步，用量记录保持不变。');acknowledgeEdit();motionKit.onUndo(affected);
});
listen(elements.clearDraft, 'click', () => { if (composing) return; adoptedLabel = ''; stopAutomatic(); void cancelActive({ quiet: true }); clearDraft(state); activeEditor = 'original'; render(); persist(); notice('可以开始新问题；之前的草稿可通过撤销恢复。'); elements.originalInput.focus(); acknowledgeEdit(); });
listen(elements.originalTab, 'click', () => selectEditor('original'));
listen(elements.candidateTab, 'click', () => selectEditor('candidate'));
listen(elements.editorTabs, 'keydown', event => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const name = event.key === 'Home' ? 'original' : event.key === 'End' ? 'candidate' : activeEditor === 'original' ? 'candidate' : 'original';
  selectEditor(name); elements[`${name}Tab`].focus();
});
listen(elements.compareToggle, 'click', () => {
  const other=activeEditor==='original'?elements.candidatePanel:elements.originalPanel;
  motionKit.compare(comparing,other,visible=>{comparing=visible;renderView()});
});
listen(elements.collapsePanel, 'click', () => setCollapsed(!collapsed));
listen(elements.reviewDetails, 'toggle', () => { if (elements.reviewDetails.open) renderReview(); });
listen(elements.reviewAlert, 'click', () => { elements.reviewDetails.open = true; elements.reviewDetails.querySelector('summary').focus(); renderReview(); });
listen(elements.stageDraft, 'click', async () => {
  if (!composing) syncOriginalEditor();
  if (reloadRequired || composing || stageBusy || preparing || requestBusy || adoptedLabel) return;
  stopAutomatic();
  const target = state;
  let confirmed=false;
  try {
    stageBusy = true; automatic.busy(true); render();
    const version = interactionRevision;
    const result = await adoptReviewedDraft({getState:()=>state,getEditVersion:()=>interactionRevision,refresh:refreshContext,deliver:text=>bridge.stageDraft(text)});
    if (state === target && interactionRevision === version && !reloadRequired && !lifecycle.disposed && !state.candidateStale) {
      if(!['draft','clipboard'].includes(result?.kind))throw new Error('草稿写入未确认。');
      deliveryKind=result.kind;confirmed=true;
      adoptedLabel = result?.kind === 'clipboard' ? '候选稿已复制 · 尚未发送' : '草稿已准备 · 待你发送';
      notice(result?.kind === 'clipboard' ? '已复制候选稿。粘贴到工作对话后，由你决定何时发送。' : '已加入宿主当前活动聊天的草稿，尚未发送。请核对目标聊天和文字，再手动发送。');
      if (displayMode === 'inline') setCollapsed(true);
    }
  } catch (error) { if (state === target && !reloadRequired) notice(error?.message || '未能采用草稿，请重试。', true); }
  finally { stageBusy = false; automatic.busy(false); render();if(confirmed)motionKit.pulse('adopt'); }
});
function dispose() {
  if (lifecycle.disposed) return;
  clearCopyFeedback();motionKit.dispose();
  persist(); automatic.cancel(); clearTimeout(persistTimer); lifecycle.dispose(); ui.dispose();
  for (const animation of elements.notice.getAnimations()) if (animation.id === 'edit-feedback') animation.cancel();
  if (activeCall) { cancelRequest(activeCall.targetState); void bridge?.cancel({contextHandle:activeCall.contextHandle,requestId:activeCall.token.id}).catch(()=>{}); }
  Promise.resolve(bridge?.dispose?.()).catch(()=>{});
}
listen(window, 'pagehide', event => { persist(); if (!event.persisted) dispose(); });
async function connect({manual=false} = {}) {
  if (connecting || lifecycle.disposed || reloadRequired) return;
  lifecycle.clearTimeout(reconnectTimer); reconnectTimer = undefined;
  if (manual) reconnectAttempts = 0;
  connecting = true; render();
  try {
  if (!bridge) bridge = await createBridge({ onContext: receiveContext, onTheme: theme => {hostTheme=theme;applyTheme();}, onDisplay: data => {
    displayMode = data.mode; document.documentElement.dataset.displayMode = displayMode;
    elements.openWorkspace.hidden = !data.canExpand || data.mode === 'fullscreen';
    setUiText(elements.displayNote, data.mode === 'fullscreen' ? '持续面板 · 采用后保持打开' : '可用“持续打开”切换到应用面板');
  } });
  const status = await bridge.status();
  if (reloadRequired || lifecycle.disposed) return;
  backendReady = !!status.ready;
  if (!backendReady) throw new Error(status.message || '增强服务暂未就绪。');
  reconnectAttempts = 0;
  setUiText(elements.connectionText, backendReady ? '已连接' : '待配置');
  elements.connectionDot.className = `status-dot ${backendReady ? 'ready' : 'error'}`;
  configuredModel = status.model?.requested || status.requestedModel || status.configuredModel || '';
  modelOptions = modelOptionsFromStatus({...status,configuredModel});
  const selected = selectModelConfig(preferences, modelOptions, {...status,configuredModel});
  const unavailablePreference = preferences.model && (preferences.model !== selected.model || (preferences.effort && preferences.effort !== selected.effort));
  for (const item of scopes.values()) setModelConfig(item, selected);
  preferences = {...preferences,...selected};
  elements.modelSelect.replaceChildren();
  for (const model of modelOptions) { const option = document.createElement('option'); option.value = model.id; option.textContent = `${modelDisplayName(model.id,modelOptions)}${model.availability === 'configured' ? t('（仅配置）') : ''}`; elements.modelSelect.append(option); }
  if (!modelOptions.length) { const option = document.createElement('option'); option.value=''; option.textContent=t('未取得可选模型'); elements.modelSelect.append(option); }
  setUiText(elements.modelCatalogNote, `${unavailablePreference ? '之前保存的模型配置不在当前可选范围内，已显示默认配置；请确认后再生成。' : ''}${status.modelCatalogNote || '模型可选列表不代表本次调用已获服务确认。'}`, {diagnostic:true});
  setUiText(elements.modelText, `${status.backend === 'openai' ? 'API' : '本机 Codex CLI'} · 仅记录增强调用，不包括主聊天和后续正式任务。`);
  if (!bridge.isHost) setUiText(elements.stageDraft, '复制候选稿');
  notice(backendReady ? unavailablePreference ? '之前保存的模型配置当前不可选。请展开“外观与模型”确认新配置，再生成候选。' : '' : status.message || '请配置增强服务。原文编辑与复原仍可使用。', !backendReady);
  } catch (error) {
    if (reloadRequired || lifecycle.disposed) return;
    if (error?.code === 'PROCESS_EXIT_UNCONFIRMED') {
      requireReload();
      return;
    }
    backendReady = false;
    setUiText(elements.connectionText, '未连接'); elements.connectionDot.className = 'status-dot error';
    notice((error?.message || '连接失败。') + ' 原文仍保留，可点“重新连接”。', true);
    if (reconnectAttempts < 2) {
      const delay = [5000,15000][reconnectAttempts++];
      reconnectTimer = lifecycle.timeout(() => { reconnectTimer = undefined; if (!backendReady) void connect(); },delay);
    }
  } finally { connecting = false; render(); }
}
listen(elements.reconnect, 'click', () => { void connect({manual:true}); });
listen(elements.refreshContext, 'click', () => { stopAutomatic(); void refreshContext({quiet:false,forceRead:true}); });
listen(elements.openWorkspace, 'click', async () => {
  try { await bridge.openWorkspace(); setCollapsed(false); notice('已请求在应用内持续打开；面板位置由桌面应用安排。'); }
  catch (error) { notice(error.message,true); }
});
listen(elements.autoSync, 'change', () => { render({review:false}); if (elements.autoSync.checked) void refreshContext(); });
const checkBackground = () => {
   if (!document.hidden && !reloadRequired && !requestBusy && !preparing && !stageBusy && elements.autoSync.checked && state.contextPacket?.threadSource === 'codex') void refreshContext();
};
listen(document, 'visibilitychange',checkBackground);
listen(window, 'focus',checkBackground);
lifecycle.interval(checkBackground,10000);
motionKit=createMotionPanel({
  e:elements,life:lifecycle,ui,notice,
  get:()=>({state,collapsed,blocked:composing||requestBusy||stageBusy||preparing||reloadRequired||lifecycle.disposed,
    failed:!backendReady&&!connecting,locked:reloadRequired,stopping:activeCall?.targetState===state&&!!activeCall?.cancelled,
    adopted:adoptedLabel?deliveryKind:'',complete:elements.enhance.dataset.progress==='complete'}),
  addTerm(text){
    stopAutomatic();adoptedLabel='';state.editGroup=null;
    editFixedConstraints(state,text);state.editGroup=null;
    render();const stored=persist();
    if(stored)notice('原词已加入固定约束，未调用增强。');
    motionKit.pulse('pin');
  },
  restore(h){
    if(!restoreTextPreview(state,h)){
      notice('无法确保可撤销，已保留当前稿。',true);return;
    }
    stopAutomatic();adoptedLabel='';activeEditor=state.candidate?'candidate':'original';
    render();persist();
    notice('已恢复历史文字，请核对后再采用。可撤销。');
    acknowledgeEdit();
  }
});
await connect();
if (bridge && !lifecycle.disposed) void refreshContext();
