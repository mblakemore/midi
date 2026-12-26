import { describe, expect, it } from 'vitest';
import { makeRng } from '../../../music/rng';
import type { Difficulty } from '../../types';
import { CELL, SPEED, breathOut, cellAt, cellPos, clearWay, disturb, dist, drive, echoOf, floorAt, follow, gateLimit, makePlan, nearestPulse, nextPulse, route, rudder, starsFor, whereWords, wrap, type DiveId, type P2, type Plan, type Sub } from './logic';

const LEVELS: Difficulty[] = ['chill', 'normal', 'expert'];
const plan = (id: DiveId, seed: number, d: Difficulty = 'normal') => makePlan(id, seed, d, makeRng(seed, 'abyss' + id));
/** Steers like a sensible person. Returns the seconds it took, or Infinity. */
function sail(p: Plan, s: Sub, to: P2, reach: number, opened = 9, limit = 90): number {
  for (let t = 0; t < limit; t += 0.05) {
    if (dist(s, to) < reach) return t;
    const rel = echoOf(s, to, 999).rel;
    drive(s, p, 0.5 + Math.max(-0.5, Math.min(0.5, rel * 0.9)), Math.abs(rel) > 0.7 ? 0.1 : 1, 0.4, 0.05, opened);
  }
  return Infinity;
}
const boat = (p: Plan): Sub => ({ ...p.start, heading: p.heading, speed: 0, y: 10 });

