import { describe, expect, it } from 'vitest';
import { getMeta } from '../../../sounds/catalog';
import { harmonyFor, songFor, soundsOf } from './songs';
import { TRACKS } from './tracks';

describe('the music of the road', () => {
  for (const id of Object.keys(TRACKS)) it(id + ' is as long as its road, known to the catalogue and in tune', () => {
    const song = songFor(id), bars = TRACKS[id].sections.reduce((n, s) => n + s.bars, 0), chords = harmonyFor(id);
    expect(song.beats).toBe(bars * 4); expect(chords).toHaveLength(bars);
    for (const s of soundsOf(song)) expect(getMeta(s), s).toBeTruthy();
    for (const p of song.parts) { expect(p.notes.length, p.id).toBeGreaterThan(0); expect(p.notes.every((n) => n.t >= 0 && n.t < song.beats * 96 && n.n > 20 && n.n < 100), p.id).toBe(true); }
    // Long melody notes on a strong beat belong to the chord, or are a colour tone above it: never a semitone over the root or fifth.
    for (const n of song.parts.find((p) => p.id === 'lead')!.notes) if (n.d > 140 && n.t % 192 === 0) {
      const c = chords[Math.floor(n.t / 384)], clash = c.slice(0, 3).some((t) => (n.n - t + 120) % 12 === 1 && !c.includes(n.n % 12));
      expect(clash, 'bar ' + (n.t / 384 + 1) + ' note ' + n.n).toBe(false);
    }
  });
});
