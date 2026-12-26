import { describe, expect, it } from 'vitest';
import { makeRng } from '../../../music/rng';
import type { Difficulty } from '../../types';
import { ANSWER, axisAt, clickAt, fewestSwaps, Heist, helpfulSwap, isSorted, LOOT, makeBigOne, makeHall, makeHarps, makeRounds, makeTumblers, NOTCHES, notchAt, pickLoot, STEPS, swap, tolerance, type Harp, type Tumbler } from './logic';

const DIFFS: Difficulty[] = ['chill', 'normal', 'expert'], SEEDS = Array.from({ length: 300 }, (_, i) => i * 7919 + 1);
const each = (fn: (seed: number, d: Difficulty) => void) => { for (const d of DIFFS) for (const s of SEEDS) fn(s, d); };

/** Opens a tumbler with ears only: it hears the clicks, never the target. */
function byEar(t: Tumbler, start: number, tol: number): { notch: number; turns: number } {
  let at = start, turns = 0, down = 0;
  const go = (n: number) => { while (at !== n) { at += Math.sign(n - at); turns++; } return clickAt(t, at, tol); };
  let c = clickAt(t, at, tol);
  if (t.kind === 'lead') { while (c.gate !== 'true') c = go(at + c.side); return { notch: at, turns }; }
  // Sweep once, remember where it rang true.
  const best: number[] = [];
  for (const n of [0, NOTCHES - 1]) while (at !== n) { c = go(at + Math.sign(n - at)); if (c.gate === 'true') best.push(at); if (++down > 400) break; }
  go(best[Math.floor(best.length / 2)]);
  return { notch: at, turns };
}
/** Sorts by comparing two strings at a time, as a player does. */
function sortByEar(h: Harp): number { let s = h.strings, n = 0; for (let i = 0; i < s.length; i++) { let low = i; for (let k = i + 1; k < s.length; k++) if (s[k] < s[low]) low = k; if (low !== i) { s = swap(s, i, low); n++; } } expect(isSorted(s)).toBe(true); return n; }

describe('combination', () => {
  it('opens by ear alone for every seed', () => each((seed, d) => {
    let at = NOTCHES / 2;
    for (const t of makeTumblers(makeRng(seed), d)) { const r = byEar(t, at, tolerance(d)); expect(Math.abs(r.notch - t.target)).toBeLessThanOrEqual(tolerance(d)); expect(r.turns).toBeLessThan(140); at = r.notch; }
  }));
  it('climbs towards the gate, or sinks when it is deep, and decoys sit apart', () => {
    const t: Tumbler = { kind: 'warm', target: 20, decoys: [] }, steps = [2, 8, 14, 18].map((n) => clickAt(t, n, 1).step);
    expect(steps).toEqual([...steps].sort((a, b) => a - b)); expect(clickAt(t, 21, 1)).toEqual({ step: STEPS, side: 0, gate: 'true' });
    expect(clickAt({ ...t, kind: 'deep' }, 20, 1).step).toBe(0); expect(clickAt({ ...t, kind: 'lead' }, 5, 1).side).toBe(1);
    each((seed, d) => { for (const x of makeTumblers(makeRng(seed), d)) for (const k of x.decoys) expect(Math.abs(k - x.target)).toBeGreaterThan(tolerance(d) * 2 + 1); });
  });
  it('reaches every notch from a seven bit knob', () => { const seen = new Set(Array.from({ length: 128 }, (_, i) => notchAt(i / 127))); expect(seen.size).toBe(NOTCHES); for (let i = 0; i < NOTCHES; i++) expect(notchAt(axisAt(i))).toBe(i); });
});
describe('laser hall', () => {
  it('is fair: ordered gates, playable speed, room to stand still', () => each((seed, d) => {
    const hall = makeHall(makeRng(seed), d);
    expect(hall.some((p) => p.gates.some((g) => g.beam === 'scan'))).toBe(true);
    for (const p of hall) p.gates.forEach((g, i) => {
      expect(g.at).toBeLessThan(p.beats); expect(ANSWER[g.beam]).toBeTruthy();
      if (i) expect(g.at - p.gates[i - 1].at).toBeGreaterThanOrEqual(0.5);
      if (g.beam === 'scan') { expect(i).toBeGreaterThan(0); expect((p.gates[i + 1]?.at ?? p.beats) - g.at).toBeGreaterThanOrEqual(1); }
    });
  }));
});
describe('the guard', () => {
  it('stays inside the bar and the notes on the pads', () => each((seed, d) => {
    for (const r of makeRounds(makeRng(seed), d)) for (const c of r.calls) { expect(c.notes.length).toBeGreaterThan(2); c.notes.forEach((n, i) => { expect(n.at).toBeLessThan(4); expect(n.step).toBeLessThan(r.range); if (i) expect(n.at).toBeGreaterThan(c.notes[i - 1].at); }); }
  }));
});
describe('harp', () => {
  it('has different pitches and is sorted in the promised number of swaps', () => each((seed, d) => {
    for (const h of makeHarps(makeRng(seed), d)) { expect(new Set(h.strings).size).toBe(h.strings.length); expect(isSorted(h.strings)).toBe(false); expect(sortByEar(h)).toBe(h.par); expect(h.par).toBe(fewestSwaps(h.strings)); }
  }));
  it('hints always lead home', () => each((seed) => { let s = makeHarps(makeRng(seed), 'normal')[2].strings, n = 0; for (let p = helpfulSwap(s); p; p = helpfulSwap(s)) { s = swap(s, ...p); n++; } expect(isSorted(s)).toBe(true); expect(n).toBeLessThan(8); }));
});
describe('the big one', () => {
  it('can be opened for every seed', () => each((seed, d) => {
    const b = makeBigOne(makeRng(seed), d); let at = 20;
    for (const t of b.dial) at = byEar(t, at, tolerance(d)).notch;
    b.harps.forEach(sortByEar); for (const code of b.codes) { expect(code.every((c) => c >= 0 && c < 4)).toBe(true); expect(new Set(code).size).toBeGreaterThan(2); } expect(b.alarms.every((a) => a.length > 2 && a.at(-1)! < 4)).toBe(true);
  }));
});
describe('heist', () => {
  it('gives stars for quiet, quick and clean, and never catches you on chill', () => {
    const h = new Heist('normal', 60); h.pass(30); expect(h.stars).toBe(3); h.slip(0.2); expect(h.stars).toBe(2); h.pass(40); expect(h.stars).toBe(1);
    for (let i = 0; i < 6; i++) h.slip(0.3); expect(h.caught).toBe(true); expect(h.stars).toBe(0);
    const c = new Heist('chill', 60); for (let i = 0; i < 99; i++) c.slip(0.5); expect(c.caught).toBe(false); expect(c.stars).toBeGreaterThan(0);
  });
  it('finds new treasure first', () => { expect(pickLoot(makeRng(1), LOOT.slice(1).map((l) => l.id)).id).toBe(LOOT[0].id); expect(pickLoot(makeRng(1), LOOT.map((l) => l.id))).toBeTruthy(); });
  it('repeats with the same seed and differs with another', () => { const f = (s: number) => JSON.stringify([makeTumblers(makeRng(s), 'normal'), makeHall(makeRng(s), 'normal'), makeRounds(makeRng(s), 'normal'), makeHarps(makeRng(s), 'normal')]); expect(f(5)).toBe(f(5)); expect(f(5)).not.toBe(f(6)); });
});
