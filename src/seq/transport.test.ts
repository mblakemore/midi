import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TriggerOptions } from '../types';

const fake = vi.hoisted(() => ({ time: 0, ready: true, calls: [] as { o: TriggerOptions; released: number | null; cancelled: boolean }[], clicks: [] as { time: number; accent: boolean }[] }));
vi.mock('../audio/engine', () => ({
  engine: {
    ctx: null, get ready() { return fake.ready; }, async init() { fake.ready = true; }, now: () => fake.time, async preload() {}, stopAll() {}, fxDown() {}, fxUp() {}, setLive() {}, analyser: null, level: () => 0, stream: () => null,
    trigger(o: TriggerOptions) { const call = { o, released: null as number | null, cancelled: false }; fake.calls.push(call); return { id: 1, release(t = fake.time) { call.released = t; }, stop() {} }; },
    cancelScheduled() { for (const c of fake.calls) if ((c.o.time ?? 0) > fake.time) c.cancelled = true; fake.clicks = fake.clicks.filter((c) => c.time <= fake.time); },
    click(time: number, accent: boolean) { fake.clicks.push({ time, accent }); },
  },
}));

import { bus } from '../bus';
import { createProject, DEFAULT_SETTINGS } from '../defaults';
import { DEMOS } from '../music/demos';
import { getState } from '../store';
import type { NoteEvent, Project } from '../types';
import { flattenProject } from './flatten';
import { recorder, transport } from './transport';

/** Advance the audio clock and the page timers together. */
function run(seconds: number, step = 0.01) {
  for (let i = 0; i < Math.round(seconds / step); i++) { fake.time += step; vi.advanceTimersByTime(step * 1000); }
}
const heard = () => fake.calls.filter((c) => !c.cancelled).map((c) => c.o).sort((a, b) => (a.time as number) - (b.time as number));
const hit = (t: number, extra: Partial<NoteEvent> = {}): NoteEvent => ({ id: 'h' + t + (extra.n ?? ''), t, d: 24, n: 36, v: 0.8, ...extra });
const kick: TriggerOptions = { instrumentId: 'kit:808', note: 36, velocity: 0.9 };
const LEAD_IN = 0.06;
const start = () => fake.calls[0].o.time as number;

let p: Project;
/** 120 bpm: a bar lasts 2 s, a sixteenth 125 ms. */
function load(change: (p: Project) => void = () => {}) {
  p = createProject();
  p.bpm = 120;
  change(p);
  getState().loadProject(p);
}
const notes = (track: string, pattern = 0) => getState().project.patterns[pattern].notes[track] ?? [];

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(fake, { time: 10, ready: true, calls: [], clicks: [] });
  load();
  getState().set({ trackId: 'trk_drums' });
  getState().setSettings({ ...DEFAULT_SETTINGS, metronome: false, countIn: 0 });
});
afterEach(() => { transport.stop(); vi.useRealTimers(); });