describe('abyss', () => {
  it('sends echoes back after the true distance, from the true side', () => {
    const e = echoOf({ x: 0, z: 0, heading: 0 }, { x: 31, z: 0 }, 100);
    expect(e.delay).toBeCloseTo(62 / SPEED); expect(e.pan).toBeCloseTo(1, 1); expect(whereWords(e.rel)).toBe('right');
    expect(echoOf({ x: 0, z: 0, heading: Math.PI / 2 }, { x: 31, z: 0 }, 100).rel).toBeCloseTo(0);
    expect(echoOf({ x: 0, z: 0, heading: 0 }, { x: 0, z: 40 }, 100).behind).toBe(true);
    expect(echoOf({ x: 0, z: 0, heading: 0 }, { x: 0, z: 40 }, 30).gain).toBe(0);
    expect(wrap(7)).toBeCloseTo(7 - 2 * Math.PI);
  });
  it('has a calm middle on the rudder', () => { expect(rudder(0.5)).toBe(0); expect(rudder(0.54)).toBeCloseTo(0); expect(rudder(1)).toBeCloseTo(1); expect(rudder(0)).toBeCloseTo(-1); });

  it('every maze of 300 seeds can be swum, and the kelp answers honestly', () => {
    for (const d of LEVELS) for (let seed = 1; seed <= 100; seed++) {
      const m = plan('kelp', seed, d).maze!;
      expect(m.drones).toHaveLength(2);
      expect(new Set([m.start, m.exit, ...m.drones]).size).toBe(4);
      for (const c of [m.exit, ...m.drones]) expect(route(m, m.start, c).length).toBeGreaterThan(1);
      expect(clearWay(m, cellPos(m, m.start), 0)).toBeGreaterThan(CELL / 2);
      for (let c = 0; c < m.n * m.n; c++) [0, 1, 2, 3].forEach((s) => { const free = clearWay(m, cellPos(m, c), (s * Math.PI) / 2); if (m.open[c][s]) expect(free).toBeGreaterThan(CELL); else expect(free).toBeLessThanOrEqual(CELL / 2 + 1); });
    }
  });
  it('a careful pilot reaches everything in time, over many seeds', () => {
    for (const d of LEVELS) for (let seed = 1; seed <= 25; seed++) {
      const reef = plan('reef', seed, d), s = boat(reef);
      const t = reef.beacons.reduce((sum, b) => sum + sail(reef, s, b, 8), 0);
      expect(t).toBeLessThan(reef.air * 0.5);
      const kelp = plan('kelp', seed, d), m = kelp.maze!, k = boat(kelp);
      let time = 0;
      for (const goal of [...m.drones, m.exit]) for (const c of route(m, cellAt(m, k), goal).slice(1)) time += sail(kelp, k, cellPos(m, c), 4);
      expect(time).toBeLessThan(kelp.air * 1.5 * 0.6); // each drone brings a quarter of the air back
      const wreck = plan('wreck', seed, d);
      expect(sail(wreck, boat(wreck), wreck.crates[wreck.boxes[0]], 8)).toBeLessThan(40); expect(new Set(wreck.boxes).size).toBe(3); expect(wreck.boxes.every((b) => wreck.crates[b])).toBe(true);
      const whale = plan('whale', seed, d), w = boat(whale);
      expect(whale.stops.reduce((sum, x) => sum + sail(whale, w, x, 18), 0)).toBeLessThan(whale.air * 0.6);
      const hadal = plan('hadal', seed, d), h = boat(hadal);
      hadal.gates.forEach((g, i) => { expect(sail(hadal, h, g, 16, i)).toBeLessThan(60); });
      expect(h.z).toBeGreaterThanOrEqual(gateLimit(hadal, 2));
    }
  });
  it('makes phrases that fit the pads and grow', () => {
    for (const d of LEVELS) for (let seed = 1; seed <= 100; seed++) {
      const { phrases } = plan('whale', seed, d), { runes, lullaby } = plan('hadal', seed, d);
      phrases.forEach((p, i) => expect(p).toHaveLength(2 + i));
      for (const p of [...phrases, ...runes, lullaby]) { expect(p.every((n) => n >= 8 && n < 16)).toBe(true); p.slice(1).forEach((n, i) => { expect(n).not.toBe(p[i]); expect(Math.abs(n - p[i])).toBeLessThanOrEqual(3); }); }
    }
  });
  it('is the same dive for the same seed and another one for another', () => {
    expect(plan('reef', 7)).toEqual(plan('reef', 7)); expect(plan('reef', 7)).not.toEqual(plan('reef', 8));
    expect(floorAt('whale', 3, 10, 10)).toBe(floorAt('whale', 3, 10, 10));
  });
  it('follows answers kindly', () => {
    expect(follow([8, 9], 0, 8)).toEqual({ at: 1, done: false, wrong: false });
    expect(follow([8, 9], 1, 9)).toEqual({ at: 2, done: true, wrong: false });
    expect(follow([8, 9], 1, 8)).toEqual({ at: 1, done: false, wrong: true });
    expect(follow([8, 9], 1, 12)).toEqual({ at: 0, done: false, wrong: true });
  });
  it('sleeps on when you are quiet or hide in its breath', () => {
    expect(breathOut(1)).toBe(false); expect(breathOut(5)).toBe(true); expect(breathOut(-3)).toBe(true);
    expect(disturb(0, false, 'normal')).toBeGreaterThan(disturb(3, false, 'normal') * 8);
    expect(disturb(0, true, 'normal')).toBeLessThan(0.05);
  });
  it('knows the nearest and the next beat of a limping heart', () => {
    const p = [0, 0.75, 1.25];
    expect(nearestPulse(p, 4.1)).toBe(4); expect(nearestPulse(p, 5.9)).toBe(6); expect(nearestPulse(p, 2.7)).toBe(2.75);
    expect(nextPulse(p, 4)).toBe(4.75); expect(nextPulse(p, 5.3)).toBe(6); expect(nextPulse([0, 1], -0.5)).toBe(0);
  });
  it('gives stars for care', () => {
    expect(starsFor({ air: 0.8, slips: 0, hints: 0, allowed: 2 })).toBe(3);
    expect(starsFor({ air: 0.1, slips: 5, hints: 0, allowed: 2 })).toBe(1);
    expect(starsFor({ air: 0.1, slips: 50, hints: 9, allowed: 2 })).toBe(1);
  });
});
