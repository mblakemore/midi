import { describe, expect, it } from 'vitest';
import { createProject } from '../defaults';
import { DEMOS } from '../music/demos';
import { BACKING_TRACKS } from '../music/backing';
import { type NoteEvent, type Project } from '../types';
import { arrange, flattenProject, tickToSeconds, unwarpTick, warpTick } from './flatten';
import { projectToMidi } from './midifile';

const n = (t: number, extra: Partial<NoteEvent> = {}): NoteEvent => ({ id: 'n' + t + (extra.n ?? ''), t, d: 24, n: 36, v: 0.8, ...extra });
function simple(notes: NoteEvent[], change: Partial<Project> = {}): Project {
  const p = createProject();
  p.patterns[0].notes = { trk_drums: notes };
  return Object.assign(p, change);
}

describe('swing', () => {
  it('delays off sixteenths and leaves eighths alone', () => {
    expect([0, 24, 48, 72, 96].map((t) => warpTick(t, 1))).toEqual([0, 36, 48, 84, 96]);
    expect(warpTick(24, 2 / 3)).toBeCloseTo(32);
    expect(tickToSeconds(24, 120, 0)).toBeCloseTo(0.125);
    expect(tickToSeconds(24, 120, 1)).toBeCloseTo(0.1875);
  });
  it('is increasing and reversible, also before zero', () => {
    for (const s of [0, 0.3, 0.66, 1]) {
      let last = -Infinity;
      for (let t = -100; t < 500; t += 0.5) { const w = warpTick(t, s); expect(w).toBeGreaterThan(last); last = w; expect(unwarpTick(w, s)).toBeCloseTo(t, 8); }
    }
  });
});

describe('flatten', () => {
  it('places notes, lengths and overrides in seconds', () => {
    const p = simple([n(96, { x: { pitch: 3, pan: -0.5, reverse: true } }), n(0)], { bpm: 120 });
    const { notes, duration } = flattenProject(p, { mode: 'pattern', patternId: p.patterns[0].id });
    expect(duration).toBeCloseTo(2);
    expect(notes.map((x) => x.time)).toEqual([0, 0.5]);
    expect(notes[1]).toMatchObject({ instrumentId: 'kit:808', trackId: 'trk_drums', note: 36, velocity: 0.8, pitch: 3, pan: -0.5, reverse: true, duration: 0.125 });
    expect('id' in notes[0]).toBe(false);
  });
  it('loops a pattern and ignores notes beyond a shortened one', () => {
    const p = simple([n(0), n(400)]);
    expect(flattenProject(p, { mode: 'pattern', loops: 3 }).notes).toHaveLength(3);
    p.patterns[0].bars = 2;
    expect(flattenProject(p, { mode: 'pattern', loops: 3 }).notes).toHaveLength(6);
  });
  it('follows the arrangement, skipping broken slots', () => {
    const p = simple([n(0)]);
    p.patterns.push({ id: 'b', name: 'B', bars: 2, color: '#fff', notes: {} });
    p.song = [{ id: '1', patternId: p.patterns[0].id, repeats: 2 }, { id: '2', patternId: 'gone', repeats: 4 }, { id: '3', patternId: 'b', repeats: 1 }];
    expect(arrange(p, { mode: 'song' }).map((x) => [x.patternId, x.songIndex, x.start])).toEqual([[p.patterns[0].id, 0, 0], [p.patterns[0].id, 0, 384], ['b', 2, 768]]);
    p.song = [];
    expect(arrange(p, { mode: 'song' })).toHaveLength(1);
  });
  it('rolls probability per pass, repeatably and at the right rate', () => {
    const p = simple([n(0, { p: 0.3 }), n(24, { p: 0 }), n(48, { p: 1 })]);
    const run = () => flattenProject(p, { mode: 'pattern', loops: 2000 }).notes.map((x) => x.time);
    const times = run();
    expect(run()).toEqual(times);
    expect((times.length - 2000) / 2000).toBeGreaterThan(0.26);
    expect((times.length - 2000) / 2000).toBeLessThan(0.34);
  });
  it('loops the backing underneath, without muted parts, in key', () => {
    const p = simple([]), b = BACKING_TRACKS[0], drums = b.parts[0];
    p.key = b.key; p.scale = b.scale; p.backing.id = b.id;
    p.backing.mutedParts = b.parts.slice(1).map((x) => x.id);
    expect(flattenProject(p, { mode: 'pattern', loops: b.bars * 2 }).notes).toHaveLength(drums.notes.length * 2);
    expect(flattenProject(p, { mode: 'pattern', loops: 8, includeBacking: false }).notes).toHaveLength(0);
    p.backing.mutedParts = [drums.id];
    const home = flattenProject(p, { mode: 'pattern', loops: 8 }).notes;
    p.key = (b.key + 2) % 12;
    const moved = flattenProject(p, { mode: 'pattern', loops: 8 }).notes;
    expect(moved.map((x) => x.note - 2)).toEqual(home.map((x) => x.note));
    expect(home.every((x) => x.trackId === 'backing')).toBe(true);
  });
});

