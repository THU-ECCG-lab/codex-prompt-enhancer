export const PREFERENCES_KEY = 'research-prompt-preview:preferences:v1';
export const LANGUAGE_KEY = 'research-prompt-preview:language:v1';
export const normalizeLanguage = value => value === 'en' ? 'en' : 'zh-CN';
export const normalizeTheme = theme => ['system', 'light', 'dark'].includes(theme) ? theme : 'system';
export function resolveTheme(preference, hostTheme, systemDark) {
  const selected = normalizeTheme(preference);
  if (selected !== 'system') return selected;
  return ['light', 'dark'].includes(hostTheme) ? hostTheme : systemDark ? 'dark' : 'light';
}
export function readPreferences(raw) {
  let value;
  try { value = JSON.parse(raw || '{}'); } catch { value = {}; }
  return { theme: normalizeTheme(value?.theme), model: typeof value?.model === 'string' ? value.model : '',
    effort: typeof value?.effort === 'string' ? value.effort : '' };
}
export function modelOptionsFromStatus(status = {}) {
  const rows = Array.isArray(status.modelOptions) ? status.modelOptions : [];
  const seen = new Set();
  const models = rows.filter(row => row && typeof row.id === 'string' && row.id && !seen.has(row.id) && seen.add(row.id)).map(row => ({
    id: row.id, label: typeof row.label === 'string' && row.label ? row.label : row.id,
    reasoningEfforts: Array.isArray(row.reasoningEfforts) ? [...new Set(row.reasoningEfforts.filter(x => typeof x === 'string' && x))] : [],
    defaultEffort: typeof row.defaultEffort === 'string' ? row.defaultEffort : '',
    availability: row.availability === 'discovered' ? 'discovered' : 'configured'
  }));
  if (!models.length && typeof status.configuredModel === 'string' && status.configuredModel) {
    models.push({ id: status.configuredModel, label: status.configuredModel, reasoningEfforts: status.requestedEffort ? [status.requestedEffort] : [],
      defaultEffort: status.requestedEffort || '', availability: 'configured' });
  }
  return models;
}
export function selectModelConfig(preferences, models, defaults = {}) {
  const model = models.find(x => x.id === preferences?.model) || models.find(x => x.id === defaults.configuredModel) || models[0];
  if (!model) return { model: '', effort: '' };
  const requested = model.id === preferences?.model ? preferences.effort : defaults.requestedEffort;
  const effort = model.reasoningEfforts.includes(requested) ? requested : model.reasoningEfforts.includes(model.defaultEffort) ? model.defaultEffort : model.reasoningEfforts[0] || '';
  return { model: model.id, effort };
}
export const modelConfigKey = config => JSON.stringify([config?.model || '', config?.effort || '']);
