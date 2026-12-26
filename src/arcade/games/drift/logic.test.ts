import { describe, expect, it } from 'vitest';
import { makeRng } from '../../../music/rng';
import type { Difficulty } from '../../types';
import { buildChart, grade, laneX, Race, START, WALL_AFTER } from './logic';
import { TRACKS } from './tracks';

const DIFFS: Difficulty[] = ['chill', 'normal', 'expert'];
/** A driver in beats: skill 0..1 is the share of beats hit well. */
function drive(track: string, difficulty: Difficulty, skill: number, o: { throttle?: number; idle?: boolean; seed?: number; ghost?: { d: number[]; x: number[] } } = {}): Race {
  const t = TRACKS[track], rng = makeRng(o.seed ?? 1), chart = buildChart(t.sections, difficulty, makeRng(o.seed ?? 1, track));
  const race = new Race(chart, { difficulty, rivals: t.rivals[difficulty], endless: t.endless, ghost: o.ghost }), spb = 60 / t.bpm;
  let done = -1;
  for (let i = 0; !race.over && i < 40000; i++) {
    const beat = i / 24;
    race.step(beat, 0.5, o.throttle ?? 0.8, spb);
    if (o.idle || beat < START) continue;
    const n = Math.floor(beat);
    if (n === done || beat - n > 0.05) continue;
    done = n;
    const good = rng() < skill, err = good ? rng.range(-0.04, 0.04) : rng.range(-0.22, 0.22), bend = chart.bends.find((b) => n >= b.from - 0.5 && n < b.to), aware = rng() < 0.4 + skill * 0.6;
    const pad = race.ready && good ? 12 : bend && aware && !race.drift ? (bend.dir < 0 ? 4 : 7) : chart.jumps.includes(n) && aware ? 5 : aware ? chart.safe[Math.min(n + 1, chart.safe.length - 1)] : 9;
    race.hit(pad, n + err / spb, err);
  }
  return race;
}

describe('the road', () => {
  it('always leaves a lane open that can be reached', () => {
    for (const [id, t] of Object.entries(TRACKS)) for (const d of DIFFS) for (let seed = 1; seed < 12; seed++) {
      const c = buildChart(t.sections, d, makeRng(seed, id));
      let lane = -1, at = -9;
      for (const beat of new Set(c.barriers.map((w) => w.beat))) {
        const closed = c.barriers.filter((w) => w.beat === beat).map((w) => w.lane), open = c.safe[beat];
        expect(closed).not.toContain(open); expect(closed.length).toBeLessThan(4);
        if (lane >= 0 && beat - at < 2) expect(Math.abs(open - lane)).toBeLessThan(3);
        lane = open; at = beat;
      }
      for (const j of c.jumps) expect(c.barriers.some((w) => Math.abs(w.beat - j) < 1)).toBe(false);
      for (const b of c.bends) { expect(c.jumps.some((j) => j >= b.from - 0.5 && j < b.to)).toBe(false); expect(c.barriers.some((w) => w.beat >= b.from && w.beat < b.to)).toBe(false); }
      expect(c.orbs.every((o) => o.beat >= START && o.beat < c.finish)).toBe(true);
    }
  });
  it('is the same for the same seed', () => { const t = TRACKS.harbor; expect(buildChart(t.sections, 'normal', makeRng(5))).toEqual(buildChart(t.sections, 'normal', makeRng(5))); });
});

describe('boosting', () => {
  const race = () => { const r = new Race(buildChart(TRACKS.harbor.sections, 'normal', makeRng(1)), { difficulty: 'normal', rivals: [] }); r.step(START + 0.01, 0.5, 0.8, 0.5); r.drain(); return r; };
  it('grades by the clock', () => { expect(grade(0.04, 'normal')).toBe('perfect'); expect(grade(-0.1, 'normal')).toBe('good'); expect(grade(0.14, 'normal')).toBe('off'); expect(grade(0.14, 'chill')).toBe('good'); });
  it('counts one boost for each beat and breaks the chain off the beat', () => {
    const r = race(); r.hit(8, 9, 0); r.hit(9, 9.02, 0.01); r.hit(8, 10, 0); expect(r.chain).toBe(2);
    r.hit(8, 10.5, 0.25); expect(r.chain).toBe(0); expect(r.off).toBe(1);
  });
  it('makes mashing worse than playing', () => {
    const a = race(), b = race();
    for (let n = 9; n < 40; n++) { a.step(n, 0.5, 0.8, 0.5); a.hit(8, n, 0); b.step(n, 0.5, 0.8, 0.5); b.hit(8, n, 0); for (const q of [0.25, 0.5, 0.75]) b.hit(8, n + q, 0.2); }
    expect(a.d).toBeGreaterThan(b.d * 1.08); expect(a.score).toBeGreaterThan(b.score * 2); expect(b.meter).toBeLessThan(0.3);
  });
  it('a jump on the strip clears the wall', () => {
    const chart = { finish: 40, sections: [], orbs: [], barriers: [], jumps: [12, 20], bends: [], safe: [] }, r = new Race(chart, { difficulty: 'normal', rivals: [] });
    for (let b = 8; b < 22; b += 0.05) { r.step(b, 0.5, 0.8, 0.5); if (Math.abs(b - 12) < 0.024) r.hit(5, b, 0); }
    expect(r.drain().filter((e) => e.type === 'cleared' || e.type === 'trip').map((e) => e.type)).toEqual(['cleared', 'trip']); expect(WALL_AFTER).toBeLessThan(1);
  });
  it('a pad picks a lane until the knob moves', () => {
    const r = race(); r.hit(3, 9, 0); for (let b = 8.1; b < 11; b += 0.05) r.step(b, 0.5, 0.8, 0.5); expect(r.x).toBeCloseTo(laneX(3), 1);
    for (let b = 11; b < 14; b += 0.05) r.step(b, 0.125, 0.8, 0.5); expect(r.x).toBeCloseTo(laneX(0), 1);
  });
});

describe('races are fair', () => {
  const tracks = ['harbor', 'market', 'canyon', 'sky'];
  it('a good driver wins, a beginner gets on the podium of the first track, and nobody wins asleep', () => {
    for (const t of tracks) { expect(drive(t, 'normal', 0.95).place, t).toBe(1); expect(drive(t, 'normal', 0, { idle: true }).place, t).toBe(4); }
    const first = [1, 2, 3, 4, 5, 6].map((seed) => drive('harbor', 'normal', 0.35, { seed }).place);
    expect(first.filter((p) => p <= 3).length).toBeGreaterThanOrEqual(5);
  });
  it('expert needs real timing', () => { for (const t of tracks) { expect(drive(t, 'expert', 0.97).place, t).toBeLessThanOrEqual(2); expect(drive(t, 'expert', 0.3).place, t).toBeGreaterThanOrEqual(3); } });
  it('the endless road ends early for a sleeper, reaches dawn on chill, and lasts for a good driver', () => {
    expect(drive('endless', 'normal', 0, { idle: true }).beat).toBeLessThan(90); expect(drive('endless', 'chill', 0, { idle: true }).over).toBe('dawn');
    expect(drive('endless', 'normal', 0.95).beat).toBeGreaterThan(300);
  });
  it('a ghost keeps its distance', () => { const a = drive('harbor', 'normal', 0.6), b = drive('harbor', 'normal', 0.95, { ghost: a.run }); expect(b.ghostGap).toBeLessThan(0); });
});