/** Minimal independent reader, to check the writer against the format rather than against itself. */
function readMidi(b: Uint8Array) {
  let i = 0;
  const str = (k: number) => String.fromCharCode(...b.slice(i, (i += k)));
  const num = (k: number) => { let v = 0; while (k--) v = v * 256 + b[i++]; return v; };
  const vlq = () => { let v = 0, c; do { c = b[i++]; v = v * 128 + (c & 127); } while (c & 128); return v; };
  expect(str(4)).toBe('MThd'); expect(num(4)).toBe(6);
  const format = num(2), count = num(2), division = num(2), tracks: { tick: number; status: number; data: number[] }[][] = [];
  for (let t = 0; t < count; t++) {
    expect(str(4)).toBe('MTrk');
    const len = num(4), end = i + len, events: { tick: number; status: number; data: number[] }[] = [];
    let tick = 0;
    while (i < end) {
      tick += vlq();
      const status = b[i++];
      expect(status).toBeGreaterThanOrEqual(0x80);
      if (status === 0xff) { const type = b[i++], l = vlq(); events.push({ tick, status, data: [type, ...b.slice(i, (i += l))] }); } else { const l = status >> 4 === 0xc ? 1 : 2; events.push({ tick, status, data: [...b.slice(i, (i += l))] }); }
    }
    expect(i).toBe(end);
    expect(events[events.length - 1].data[0]).toBe(0x2f);
    tracks.push(events);
  }
  expect(i).toBe(b.length);
  return { format, division, tracks };
}

describe('MIDI file', () => {
  it('writes exact header and tempo bytes', () => {
    const p = simple([n(0)], { bpm: 120, name: 'Hi' }), bytes = projectToMidi(p, { mode: 'pattern' });
    expect([...bytes.slice(0, 14)]).toEqual([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 2, 0, 96]);
    expect([...bytes.slice(22, 34)]).toEqual([0, 0xff, 3, 2, 0x48, 0x69, 0, 0xff, 0x51, 3, 7, 0xa1]);
  });
  it('puts drums on channel 10, swings, and never overlaps a key', () => {
    const p = simple([n(0, { d: 200 }), n(24), n(48, { n: 50 })], { swing: 1 });
    p.patterns[0].notes.trk_bass = [n(0, { n: 40, d: 96 })];
    const m = readMidi(projectToMidi(p, { mode: 'pattern' }));
    expect([m.format, m.division, m.tracks.length]).toEqual([1, 96, 3]);
    const notes = (t: number) => m.tracks[t].filter((e) => e.status < 0xa0).map((e) => [e.tick, e.status, e.data[0]]);
    expect(notes(1)).toEqual([[0, 0x99, 36], [36, 0x89, 36], [36, 0x99, 36], [48, 0x89, 36], [48, 0x99, 56], [84, 0x89, 56]]);
    expect(notes(2).map((e) => e[1])).toEqual([0x90, 0x80]);
  });
  it('writes every demo as a valid file with balanced notes', () => {
    for (const d of DEMOS) {
      const p = d.build();
      p.backing.id = BACKING_TRACKS[1].id;
      const m = readMidi(projectToMidi(p, { mode: 'song' })), down = new Map<string, number>();
      for (const [t, track] of m.tracks.entries()) for (const e of track) {
        const key = t + ':' + (e.status & 15) + ':' + e.data[0], had = down.get(key) ?? 0;
        if (e.status >> 4 === 9) { expect(had, d.id + key).toBe(0); down.set(key, 1); } else if (e.status >> 4 === 8) { expect(had).toBe(1); down.set(key, 0); }
      }
      expect([...down.values()].every((v) => v === 0)).toBe(true);
      expect(m.tracks.length).toBeGreaterThan(8);
    }
  });
});
