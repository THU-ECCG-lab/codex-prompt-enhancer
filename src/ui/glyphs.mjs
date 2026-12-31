// Static imports keep the panel self-contained. Only these icons reach the runtime.
import {animate, toSvg} from 'kubai-icons';
import compare from 'kubai-icons/line/icons/split-view';
import diff from 'kubai-icons/line/icons/file-diff';
import adopt from 'kubai-icons/line/icons/file-check';
import context from 'kubai-icons/line/icons/layers';
import pin from 'kubai-icons/line/icons/pin';
import model from 'kubai-icons/line/icons/search';
import retry from 'kubai-icons/duotone/icons/circle-alert';
import usage from 'kubai-icons/line/icons/gauge';
import cancel from 'kubai-icons/line/icons/stop';
import selection from 'kubai-icons/line/icons/quote';
import history from 'kubai-icons/line/icons/history';
import command from 'kubai-icons/line/icons/command';
import generate from 'kubai-icons/duotone/icons/sparkles';
import undo from 'kubai-icons/line/icons/undo';
import settings from 'kubai-icons/line/icons/sliders';

const icons = {compare, diff, adopt, context, pin, model, retry, usage, cancel, selection, history, command, generate, undo, settings};

export const has = id => Object.hasOwn(icons, id);

export function make(host, id, size, color) {
  // Only locally bundled icon definitions are rendered. No user text or chat data.
  const icon = icons[id];
  host.innerHTML = toSvg(icon, {size, color, strokeWidth:1.8});
  return animate(host.firstElementChild, icon);
}
