import { describe, expect, it } from 'vitest';
import { makeRng } from '../../../music/rng';
import type { Difficulty } from '../../types';
import { BELL, DISHES } from './dishes';
import { BPM, Kitchen, RATE, type LevelId } from './logic';

interface Skill { /** Standard deviation in seconds. */ jitter: number; drop: number; knobs?: boolean; lazy?: boolean }
const PERFECT: Skill = { jitter: 0, drop: 0, knobs: true }, DECENT: Skill = { jitter: 0.035, drop: 0.07, knobs: true }, CLUMSY: Skill = { jitter: 0.08, drop: 0.3 };
function play(level: LevelId, difficulty: Difficulty, seed: number, skill: Skill, limit = 900): { k: Kitchen; seconds: number } {
  const k = new Kitchen(level, difficulty, makeRng(seed, 'kitchen' + level)), rng = makeRng(seed, 'player'), plan = new Map<number, { at: number; drop: boolean }>();
  let seconds = 0;
  for (let beat = -4; beat < limit && k.over === 'open'; beat += 0.02) {
    const spb = 60 / (k.bpm * RATE[difficulty]); seconds += 0.02 * spb;
    const o = k.current(0), heat = skill.knobs ? o?.heat ?? 0.5 : 0.5, salt = skill.knobs ? o?.salt ?? 0.5 : 0.5;
    k.tick(beat, spb, heat, salt); k.take();
    if (skill.lazy) continue;
    for (const i of k.items) {
      if (i.at > beat + 1) break;
      if (i.judged) continue;
      let p = plan.get(i.id);
      if (!p) { p = { at: i.at + (rng() + rng() + rng() - 1.5) * 2 * skill.jitter / spb, drop: rng.chance(skill.drop) }; plan.set(i.id, p); }
      if (!p.drop && beat >= p.at) { p.drop = true; k.hit(i.pad, beat, spb, salt); }
    }
  }
  return { k, seconds };
}
const SHIFTS: LevelId[] = ['breakfast', 'lunch', 'dinner', 'critic', 'festival'], SEEDS = Array.from({ length: 60 }, (_, i) => i * 104729 + 3);