describe('playback', () => {
  it('plays exactly what flatten describes, for a whole song with swing, probability and backing', () => {
    const song = DEMOS[1].build();
    song.song = song.song.slice(0, 3);
    song.backing.id = 'dusty-sunday';
    for (const pattern of song.patterns) for (const lane of Object.values(pattern.notes)) lane.forEach((e, i) => { if (i % 3 === 0) e.p = 0.5; });
    getState().loadProject(song);
    getState().set({ songMode: true });
    const want = flattenProject(song, { mode: 'song' });
    transport.play();
    const t0 = fake.time + LEAD_IN;
    run(want.duration - 0.2);
    const key = (o: TriggerOptions, zero: number) => [((o.time as number) - zero).toFixed(5), (o.duration as number).toFixed(5), o.trackId, o.instrumentId, o.note, o.velocity].join(' ');
    const live = heard().filter((o) => (o.time as number) - t0 < want.duration - 0.25).map((o) => key(o, t0)).sort();
    const offline = want.notes.filter((o) => o.time < want.duration - 0.25).map((o) => key(o, 0)).sort();
    expect(live.length).toBeGreaterThan(200);
    expect(live).toEqual(offline);
  });
  it('schedules ahead, never late', () => {
    load((x) => { x.patterns[0].notes.trk_drums = [0, 96, 192, 288].map((t) => hit(t)); });
    const margins: number[] = [], push = fake.calls.push.bind(fake.calls);
    fake.calls.push = (c) => { margins.push((c.o.time as number) - fake.time); return push(c); };
    transport.play();
    run(6);
    expect(margins.length).toBeGreaterThan(10);
    expect(Math.min(...margins)).toBeGreaterThan(0.03);
    expect(Math.max(...margins)).toBeLessThan(0.3);
  });
  it('changes tempo without a jump', () => {
    load((x) => { x.patterns[0].notes.trk_drums = [0, 96, 192, 288].map((t) => hit(t)); });
    transport.play();
    run(1.1);
    const before = transport.position().tick;
    getState().edit((x) => { x.bpm = 60; });
    run(0.01);
    expect(transport.position().tick - before).toBeLessThan(3);
    run(8);
    const gaps = heard().map((o) => o.time as number).map((t, i, all) => t - all[i - 1]).slice(1);
    expect(gaps[0]).toBeCloseTo(0.5, 5);
    expect(gaps.at(-1)).toBeCloseTo(1, 5);
    for (const g of gaps) { expect(g).toBeGreaterThan(0.499); expect(g).toBeLessThan(1.001); }
  });
  it('hears edits on the way', () => {
    transport.play();
    run(1);
    getState().editPattern(p.patterns[0].id, (x) => { x.notes.trk_drums = [hit(288)]; });
    run(1);
    expect(heard()).toHaveLength(1);
  });
  it('respects mute and solo', () => {
    load((x) => { x.patterns[0].notes = { trk_drums: [hit(0)], trk_bass: [hit(0, { n: 40 })] }; });
    getState().editTrack('trk_bass', { solo: true });
    transport.play();
    run(0.5);
    expect(heard().map((o) => o.trackId)).toEqual(['trk_bass']);
  });
  it('switches pattern on the next bar, even when asked just before it', () => {
    load((x) => {
      x.patterns[0].notes.trk_drums = [0, 96, 192, 288].map((t) => hit(t));
      x.patterns.push({ id: 'b', name: 'B', bars: 1, color: '#fff', notes: { trk_drums: [0, 96, 192, 288].map((t) => hit(t, { n: 38 })) } });
    });
    getState().setSettings({ metronome: true });
    transport.play();
    run(LEAD_IN + 1.97);
    transport.launchPattern('b');
    expect(transport.queuedPatternId).toBe('b');
    run(1.5);
    const list = heard();
    expect(list.map((o) => o.note)).toEqual([36, 36, 36, 36, 38, 38, 38, 38].slice(0, list.length));
    expect((list[4].time as number) - start()).toBeCloseTo(2, 5);
    fake.clicks.forEach((c, i) => { expect(c.time - start()).toBeCloseTo(i * 0.5, 5); expect(c.accent).toBe(i % 4 === 0); });
    expect(transport.queuedPatternId).toBeNull();
    expect(getState().patternId).toBe('b');
    expect(transport.position().patternId).toBe('b');
  });
  it('launches at once when stopped', () => {
    load((x) => { x.patterns.push({ id: 'b', name: 'B', bars: 1, color: '#fff', notes: {} }); });
    transport.launchPattern('b');
    expect(getState().patternId).toBe('b');
    transport.launchPattern('missing');
    expect(getState().patternId).toBe('b');
  });
  it('fires steps and beats with the sound and keeps the store in step', () => {
    const steps: { step: number; at: number }[] = [], offs = [bus.on('step', (e) => steps.push({ step: e.step, at: fake.time }))];
    transport.play();
    expect(getState().playing).toBe(true);
    const t0 = fake.time + LEAD_IN;
    run(2.5);
    steps.forEach((s, i) => { expect(s.step).toBe(i % 16); expect(Math.abs(s.at - (t0 + i * 0.125))).toBeLessThan(0.021); });
    expect(steps.length).toBeGreaterThan(18);
    transport.stop();
    expect(getState().playing).toBe(false);
    const n = steps.length;
    run(1);
    expect(steps).toHaveLength(n);
    offs.forEach((off) => off());
  });
  it('lets go of long notes on stop', () => {
    load((x) => { x.patterns[0].notes.trk_bass = [hit(0, { d: 384 })]; });
    transport.play();
    run(0.5);
    transport.stop();
    expect(fake.calls[0].released).toBeCloseTo(fake.time);
  });
  it('survives a stall without playing everything at once', () => {
    load((x) => { x.patterns[0].notes.trk_drums = Array.from({ length: 16 }, (_, i) => hit(i * 24)); });
    transport.play();
    run(1);
    fake.time += 0.6;
    run(1);
    const late = heard().filter((o) => (o.time as number) > 11.05 && (o.time as number) < 11.55);
    expect(late.length).toBeLessThanOrEqual(1);
    fake.time += 30;
    const before = fake.calls.length;
    run(0.2);
    expect(fake.calls.length - before).toBeLessThan(6);
  });
  it('gives the time to the next grid line', () => {
    transport.play();
    run(LEAD_IN + 0.2);
    expect(transport.nextGridTime(24)).toBeCloseTo(0.05, 5);
    expect(transport.nextGridTime(96)).toBeCloseTo(0.3, 5);
    transport.stop();
    for (let i = 0; i < 50; i++) { fake.time += 0.0137; const t = transport.nextGridTime(24); expect(t).toBeGreaterThan(0); expect(t).toBeLessThanOrEqual(0.1261); }
  });
  it('taps a tempo', () => {
    for (let i = 0; i < 5; i++) { transport.tap(); vi.advanceTimersByTime(600); }
    expect(getState().project.bpm).toBe(100);
  });
  it('stops when another project is opened', () => { transport.play(); run(0.3); load(); expect(getState().playing).toBe(false); });
});

