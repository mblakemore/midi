/** Computer keyboard as pads plus shortcuts. Uses physical key positions, so the block keeps its shape on any layout. */
import { getState } from '../store';
import type { CommandId } from '../types';
import { runCommand } from './commands';
import { useLive } from './live';
import { padDown, padUp, releaseHeld } from './perform';

export const PAD_KEYS = ['Z', 'X', 'C', 'V', 'A', 'S', 'D', 'F', 'Q', 'W', 'E', 'R', '1', '2', '3', '4'];
const PAD_BY_CODE = new Map(PAD_KEYS.map((k, i) => [/\d/.test(k) ? 'Digit' + k : 'Key' + k, i]));
const SHORTCUTS: Record<string, CommandId> = {
  ' ': 'play', k: 'record', t: 'tap', m: 'metronome', g: 'catch', '.': 'nextPattern', ',': 'prevPattern', b: 'nextBank',
  ']': 'octaveUp', '[': 'octaveDown', l: 'fullLevel', n: 'noteRepeat', p: 'panic', '?': 'cheatSheet',
};

const isTyping = (t: EventTarget | null): boolean => {
  const el = t as HTMLElement | null;
  if (!el?.tagName) return false;
  if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  return el.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button', 'color', 'file'].includes((el as HTMLInputElement).type);
};
/** True while someone is moving around with the Tab key. :focus-visible cannot tell us: browsers switch it on at the first key press after a click. */
let tabbing = false;
/** Space must keep working for people who reached a button with the Tab key. */
const wantsSpace = (t: EventTarget | null): boolean => tabbing && !!(t as HTMLElement | null)?.matches?.('button, a, summary, input, [role=button], [role=slider]');

export function installKeyboard(): () => void {
  const down = new Map<string, number>();
  const onPress = () => { tabbing = false; };
  const onDown = (e: KeyboardEvent) => {
    if (e.key === 'Tab') tabbing = true;
    if (e.defaultPrevented || isTyping(e.target) || getState().dialog) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.ctrlKey || e.metaKey) {
      if (useLive.getState().captured) return;
      if (e.altKey || (key !== 'z' && key !== 'y')) return;
      e.preventDefault();
      runCommand(key === 'y' || e.shiftKey ? 'redo' : 'undo');
      return;
    }
    if (e.altKey) return;
    const idx = PAD_BY_CODE.get(e.code);
    if (idx !== undefined && !(e.shiftKey && key === '?')) {
      if (e.repeat || down.has(e.code)) return;
      const pad = getState().bank * 16 + idx;
      down.set(e.code, pad);
      padDown(pad, e.shiftKey ? 1 : 0.8, 'keyboard');
      return;
    }
    if (useLive.getState().captured) return; // the arcade has its own keys
    const cmd = SHORTCUTS[key];
    if (!cmd || e.repeat) return;
    if (key === ' ' && wantsSpace(e.target)) return;
    e.preventDefault();
    runCommand(cmd);
  };
  const onUp = (e: KeyboardEvent) => {
    const pad = down.get(e.code);
    if (pad !== undefined) { down.delete(e.code); padUp(pad, 'keyboard'); }
    // Firefox clicks a mouse-focused button on key up even when key down was handled.
    else if (e.key === ' ' && !isTyping(e.target) && !getState().dialog && !wantsSpace(e.target)) e.preventDefault();
  };
  // A hidden or unfocused window never sees the key or button come up again. MIDI keeps arriving, so those stay.
  const letGo = () => { down.clear(); releaseHeld('keyboard'); releaseHeld('pointer'); };
  const onHide = () => { if (document.hidden) letGo(); };
  window.addEventListener('keydown', onDown);
  window.addEventListener('pointerdown', onPress, true);
  window.addEventListener('keyup', onUp);
  window.addEventListener('blur', letGo);
  document.addEventListener('visibilitychange', onHide);
  return () => {
    letGo();
    window.removeEventListener('keydown', onDown);
    window.removeEventListener('pointerdown', onPress, true);
    window.removeEventListener('keyup', onUp);
    window.removeEventListener('blur', letGo);
    document.removeEventListener('visibilitychange', onHide);
  };
}
