/** Where things are on the pads while the hall or a lobby is open. The screen uses the same places. */
import { ARCADE } from '../../arcade/registry';
import type { GameMeta } from '../../arcade/types';

/** Reading order from the top left: ten cabinets fill the two upper rows and half of the third. */
export const CABINET_PADS = [12, 13, 14, 15, 8, 9, 10, 11, 4, 5];
export const TODAY_PADS = [6, 7];
export const OPEN_PAD = 0, SHELF_PAD = 3;
export const cabinetAt = (pad: number): GameMeta | undefined => ARCADE[CABINET_PADS.indexOf(pad)];
/** Colour on a pad in the hall, or null where nothing is. */
export function hallColor(pad: number): string | null {
  const game = cabinetAt(pad);
  return game?.color ?? (TODAY_PADS.includes(pad) ? '#ffffff' : pad === OPEN_PAD ? '#3ddc97' : pad === SHELF_PAD ? '#ffd23f' : null);
}
/** Level pads in a lobby: two rows, or three when a game has more than eight levels. */
export const levelPads = (count: number): number[] => (count <= 8 ? [12, 13, 14, 15, 8, 9, 10, 11] : [12, 13, 14, 15, 8, 9, 10, 11, 4, 5, 6, 7]);

/** Tickets are never spent: they only fill the shelf. */
export const PRIZES = [
  { at: 100, name: 'Rubber duck', emoji: '🦆' }, { at: 300, name: 'Yo-yo', emoji: '🪀' }, { at: 600, name: 'Glow stick', emoji: '🪄' }, { at: 1000, name: 'Lava lamp', emoji: '🏮' },
  { at: 1600, name: 'Disco ball', emoji: '🪩' }, { at: 2500, name: 'Boombox', emoji: '📻' }, { at: 4000, name: 'Giant teddy', emoji: '🧸' }, { at: 6500, name: 'Golden cabinet', emoji: '👑' },
];
