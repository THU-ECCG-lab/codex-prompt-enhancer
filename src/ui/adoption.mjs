import { stageText } from './state.mjs';

// Recheck after the asynchronous read: edits, a new binding, or a newly arrived
// reply must never cause a previously captured draft to be inserted.
export async function adoptReviewedDraft({ getState, getEditVersion, refresh, deliver }) {
  const state = getState(), version = getEditVersion();
  const text = stageText(state);
  if (!await refresh({ forceRead: true })) throw new Error('背景暂未更新，尚未加入草稿；请更新背景后再采用。');
  if (getState() !== state || getEditVersion() !== version) throw new Error('核对期间内容有变化，尚未加入草稿；请核对后再采用。');
  if (stageText(state) !== text) throw new Error('候选稿已变化，尚未加入草稿。');
  return await deliver(text);
}