describe('the menu', () => {
  it('has bars of sixteen steps, and two hands are enough', () => {
    for (const d of Object.values(DISHES)) {
      const rows = Object.values(d.rows); expect(rows.length).toBeGreaterThan(0);
      for (const r of rows) expect(r, d.name).toMatch(/^[x.]{16}$/);
      for (let i = 0; i < 16; i++) expect(rows.filter((r) => r[i] === 'x').length, d.name + ' step ' + i).toBeLessThanOrEqual(2);
      for (const r of rows) expect((r + r).includes('xx'), d.name).toBe(false);
    }
  });
  it('knows its claves', () => {
    expect(DISHES.ceviche.rows[1]).toBe('x..x..x...x.x...'); // son 3-2
    expect(DISHES.bouilla.rows[1]).toBe('x..x...x..x.x...'); // rumba 3-2
    expect(DISHES.tiramisu.rows[1]).toBe('x..x..x...x..x..'); // bossa nova
  });
});
describe('every seed is playable', () => {
  for (const level of SHIFTS) it(level + ' never asks for three hands or two dishes in one pan', () => {
    for (const difficulty of ['normal', 'expert'] as const) for (const s of SEEDS) {
      const k = new Kitchen(level, difficulty, makeRng(s, 'kitchen' + level)), at = new Map<number, number>(), spb = 60 / BPM[level];
      for (const i of k.items) at.set(i.at, (at.get(i.at) ?? 0) + 1);
      expect(Math.max(...at.values()), 'seed ' + s).toBeLessThanOrEqual(2);
      for (const pan of [0, 1]) { const mine = k.orders.filter((o) => o.pan === pan); mine.slice(1).forEach((o, i) => expect(o.start).toBeGreaterThanOrEqual(mine[i].serve)); }
      for (let p = 0; p <= BELL; p++) { const mine = k.items.filter((i) => i.pad === p); mine.slice(1).forEach((n, i) => expect((n.at - mine[i].at) * spb).toBeGreaterThan(0.24)); }
    }
  });
  for (const level of SHIFTS) it(level + ' is perfect for a perfect cook', () => {
    for (const s of SEEDS) { const { k } = play(level, 'expert', s, PERFECT); expect(k.over).toBe('closed'); expect(k.stars).toBe(3); expect(k.refused).toBe(0); expect(k.misses).toBe(0); expect(k.strays).toBe(0); }
  });
  for (const level of SHIFTS) it(level + ' is won by a decent cook on normal', () => { expect(SEEDS.filter((s) => play(level, 'normal', s, DECENT).k.over === 'closed').length).toBeGreaterThanOrEqual(57); });
  it('nobody is sent home on chill', () => { for (const level of SHIFTS) for (const s of SEEDS.slice(0, 15)) expect(play(level, 'chill', s, { ...CLUMSY, drop: 0.7 }).k.over).toBe('closed'); });
});
describe('it is a game', () => {
  it('doing nothing loses', () => { for (const level of [...SHIFTS, 'rush' as const]) expect(play(level, 'normal', 5, { ...PERFECT, lazy: true }).k.over).toBe('lost'); });
  it('a first evening on normal is a fair fight: one star at most, and harder from shift to shift', () => {
    const range = { lunch: [28, 44], dinner: [22, 40], critic: [16, 32], festival: [10, 26] } as const;
    for (const level of ['lunch', 'dinner', 'critic', 'festival'] as const) {
      const won = SEEDS.map((s) => play(level, 'normal', s, CLUMSY).k).filter((k) => k.over === 'closed'), [lo, hi] = range[level];
      expect(won.length, level).toBeGreaterThanOrEqual(lo); expect(won.length, level).toBeLessThanOrEqual(hi); expect(won.every((k) => k.stars === 1)).toBe(true);
    }
  });
  it('a decent cook gets two or three stars on normal', () => { for (const level of SHIFTS) for (const s of SEEDS) expect(play(level, 'normal', s, DECENT).k.stars, level + ' ' + s).toBeGreaterThan(1); });
  it('guests bring a plate back, but not on expert', () => {
    const plates = (difficulty: Difficulty) => { const k = new Kitchen('lunch', difficulty, makeRng(1, 'x')), done = new Set<number>(); let least = 9; for (let b = -4; b < 200 && k.over === 'open'; b += 0.02) { k.tick(b, 0.58, k.current(0)?.heat ?? 0.5, 0.5); for (const i of k.items) if (i.order > 0 && b >= i.at && !done.has(i.id)) { done.add(i.id); k.hit(i.pad, b, 0.58, 0.5); } least = Math.min(least, k.plates); } return [least, k.plates]; };
    expect(plates('normal')).toEqual([3, 4]); expect(plates('expert')).toEqual([2, 2]);
  });
  it('a clumsy cook is in trouble', () => {
    const r = SEEDS.map((s) => play('festival', 'normal', s, CLUMSY).k);
    expect(r.filter((k) => k.stars > 1 && k.over === 'closed').length).toBe(0);
    expect(SEEDS.filter((s) => play('lunch', 'expert', s, CLUMSY).k.over === 'closed').length).toBeLessThan(6);
  });
  it('hammering everything ruins the food', () => {
    const k = new Kitchen('lunch', 'normal', makeRng(1, 'x'));
    for (let b = -4; b < 300 && k.over === 'open'; b += 0.02) { k.tick(b, 0.58, 0.5, 0.5); k.take(); if (Math.round(b * 50) % 7 === 0) for (let p = 0; p <= 8; p++) k.hit(p, b, 0.58, 0.5); }
    expect(k.over).toBe('lost');
    // Every pad, or only the ones that are in use: from Lunch on neither is cooking, however fast.
    for (const level of ['lunch', 'dinner', 'critic', 'festival'] as const) for (const every of [6, 9, 13, 25, 50]) for (const all of [true, false]) {
      const m = new Kitchen(level, 'normal', makeRng(7, 'x'));
      for (let n = 0, b = -4; b < 400 && m.over === 'open'; n++, b += 0.02) { m.tick(b, 0.56, 0.5, 0.5); m.take(); if (n % every === 0) for (let p = 0; p <= BELL; p++) if (all || m.items.some((i) => i.pad === p && !i.judged && i.at < b + 4)) m.hit(p, b, 0.56, 0.5); }
      expect(m.over, level + ' every ' + every).toBe('lost');
    }
  });
  it('shifts last between one and four minutes', () => { for (const l of SHIFTS) { const { seconds } = play(l, 'normal', 1, PERFECT); expect(seconds, l).toBeGreaterThan(40); expect(seconds, l).toBeLessThan(240); } });
  it('rush hour gets faster and never runs dry', () => {
    const { k } = play('rush', 'normal', 9, PERFECT, 900);
    expect(k.served).toBeGreaterThan(40); expect(play('rush', 'chill', 9, CLUMSY, 900).k.over).toBe('closed'); expect(k.bpm).toBeGreaterThan(130);
    for (const s of SEEDS.slice(0, 20)) { const r = play('rush', 'normal', s, PERFECT, 500).k, at = new Map<number, number>(); expect(r.misses).toBe(0); for (const i of r.items) at.set(i.at, (at.get(i.at) ?? 0) + 1); expect(Math.max(...at.values())).toBeLessThanOrEqual(2); }
    k.close(); expect(k.over).toBe('closed');
  });
  it('the right flame and the right pinch are worth it', () => {
    const cold = play('dinner', 'normal', 4, { ...PERFECT, knobs: false }).k, warm = play('dinner', 'normal', 4, PERFECT).k;
    expect(cold.over).toBe('closed'); expect(warm.average).toBeGreaterThan(cold.average); expect(warm.exact).toBeGreaterThan(4);
  });
  it('a moving knob is never punished', () => {
    const k = new Kitchen('lunch', 'normal', makeRng(1, 'x'));
    for (let b = -4, n = 0; b < 12; b += 0.02, n++) k.tick(b, 0.58, (n % 20) / 20, 0.5);
    expect(k.orders[0].warmth).toBe(0);
  });
  it('good dishes bring in the band, bad ones thin it out', () => {
    expect(play('festival', 'normal', 1, PERFECT).k.bestLayers).toBe(5);
    expect(play('festival', 'normal', 1, { ...PERFECT, lazy: true }).k.layers).toBe(0);
  });
});