describe('recording', () => {
  it('counts in, then records in time', () => {
    getState().setSettings({ countIn: 1 });
    transport.toggleRecord();
    expect(getState()).toMatchObject({ playing: true, recording: true });
    run(LEAD_IN + 2);
    expect(fake.clicks.map((c) => c.accent)).toEqual([true, false, false, false]);
    run(0.51);
    const off = recorder.noteOn(kick);
    run(0.25);
    off();
    expect(notes('trk_drums')).toMatchObject([{ t: 96, n: 36 }]);
    expect(notes('trk_drums')[0].d).toBeGreaterThan(40);
    expect(notes('trk_drums')[0].d).toBeLessThan(56);
  });
  it('catches an eager first note but not warming up', () => {
    getState().setSettings({ countIn: 1 });
    transport.toggleRecord();
    run(1);
    recorder.noteOn(kick)();
    run(LEAD_IN + 0.95);
    recorder.noteOn({ ...kick, note: 38 })();
    run(0.5);
    expect(notes('trk_drums')).toMatchObject([{ t: 0, n: 38 }]);
  });
  it('does not repeat a note it just heard, then plays it on the next pass', () => {
    transport.toggleRecord();
    run(LEAD_IN + 0.46);
    recorder.noteOn(kick)(); // early: snaps forward to beat 2
    run(1.4);
    expect(heard()).toHaveLength(0);
    expect(notes('trk_drums')[0].t).toBe(96);
    run(1);
    expect(heard()).toHaveLength(1);
    expect((heard()[0].time as number) - 10 - LEAD_IN).toBeCloseTo(2.5, 5);
  });
  it('wraps a note played just before the loop point to its start, and held notes keep their length', () => {
    transport.toggleRecord();
    run(LEAD_IN + 1.96);
    const off = recorder.noteOn(kick);
    run(0.54);
    off();
    expect(notes('trk_drums')).toMatchObject([{ t: 0 }]);
    expect(notes('trk_drums')[0].d).toBeGreaterThan(95);
    run(0.9);
    const long = recorder.noteOn({ ...kick, note: 40 });
    run(5);
    long();
    expect(notes('trk_drums').find((e) => e.n === 40)?.d).toBe(384);
  });
  it('sends matching sounds to the armed track and everything else to the pads lane with its settings', () => {
    transport.toggleRecord();
    run(LEAD_IN + 0.01);
    recorder.noteOn({ instrumentId: 'fx:quack', note: 60, velocity: 0.7, pitch: 5, reverse: true, gain: 1, pan: 0 })();
    recorder.noteOn(kick)();
    getState().set({ trackId: 'trk_bass' });
    recorder.noteOn({ instrumentId: 'synth:sub-bass', note: 40, velocity: 0.7 })();
    recorder.noteOn({ ...kick, trackId: 'preview' })();
    expect(notes('trk_pads')).toMatchObject([{ i: 'fx:quack', n: 60, x: { pitch: 5, reverse: true } }]);
    expect(notes('trk_pads')[0].x).not.toHaveProperty('gain');
    expect(notes('trk_drums')).toHaveLength(1);
    expect(notes('trk_bass')).toHaveLength(1);
  });
  it('makes one undo step per take', () => {
    const steps = getState().past.length;
    transport.toggleRecord();
    run(LEAD_IN);
    for (let i = 0; i < 6; i++) { recorder.noteOn({ ...kick, note: 36 + i })(); run(0.9); }
    transport.toggleRecord();
    expect(getState()).toMatchObject({ playing: true, recording: false });
    expect(notes('trk_drums').length).toBe(6);
    expect(getState().past.length).toBe(steps + 1);
    getState().undo();
    expect(notes('trk_drums')).toHaveLength(0);
    transport.toggleRecord();
    recorder.noteOn(kick)();
    expect(getState().past.length).toBe(steps + 1);
  });
  it('replaces the part when overdub is off', () => {
    load((x) => { x.patterns[0].notes = { trk_drums: [hit(0), hit(48)], trk_bass: [hit(0)] }; });
    getState().setSettings({ overdub: false });
    transport.toggleRecord();
    run(LEAD_IN + 0.5);
    recorder.noteOn({ ...kick, note: 38 })();
    run(0.5);
    recorder.noteOn({ ...kick, note: 39 })();
    expect(notes('trk_drums').map((e) => e.n)).toEqual([38, 39]);
    expect(notes('trk_bass')).toHaveLength(1);
  });
  it('keeps free timing when quantise is off', () => {
    getState().setSettings({ quantize: 'off' });
    transport.toggleRecord();
    run(LEAD_IN + 0.33);
    recorder.noteOn(kick)();
    expect(Math.abs(notes('trk_drums')[0].t - 63.4)).toBeLessThan(1);
  });
  it('records into the pattern that is playing in a song', () => {
    load((x) => { x.patterns.push({ id: 'b', name: 'B', bars: 1, color: '#fff', notes: {} }); x.song = [{ id: '1', patternId: x.patterns[0].id, repeats: 1 }, { id: '2', patternId: 'b', repeats: 1 }]; });
    getState().set({ songMode: true });
    transport.toggleRecord();
    run(LEAD_IN + 2.5);
    recorder.noteOn(kick)();
    expect(notes('trk_drums', 1)).toMatchObject([{ t: 96 }]);
    expect(transport.position()).toMatchObject({ patternId: 'b', songIndex: 1 });
  });
});

