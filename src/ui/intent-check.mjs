// Local hints only. They do not judge equivalence, block adoption, or call a model.
export function intentHints(original, candidate) {
  if (!candidate || original === candidate) return [];
  if (original.length > 20000 || candidate.length > 30000) return ['文字超过请求范围，暂不扫描意图变化；请保留完整原文并精简后核对。'];
  const hints = [];
  const quantities = text => (text.match(/[-+]?\d+(?:[.,]\d+)?\s*(?:%|℃|°C|K|MPa|kPa|Pa|mmol|mol|mg|kg|g|mL|ml|L|μm|um|nm|mm|cm|m|h|min|s|万元|元|小时|分钟|秒|天|次)?/g) || []).map(x => x.replace(/\s/g,'')).sort().join('|');
  if (quantities(original) !== quantities(candidate)) hints.push('数字或单位有变化，请核对数值、范围与量纲。');
  const negatives = text => (text.match(/不要|不得|不允许|禁止|不执行|不修改|不接入|不发送|无需|不能|尚未|未完成|\b(?:not|never|without)\b/gi) || []).sort().join('|');
  if (negatives(original) !== negatives(candidate)) hints.push('否定或限制措辞有变化，请核对哪些动作仍被禁止。');
  const discussion = /只(?:做)?(?:审查|讨论|分析)|仅(?:做)?(?:审查|讨论|分析)|先(?:讨论|分析)|不(?:执行|修改|实施)/;
  const action = /(?:直接|立即|开始|请)(?:修改|执行|实施|安装|部署)|进行(?:修改|实施)/;
  if (discussion.test(original) && action.test(candidate) && !discussion.test(candidate)) hints.push('可能从讨论或审查变成实施，请核对任务权限。');
  const future = /计划|拟(?:开展|进行)|准备|待验证|尚未|将(?:开展|进行)/;
  const completed = /已经|已(?:完成|实现|验证|取得)|证实了/;
  if (future.test(original) && completed.test(candidate) && !future.test(candidate)) hints.push('可能把计划或待验证内容写成已完成，请核对证据状态。');
  return hints;
}
