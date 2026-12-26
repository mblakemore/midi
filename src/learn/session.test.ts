import { beforeEach, describe, expect, it, vi } from 'vitest';
import { accuracy, addStray, addVerdict, emptyTally, judge, matchHit, multiplier, starsFor, tendency, type RunNote } from './judge';
import { getLesson, LESSONS } from './lessons';
import { parseProgress, suggested, useLearn } from './progress';
import { LessonSession, type SessionEvents, type SessionOptions, type SessionPort } from './session';
import type { TriggerOptions } from '../types';

const OPTIONS: SessionOptions = { mode: 'play', speed: 1, loop: null, metronome: false, backing: 1, calibration: 0 };

function rig(id: string, o: Partial<SessionOptions> = {}, latency = 0) {
  let time = 10;
  const played: TriggerOptions[] = [], clicks: number[] = [], cancel = vi.fn();
  const port: SessionPort = { now: () => time, latency: () => latency, trigger: (n) => { played.push(n); }, click: (t) => { clicks.push(t); }, cancel };
  const events = { judged: vi.fn(), stray: vi.fn(), shown: vi.fn(), looped: vi.fn(), finished: vi.fn() } satisfies SessionEvents;
  const s = new LessonSession(getLesson(id)!, { ...OPTIONS, ...o }, port, events);
  const run = (seconds: number, each?: () => void) => { const end = time + seconds; while (time < end - 1e-9) { time += 0.01; each?.(); s.pump(); } };
  return { s, played, clicks, cancel, events, run, time: () => time };
}
/** Hits every note as it arrives, off by a fixed number of seconds. */
function robot(r: ReturnType<typeof rig>, late = 0) {
  const todo = [...r.s.notes];
  return () => {
    const tick = r.s.position() - late / r.s.secondsPerTick;
    while (todo.length && todo[0].t <= tick) r.s.hit(todo.shift()!.pad);
  };
}

describe('judge', () => {
  it('names the timing', () => {
    expect(judge(0.02)).toBe('perfect'); expect(judge(-0.07)).toBe('good'); expect(judge(-0.12)).toBe('early'); expect(judge(0.12)).toBe('late'); expect(judge(0.3)).toBeNull();
    expect(judge(0.065, 1.6)).toBe('perfect');
  });
  it('matches the nearest free note on the same pad', () => {
    const notes: RunNote[] = [0, 24, 48].map((t, index) => ({ t, pad: 1, index, verdict: null, offset: 0 }));
    expect(matchHit(notes, 1, 20, 0.005)?.note.index).toBe(1);
    notes[1].verdict = 'good';
    expect(matchHit(notes, 1, 20, 0.005)?.note.index).toBe(0);
    expect(matchHit(notes, 2, 20, 0.005)).toBeNull();
    expect(matchHit(notes, 1, 200, 0.005)).toBeNull();
  });
  it('scores combos, strays and stars', () => {
    const t = emptyTally();
    for (let i = 0; i < 12; i++) addVerdict(t, 'perfect');
    expect(t).toMatchObject({ perfect: 12, combo: 12, best: 12, points: 1000 + 2 * 150 });
    expect(starsFor('play', t, 12, 1)).toBe(3); expect(starsFor('play', t, 12, 0.6)).toBe(2); expect(starsFor('watch', t, 12, 1)).toBe(0);
    addStray(t);
    expect(t.combo).toBe(0); expect(accuracy(t, 12)).toBeCloseTo(11.8 / 12);
    addVerdict(t, 'miss'); expect(t.best).toBe(12);
    expect(multiplier(500)).toBe(3);
    expect(tendency([0.05, 0.05, 0.06, 0.04, 0.05, 0.05].map((offset, index) => ({ t: 0, pad: 0, index, offset, verdict: 'good' })))).toBeCloseTo(0.05);
  });
  it('does not reward mashing', () => {
    const r = rig('boom-clap');
    r.s.start();
    let n = 0;
    r.run(14, () => { if (n++ % 7 === 0) { r.s.hit(0); r.s.hit(3); } });
    expect(starsFor('play', r.s.tally, r.s.notes.length, 1)).toBe(0);
  });
});