describe('Catch that!', () => {
  const play = (gaps: number[], first: Partial<TriggerOptions> = {}) => gaps.forEach((g) => { const off = recorder.noteOn({ ...kick, ...first }); run(0.05); off(); run(g - 0.05); });
  const caught = () => { const id = recorder.catchThat(); return getState().project.patterns.find((x) => x.id === id); };
  it('has nothing to give when nothing was played', () => expect(recorder.catchThat()).toBeNull());
  it('works while stopped, from the first hit', () => {
    play([0.5, 0.5, 0.5, 0.5]);
    const x = caught();
    expect(x?.bars).toBe(1);
    expect(x?.notes.trk_drums.map((e) => e.t)).toEqual([0, 96, 192, 288]);
    expect(recorder.catchThat()).toBeNull();
  });
  it('treats a final downbeat as the loop point', () => {
    play([0.5, 0.5, 0.5, 0.5, 0.5]);
    expect(caught()).toMatchObject({ bars: 1 });
  });
  it('rounds up to a loopable length and drops older noodling', () => {
    play([0.3, 0.3]);
    run(6);
    play(Array<number>(10).fill(0.5), { note: 38 });
    const x = caught();
    expect(x?.bars).toBe(4);
    expect(x?.notes.trk_drums.every((e) => e.n === 38)).toBe(true);
    expect(x?.notes.trk_drums).toHaveLength(10);
  });
  it('keeps at most the last eight bars', () => {
    play(Array<number>(44).fill(0.5));
    const x = caught();
    expect(x?.bars).toBe(8);
    expect(Math.max(...(x?.notes.trk_drums ?? []).map((e) => e.t))).toBeLessThan(8 * 384);
  });
  it('lines up with the bar when playing along', () => {
    transport.play();
    run(LEAD_IN + 2.5);
    play([0.5, 0.5]);
    transport.stop();
    const x = caught();
    expect(x?.bars).toBe(1);
    expect(x?.notes.trk_drums.map((e) => e.t)).toEqual([96, 192]);
  });
});
