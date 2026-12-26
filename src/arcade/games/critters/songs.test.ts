import { describe, expect, it } from 'vitest';
import { getMeta } from '../../../sounds/catalog';
import { NIGHT_TUNES, tuneFor } from './songs';

describe('burrow music', () => {
  it.each([...NIGHT_TUNES, 'toot', 'party', 'endless'])('%s is complete, in range and made of real sounds', (id) => {
    const { song, scale } = tuneFor(id, 120);
    expect(song.beats).toBe(64); expect(scale).toHaveLength(16);
    for (const n of scale) { expect(n).toBeGreaterThanOrEqual(48); expect(n).toBeLessThanOrEqual(108); }
    expect(song.parts.map((p) => p.id)).toEqual(expect.arrayContaining(['drums', 'busy', 'bass', 'chords', 'lead']));
    for (const p of song.parts) {
      expect(getMeta(p.instrumentId), p.instrumentId).toBeDefined(); expect(p.notes.length, p.id).toBeGreaterThan(8);
      for (const n of p.notes) { expect(Number.isFinite(n.n)).toBe(true); expect(n.t).toBeGreaterThanOrEqual(0); expect(n.t).toBeLessThan(64 * 96); if (p.instrumentId.startsWith('kit:')) { expect(n.n).toBeGreaterThanOrEqual(36); expect(n.n).toBeLessThanOrEqual(51); } }
    }
  });
});