describe('playing along', () => {
  it('counts in one bar, then a steady player gets every note perfect', () => {
    const r = rig('first-groove');
    r.s.start();
    r.run(16, robot(r));
    expect(r.clicks).toHaveLength(4);
    expect(r.events.finished).toHaveBeenCalledOnce();
    expect(r.s.state).toBe('done');
    expect(r.s.tally).toMatchObject({ perfect: r.s.notes.length, miss: 0, stray: 0 });
  });
  it.each(LESSONS.map((l) => [l.id]))('%s can be completed with three stars', (id) => {
    const r = rig(id);
    r.s.start();
    r.run(((getLesson(id)!.bars + 2) * r.s.barTicks) * r.s.secondsPerTick + 1, robot(r));
    expect(r.s.state).toBe('done');
    expect(starsFor('play', r.s.tally, r.s.notes.length, 1)).toBe(3);
    expect(r.played).toHaveLength((getLesson(id)!.backingParts ?? []).reduce((n, p) => n + p.notes.length, 0));
  });
  it('allows for output latency and calibration', () => {
    const late = rig('first-boom', {}, 0.2);
    late.s.start(); late.run(20, robot(late));
    expect(late.s.tally.perfect).toBe(late.s.notes.length);
    const cal = rig('groove-funk', { calibration: 0.1 });
    cal.s.start(); cal.run(30, robot(cal, 0.1));
    expect(cal.s.tally.perfect).toBe(cal.s.notes.length);
  });
  it('misses what is not played and calls late hits late', () => {
    const r = rig('first-boom'); r.s.start(); r.run(20);
    expect(r.s.tally.miss).toBe(r.s.notes.length);
    const l = rig('tune-elise'); l.s.start(); l.run(20, robot(l, 0.11));
    expect(l.s.tally.late).toBeGreaterThan(20);
  });
  it('schedules the backing at exact times', () => {
    const r = rig('first-boom'); r.s.start(); r.run(20, robot(r));
    const beat = 60 / 96;
    const kicks = r.played.filter((p) => p.instrumentId === 'kit:909' && p.note === 42).map((p) => p.time!);
    expect(kicks).toHaveLength(16);
    kicks.slice(1).forEach((t, i) => expect(t - kicks[i]).toBeCloseTo(beat, 5));
    expect(kicks[0] - r.clicks[0]).toBeCloseTo(4.5 * beat, 5);
  });
  it('plays at half speed, pauses, resumes and changes speed on the fly', () => {
    const r = rig('first-boom', { speed: 0.5 });
    r.s.start(); r.run(6);
    const at = r.s.position();
    r.s.pause(); r.run(3);
    expect(r.cancel).toHaveBeenCalled(); expect(r.s.position()).toBeCloseTo(at, 0);
    r.s.resume(); expect(Math.abs(r.s.position() - (at - 192))).toBeLessThan(10);
    r.run(1); const before = r.s.position(); r.s.setSpeed(1); expect(r.s.position()).toBeCloseTo(before, 0);
    r.run(1); expect(r.s.position() - before).toBeCloseTo(153.6, 0);
  });
});

describe('practice mode', () => {
  it('waits for the right pad, holding the backing too', () => {
    const r = rig('boom-clap', { mode: 'practice' });
    r.s.start(); r.run(5);
    expect(r.s.waitingAt).toBe(0); expect(r.s.position()).toBe(0); expect(r.played).toHaveLength(0);
    r.s.hit(3); expect(r.events.stray).toHaveBeenCalledWith(3); expect(r.s.waitingAt).toBe(0);
    r.s.hit(0); expect(r.s.waitingAt).toBeNull(); expect(r.played.length).toBeGreaterThan(0);
    r.run(5); expect(r.s.waitingAt).toBe(96);
    expect(Math.max(...r.played.map((p) => p.time!))).toBeLessThan(r.time());
  });
  it('needs every pad of a chordal hit, and finishes', () => {
    const r = rig('groove-rock', { mode: 'practice' });
    r.s.start(); r.run(3);
    expect(r.s.upcoming().map((n) => n.pad)).toEqual([0, 13]);
    r.s.hit(13); expect(r.s.waitingAt).toBe(0); r.s.hit(0); expect(r.s.waitingAt).toBeNull();
    r.run(60, () => { if (r.s.waitingAt !== null) for (const n of r.s.upcoming()) r.s.hit(n.pad); });
    expect(r.events.finished).toHaveBeenCalledOnce();
    expect(starsFor('practice', r.s.tally, r.s.notes.length, 1)).toBe(2);
  });
});

describe('watch and loop', () => {
  it('shows and sounds every note once', () => {
    const r = rig('tune-mary', { mode: 'watch', backing: 0 });
    r.s.start(); r.s.hit(0); r.run(30);
    expect(r.events.shown).toHaveBeenCalledTimes(26); expect(r.played).toHaveLength(26); expect(r.events.finished).toHaveBeenCalled();
    expect(r.s.tally.stray).toBe(0);
  });
  it('repeats only the chosen bars', () => {
    const r = rig('tune-mary', { loop: { from: 1, to: 2 } });
    r.s.start(); r.run(20);
    expect(r.events.looped.mock.calls.length).toBeGreaterThanOrEqual(3); expect(r.events.finished).not.toHaveBeenCalled();
    for (const [n] of r.events.judged.mock.calls) { expect(n.t).toBeGreaterThanOrEqual(384); expect(n.t).toBeLessThan(768); }
  });
});

describe('progress', () => {
  beforeEach(() => { localStorage.clear(); useLearn.setState(parseProgress(null)); });
  it('keeps the best result and survives a reload', () => {
    expect(useLearn.getState().record('first-boom', 2, 900)).toEqual({ newBest: false, moreStars: true });
    expect(useLearn.getState().record('first-boom', 1, 1200)).toEqual({ newBest: true, moreStars: false });
    expect(parseProgress(localStorage.getItem('starjam.learn.v1')).lessons['first-boom']).toEqual({ stars: 2, best: 1200, plays: 2 });
    expect(suggested(useLearn.getState().lessons).id).toBe('boom-clap');
  });
  it('ignores damaged storage', () => {
    expect(parseProgress('nope').lessons).toEqual({});
    expect(parseProgress('null').prefs.backing).toBe(1);
    expect(parseProgress('{"lessons":{"first-boom":{"stars":99,"best":"x"},"evil":{}},"prefs":{"calibration":9}}')).toMatchObject({ lessons: { 'first-boom': { stars: 3, best: 0 } }, prefs: { calibration: 0.3 } });
  });
});
