/** Writing three letters on sixteen pads, the way old telephones did it: hit a pad again for its next letter. */
import type { PadLook } from '../../arcade/types';

export const LETTERS: Record<number, string> = { 12: 'ABC', 13: 'DEF', 14: 'GHI', 15: 'JKL', 8: 'MNO', 9: 'PQR', 10: 'STU', 11: 'VWX', 4: 'YZ', 5: '012', 6: '3456', 7: '789★♥' };
/** For the knob, in the order it turns through them. */
export const ENTRY_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789★♥';
export const DONE_PAD = 0, ERASE_PAD = 1, NEXT_PAD = 2;
/** Milliseconds in which a second hit still changes the same letter. */
export const SAME = 1000;
export interface Entry { text: string; pad: number | null; at: number; /** The old name is still there and goes with the first letter. */ fresh: boolean }
export const startEntry = (name: string): Entry => ({ text: name, pad: null, at: 0, fresh: true });

export function tap(e: Entry, pad: number, now: number): Entry {
  const keys = LETTERS[pad];
  if (pad === ERASE_PAD) return { text: e.fresh ? '' : e.text.slice(0, -1), pad: null, at: now, fresh: false };
  if (pad === NEXT_PAD) return { ...e, pad: null, at: now };
  if (!keys) return e;
  const text = e.fresh ? '' : e.text;
  if (pad === e.pad && now - e.at < SAME && text) return { text: text.slice(0, -1) + keys[(keys.indexOf(text.at(-1)!) + 1) % keys.length], pad, at: now, fresh: false };
  return text.length >= 3 ? { ...e, pad: null } : { text: text + keys[0], pad, at: now, fresh: false };
}
export const entryLooks = (e: Entry): Record<number, PadLook> => ({
  ...Object.fromEntries(Object.entries(LETTERS).map(([i, l]) => [i, { label: l, color: Number(i) >= 12 ? '#4cc9f0' : Number(i) >= 8 ? '#9b8cff' : '#ff8fc3' }])),
  [DONE_PAD]: { label: 'Done', color: '#3ddc97', glow: !e.fresh && e.text.length === 3 }, [ERASE_PAD]: { label: 'Erase', color: '#ff5c79' }, [NEXT_PAD]: { label: 'Next', color: '#ffd23f' },
});
