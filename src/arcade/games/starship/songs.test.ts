import { describe, expect, it } from 'vitest';
import { getMeta } from '../../../sounds/catalog';
import { NOTES } from './logic';
import { missionSong } from './songs';

const SCALE = [0, 2, 3, 5, 7, 8, 10, 11]; // C minor, with the leading note over G
describe('mission music', () => {
  for (const id of ['launch', 'debris', 'warp', 'docking', 'alert', 'home'] as const) it(id + ' stays in the key of the consoles and inside its loop', () => {
    const s = missionSong(id);
    for (const p of s.parts) { expect(getMeta(p.instrumentId), p.instrumentId).toBeTruthy(); expect(p.notes.length, p.id).toBeGreaterThan(0); expect(p.notes.every((n) => n.t >= 0 && n.t < s.beats * 96)).toBe(true); if (!p.instrumentId.startsWith('kit:')) expect(p.notes.filter((n) => !SCALE.includes(n.n % 12)), p.id).toEqual([]); }
  });
  it('pads climb the same scale', () => { expect(NOTES).toHaveLength(16); expect(NOTES.every((n, i) => (!i || n > NOTES[i - 1]) && SCALE.includes(n % 12))).toBe(true); });
});
