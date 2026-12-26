import { describe, expect, it } from 'vitest';
import type { TriggerOptions } from '../types';
import { MusicPlayer } from './music';
import type { Song } from './types';

const song = (id: string, beats = 4, bpm = 120): Song => ({ bpm, beats, parts: [{ id, instrumentId: id, volume: 1, notes: Array.from({ length: beats }, (_, i) => ({ id: String(i), t: i * 96, d: 48, n: 60 + i, v: 1 })) }] });
function rig(latency = 0) {
  let now = 10, sent: TriggerOptions[] = [];
  const m = new MusicPlayer({ now: () => now, latency: () => latency, trigger: (o) => { sent.push(o); }, click: () => {}, cancel: () => { sent = sent.filter((s) => (s.time ?? 0) <= now); } });
  return { m, run(seconds: number) { for (let t = 0; t < seconds - 1e-9; t += 0.01) { now += 0.01; m.pump(); m.tick(); } }, times: (id: string) => sent.filter((s) => s.instrumentId === id).map((s) => +(s.time! - 10).toFixed(3)), now: () => now };
}
describe('arcade music', () => {
  it('plays every note once, looping without a gap', () => {
    const r = rig(); r.m.play(song('a')); r.run(3.9);
    expect(r.times('a').slice(0, 8)).toEqual([0.09, 0.59, 1.09, 1.59, 2.09, 2.59, 3.09, 3.59]);
    expect(r.m.beat).toBeCloseTo((3.9 - 0.09) * 2, 1);
  });
  it('tells the heard beat, allowing for latency and late reports', () => {
    const r = rig(0.1); r.m.play(song('a')); r.run(1.19);
    expect(r.m.beat).toBeCloseTo(2, 2);
    expect(r.m.error(0.05, 2)).toBeCloseTo(-0.05, 3);
  });
  it('queues at the next bar and keeps counting', () => {
    const r = rig(); r.m.play(song('a', 16)); r.run(1); r.m.queue(song('b', 4, 60)); r.run(3);
    expect(r.times('a')).toHaveLength(4);
    expect(r.times('b')[0]).toBeCloseTo(2.09, 2); expect(r.times('b')[1]).toBeCloseTo(3.09, 2);
    expect(r.m.bpm).toBeCloseTo(60); expect(r.m.songBeat).toBeCloseTo(1.91, 1);
  });
  it('pauses and resumes at the same beat', () => {
    const r = rig(); r.m.play(song('a', 8)); r.run(1.2); const b = r.m.beat;
    r.m.pause(); r.run(5); expect(r.m.beat).toBe(b);
    r.m.resume(); r.run(0.09); expect(r.m.beat).toBeCloseTo(b, 1);
  });
  it('changes speed without a jump', () => {
    const r = rig(); r.m.play(song('a', 64)); r.run(1.09); const b = r.m.beat;
    r.m.setRate(2); expect(r.m.beat).toBeCloseTo(b, 2); r.run(1); expect(r.m.beat).toBeCloseTo(b + 4, 1);
  });
  it('ends once and calls back once', () => {
    const r = rig(); let ends = 0; const beats: number[] = [];
    r.m.onBeat((n) => beats.push(n)); r.m.play(song('a'), { loop: false, countIn: 2, onEnd: () => { ends++; } }); r.run(6);
    expect(ends).toBe(1); expect(r.m.playing).toBe(false); expect(beats).toEqual([-2, -1, 0, 1, 2, 3]);
  });
});
