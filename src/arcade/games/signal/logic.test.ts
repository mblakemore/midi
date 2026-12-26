import { describe, expect, it } from 'vitest';
import { makeRng } from '../../../music/rng';
import type { Difficulty } from '../../types';
import { CALLS, LOCK, MESSAGES, MORSE, REPLIES, TUNE, beamSide, beamWidth, cents, codeLength, fits, freqOf, gust, holdCents, keyed, letterA, makeNight, oscillator, read, starsFor, toFreq, type ChapterId } from './logic';

const LEVELS: Difficulty[] = ['chill', 'normal', 'expert'], CHAPTERS: ChapterId[] = ['shift', 'box', 'key', 'lark', 'last'];
const nights = (n: number, fn: (id: ChapterId, d: Difficulty, seed: number) => void) => { for (const id of CHAPTERS) for (const d of LEVELS) for (let seed = 1; seed <= n; seed++) fn(id, d, seed); };
const night = (id: ChapterId, d: Difficulty, seed: number) => makeNight(id, d, makeRng(seed, 'signal' + id));
/** Every place a real knob can stand: 128 steps. */
const STEPS = Array.from({ length: 128 }, (_, i) => i / 127);

describe('signal lost', () => {
  it('every station of many nights can be caught with real knobs', () => {
    nights(60, (id, d, seed) => {
      for (const s of night(id, d, seed).stations) {
        const k1 = STEPS.reduce((a, b) => (Math.abs(freqOf(b, 0.5) - s.f) < Math.abs(freqOf(a, 0.5) - s.f) ? b : a)), good = STEPS.filter((k2) => read(s, freqOf(k1, k2), s.cut ?? 0.5, 0.65).clear > LOCK);
        expect(good.length, id + d + seed).toBeGreaterThanOrEqual(6);
        expect(read(s, s.f, s.cut ?? 0.5, 0.65).need).toBeNull();
      }
    });
  });
  it('says what is missing', () => {
    const s = { f: 5, width: 0.03, cut: 0.3, weak: true };
    expect(read(s, 6, 0.3, 0.6).need).toBe('tune'); expect(read(s, 5.06, 0.3, 0.6).need).toBe('fine'); expect(read(s, 5, 0.9, 0.6).need).toBe('filter'); expect(read(s, 5, 0.3, 0.1).need).toBe('gain'); expect(read(s, 5, 0.3, 0.6).need).toBeNull();
  });
  it('numbers name a place on the band that is free', () => {
    nights(60, (id, d, seed) => { const n = night(id, d, seed); expect(n.code.every((x) => x >= 1 && x <= 9)).toBe(true); const at = toFreq(n.code); expect(at).toBeGreaterThan(3.1); expect(at).toBeLessThan(9); if (id === 'shift') n.stations.slice(0, 3).forEach((s) => expect(Math.abs(s.f - at)).toBeGreaterThan(0.35)); });
  });
  it('every interval can be locked with real knobs', () => {
    for (const d of LEVELS) for (let seed = 1; seed < 30; seed++) for (const iv of night('box', d, seed).ivs) {
      let best = 999; for (const a of STEPS) for (const b of STEPS) best = Math.min(best, Math.abs(cents(oscillator(200, a, b), 200, iv)));
      expect(best).toBeLessThan(holdCents(d) / 3);
    }
  });
  it('torn strips have exactly one order, over 900 nights', () => {
    const orders = <T,>(list: T[]): T[][] => (list.length < 2 ? [list] : list.flatMap((x, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map((o) => [x, ...o])));
    for (const d of LEVELS) for (let seed = 1; seed <= 300; seed++) {
      const { right, torn } = night('box', d, seed), good = orders(torn).filter((o) => fits(o, torn) === o.length);
      expect(good).toHaveLength(1); expect(good[0]).toEqual(right); expect(torn).not.toEqual(right);
      for (const s of right) { expect(s).toHaveLength(4); s.forEach((n, i) => { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(7); if (i) expect(n).not.toBe(s[i - 1]); }); }
    }
  });
  it('morse: every letter is on the chart, and codes are right', () => {
    nights(40, (id, d, seed) => { const n = night(id, d, seed); expect(n.letters).toHaveLength(12); for (const c of n.words.join('')) expect(n.letters).toContain(c); });
    for (const w of [...MESSAGES.flat(), ...REPLIES]) for (const c of w) expect(MORSE[c]).toMatch(/^[.-]+$/);
    expect(new Set(Object.values(MORSE)).size).toBe(26); expect(keyed('.-')).toEqual([{ at: 0, long: 1 }, { at: 2, long: 3 }]); expect(codeLength('-.')).toBe(5);
    for (const m of MESSAGES) expect(new Set(m.join('')).size).toBeLessThanOrEqual(12);
  });
  it('the switchboard has three different calls, and nobody calls themselves', () => {
    nights(20, (id, d, seed) => { expect(new Set(night(id, d, seed).shapes).size).toBe(3); }); for (const c of CALLS) expect(c.from).not.toBe(c.to);
  });
  it('the beam can be held on every leg, wind included', () => {
    for (const d of LEVELS) for (let seed = 1; seed <= 100; seed++) night('lark', d, seed).legs.forEach((c, leg) => { expect(Math.abs(c)).toBeLessThan(0.8); let held = 0; /* a hand that is half a second late */ const hand = (t: number) => STEPS.reduce((a, b) => (Math.abs(b * 2 - 1 - c - gust(leg, t - 0.5, d)) < Math.abs(a * 2 - 1 - c - gust(leg, t - 0.5, d)) ? b : a)) * 2 - 1; for (let t = 0; t < 20; t += 0.1) if (beamSide(hand(t) - c - gust(leg, t, d), beamWidth(d)) === 'on') held++; expect(held / 200).toBeGreaterThan(0.9); });
    expect(beamSide(0.5, 0.1)).toBe('A'); expect(beamSide(-0.5, 0.1)).toBe('N'); expect(letterA(0.5)).toBe(true); expect(letterA(2.4)).toBe(false); expect(letterA(5)).toBe(true); expect(letterA(7.6)).toBe(false);
  });
  it('one note of the tune is wrong, at the place the number says', () => {
    nights(60, (id, d, seed) => { const n = night(id, d, seed); n.spoiled.forEach((s, i) => { const wrong = s.flatMap((x, k) => (x !== TUNE[k] ? [k + 1] : [])); expect(wrong).toEqual([n.code[i]]); expect(Math.abs(s[n.code[i] - 1] - TUNE[n.code[i] - 1])).toBeGreaterThanOrEqual(2); }); });
  });
  it('is the same night for the same seed', () => { expect(night('last', 'normal', 4)).toEqual(night('last', 'normal', 4)); expect(night('last', 'normal', 4)).not.toEqual(night('last', 'normal', 5)); });
  it('counts slips and hints', () => { expect(starsFor(0, 0, 'normal')).toBe(3); expect(starsFor(4, 1, 'normal')).toBe(2); expect(starsFor(30, 5, 'normal')).toBe(1); });
});
