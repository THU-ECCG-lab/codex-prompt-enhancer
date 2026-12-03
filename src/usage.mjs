const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
export function normalizeUsage(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const inputTokens = count(raw.input_tokens ?? raw.inputTokens);
  const outputTokens = count(raw.output_tokens ?? raw.outputTokens);
  const totalTokens = count(raw.total_tokens ?? raw.totalTokens) ?? (inputTokens !== null && outputTokens !== null ? inputTokens + outputTokens : null);
  if (inputTokens === null && outputTokens === null && totalTokens === null) return null;
  return { inputTokens, outputTokens, totalTokens,
    cachedInputTokens: count(raw.cached_input_tokens ?? raw.input_tokens_details?.cached_tokens ?? raw.cachedInputTokens),
    reasoningOutputTokens: count(raw.reasoning_output_tokens ?? raw.output_tokens_details?.reasoning_tokens ?? raw.reasoningOutputTokens) };
}

export function createCodexTelemetry(requestedModel) {
  let usage = null;
  const model = { requested: requestedModel, runtime: null, confirmed: null };
  let stderr = '';
  return {
    event(event) {
      if (event.type === 'turn.completed') usage = normalizeUsage(event.usage);
      if (event.type === 'thread.started' && typeof event.model === 'string') model.runtime = event.model;
      if (event.type === 'response.completed' && typeof event.response?.model === 'string') model.confirmed = event.response.model;
      if (event.type === 'response.completed' && event.response?.usage) usage = normalizeUsage(event.response.usage);
    },
    stderr(chunk) {
      stderr = (stderr + chunk).slice(-6000);
      const match = stderr.match(/(?:^|\r?\n)model:\s*([^\r\n]+)/);
      if (match) model.runtime = match[1].trim();
    },
    snapshot() { return { model: { ...model }, usage: usage && { ...usage } }; }
  };
}
