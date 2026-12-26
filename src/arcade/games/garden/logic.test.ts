import { describe, expect, it } from 'vitest';
import { makeRng } from '../../../music/rng';
import type { Difficulty } from '../../types';
import { Bed, makeSeason, SEASONS, starsFor, toJam, type Puzzle } from './logic';

const DIFFS: Difficulty[] = ['chill', 'normal', 'expert'];
const every = (fn: (p: Puzzle, steps: number, d: Difficulty) => void) => { for (let s = 0; s < 250; s++) for (const d of DIFFS) for (const season of SEASONS) { const plan = makeSeason(makeRng(s * 101 + 7, season), season, d); expect(plan.puzzles).toHaveLength(3); for (const p of plan.puzzles) fn(p, plan.steps, d); } };

describe('puzzles', () => {
  it('are well formed for every seed, season and difficulty', () => every((p, steps) => {
    for (const { voice, target, given } of p.parts) {
      const n = target.filter(Boolean).length; expect(target).toHaveLength(steps); expect(n).toBeGreaterThanOrEqual(2); expect(n).toBeLessThanOrEqual(8);
      expect(target.every((v) => v >= 0 && v <= voice.notes.length)).toBe(true); expect(n - given.filter(Boolean).length).toBeGreaterThanOrEqual(2);
    }
  }));
  it('can be solved by tapping what you hear', () => every((p) => {
    const bed = new Bed(p); expect(bed.solved).toBe(false);
    p.parts.forEach((part, i) => part.target.forEach((v, s) => { if (!part.given[s]) for (let k = 0; k < v; k++) bed.tap(i, s); })); expect(bed.solved).toBe(true);
    for (let s = 0; s < 16; s++) for (const j of bed.judge(s)) expect(j.right).toBe(true); expect(bed.wilts).toBe(0);
  }));
  it('can be solved from any mess with hints alone: never a dead end', () => every((p) => {
    const rng = makeRng(p.name.length), bed = new Bed(p);
    for (let i = 0; i < 40; i++) bed.tap(rng.int(0, p.parts.length - 1), rng.int(0, p.parts[0].target.length - 1));
    let n = 0; for (let h = bed.hint(); h; h = bed.hint(n % 2)) { while (bed.plots[h.part][h.step].level !== h.level) bed.tap(h.part, h.step); if (++n > 60) break; }
    expect(bed.solved).toBe(true);
  }));
  it('changes with the seed and stays the same for one seed', () => { const f = (s: number) => JSON.stringify(makeSeason(makeRng(s), 'autumn', 'normal')); expect(f(3)).toBe(f(3)); expect(new Set([1, 2, 3, 4, 5, 6].map(f)).size).toBeGreaterThan(4); });
});
describe('bed', () => {
  const puzzle = makeSeason(makeRng(2), 'autumn', 'expert').puzzles[0];
  it('grows higher with every tap, then lets go', () => { const bed = new Bed(puzzle), n = puzzle.parts[0].voice.notes.length; expect(Array.from({ length: n + 1 }, () => bed.tap(0, 1))).toEqual([...Array.from({ length: n }, (_, i) => i + 1), 0]); bed.tap(0, 1); expect(bed.pull(0, 1)).toBe(true); expect(bed.pull(0, 1)).toBe(false); });
  it('judges a plant once, until it changes', () => { const bed = new Bed(puzzle), s = puzzle.parts[0].target.findIndex((v) => !v); bed.tap(0, s); expect(bed.judge(s)).toEqual([{ part: 0, right: false }]); expect(bed.judge(s)).toEqual([]); expect(bed.wilts).toBe(1); bed.tap(0, s); expect(bed.judge(s)).toHaveLength(1); expect(bed.wilts).toBe(2); });
  it('never lets a given plant be changed', () => { const p = makeSeason(makeRng(4), 'spring', 'chill').puzzles[0], bed = new Bed(p), s = p.parts[0].given.indexOf(true), was = bed.plots[0][s].level; expect(bed.tap(0, s)).toBe(was); expect(bed.pull(0, s)).toBe(false); });
});
describe('stars and export', () => {
  it('takes a star per hint, never the last', () => { expect(starsFor(0, 0, 'normal')).toBe(3); expect(starsFor(1, 0, 'normal')).toBe(2); expect(starsFor(9, 99, 'normal')).toBe(1); expect(starsFor(0, 5, 'normal')).toBe(2); expect(starsFor(3, 40, 'chill')).toBe(3); });
  it('makes whole bars that stay inside the pattern', () => { for (const season of SEASONS) { const plan = makeSeason(makeRng(9), season, 'normal'), jam = toJam(plan.steps, plan.puzzles.map((p) => p.parts.map((x) => ({ voice: x.voice, row: x.target })))); expect(jam.bars % 1).toBe(0); expect(jam.bars).toBeLessThanOrEqual(8); expect(jam.notes.length).toBeGreaterThan(20); expect(Math.max(...jam.notes.map((n) => n.t))).toBeLessThan(jam.bars * 384); } });
});
