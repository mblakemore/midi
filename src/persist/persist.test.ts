import 'fake-indexeddb/auto';
import { deflateSync, strToU8 } from 'fflate';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createProject, makePad, makePattern } from '../defaults';
import { DEMOS } from '../music/demos';
import { useStore } from '../store';
import type { Project } from '../types';
import { db } from './db';
import { base64ToBytes, bytesToBase64, exportProjectFile, importProjectFile, readShareLink, SHARE_PREFIX, shareLink } from './files';
import * as persist from './projects';
import { cleanSampleData, collectUnusedSamples, loadSample, saveSample } from './samples';
import { migrate } from './validate';

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const loose = (p: Project) => clone(p) as unknown as Record<string, any>;
const hash = (url: string) => url.slice(url.indexOf('#'));
const b64url = (b: Uint8Array) => bytesToBase64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const busy = () => {
  const p = createProject('Busy');
  p.patterns[0].notes[p.tracks[0].id] = Array.from({ length: 64 }, (_, i) => ({ id: 'n' + i, t: i * 6, d: 6, n: 36 + (i % 16), v: 0.5 + (i % 5) / 10, ...(i % 7 === 0 && { p: 0.5, i: 'fx:quack', x: { pitch: 2, reverse: true } }) }));
  return p;
};

describe('migrate', () => {
  it('leaves a valid project unchanged', () => {
    const p = busy();
    p.pads[3].action = { type: 'pattern', patternId: p.patterns[0].id };
    p.pads[4].action = { type: 'chord', instrumentId: 'synth:choir', root: 60, quality: 'min7', inversion: 1, strumMs: 30 };
    p.controls['K1:0'] = { type: 'param', param: 'track.pan', trackId: p.tracks[1].id };
    expect(migrate(clone(p))).toEqual(clone(p));
  });
  it('loses nothing from the demo projects', () => {
    for (const d of DEMOS) { const p = clone(d.build()); expect(migrate(clone(p))).toEqual(p); }
  });
  it('rejects things that are not projects, with readable messages', () => {
    for (const v of [null, undefined, 3, 'x', [], {}, { schemaVersion: '1' }, { schemaVersion: 0 }, { schemaVersion: 1.5 }]) expect(() => migrate(v)).toThrow(/not a StarJam project/);
    expect(() => migrate({ ...createProject(), schemaVersion: 99 })).toThrow(/newer StarJam/);
    expect(() => migrate({ schemaVersion: 1 })).toThrow(/damaged/);
    expect(() => migrate({ ...createProject(), tracks: Array(65).fill({}) })).toThrow(/too many tracks/);
    const p = loose(createProject());
    p.patterns[0].notes.trk_drums = Array(100_001).fill({ t: 0, d: 1, n: 36, v: 1 });
    expect(() => migrate(p)).toThrow(/too many notes/);
  });
  it('clamps numbers, replaces bad enums and drops unknown keys', () => {
    const p = loose(createProject());
    Object.assign(p, { bpm: 1e9, swing: -4, key: 40, scale: 'evil', name: 'a\x00b' + String.fromCodePoint(0x202e) + '<b>', extra: 1 });
    p.master.delayFeedback = 5; p.master.volume = 'loud';
    p.tracks[0].volume = Infinity; p.tracks[0].color = 'url(https://evil.example/x)'; p.tracks[0].instrumentId = 'javascript:1';
    p.pads = [{ action: { type: 'sound', instrumentId: '../x' }, color: 'red' }];
    const m = migrate(p);
    expect(m).toMatchObject({ bpm: 300, swing: 0, key: 11, scale: 'minorPentatonic', name: 'a b <b>' });
    expect(m).not.toHaveProperty('extra');
    expect(m.master).toMatchObject({ delayFeedback: 0.95, volume: 0.85 });
    expect(m.tracks[0]).toMatchObject({ volume: 0.8, color: '#9b5cff', instrumentId: 'kit:808' });
    expect(m.pads).toHaveLength(48);
    expect(m.pads[0].action).toEqual({ type: 'none' });
  });
  it('drops impossible notes and dangling references', () => {
    const p = loose(createProject());
    p.patterns[0].notes = { trk_drums: [{ t: -1, d: 1, n: 36, v: 1 }, { t: NaN, d: 1, n: 36, v: 1 }, { t: 9e9, d: 1, n: 36, v: 1 }, null, { t: 24, d: 1e9, n: 400, v: 7 }], ghost: [{ t: 0, d: 1, n: 1, v: 1 }] };
    p.song = [{ patternId: 'nope', repeats: 2 }, { patternId: p.patterns[0].id, repeats: 1e6 }];
    p.pads[0].action = { type: 'pattern', patternId: 'nope' };
    const m = migrate(p);
    expect(Object.keys(m.patterns[0].notes)).toEqual(['trk_drums']);
    expect(m.patterns[0].notes.trk_drums).toHaveLength(1);
    expect(m.patterns[0].notes.trk_drums[0]).toMatchObject({ t: 24, d: 3072, n: 127, v: 1 });
    expect(m.song.map((s) => s.repeats)).toEqual([99]);
    expect(m.pads[0].action).toEqual({ type: 'none' });
  });
  it('is safe against prototype tricks and duplicate ids', () => {
    const text = JSON.stringify(createProject()).replace('"trk_bass"', '"__proto__"').replace('"notes":{}', '"notes":{"__proto__":[{"t":0,"d":1,"n":40,"v":1}]}');
    const m = migrate(JSON.parse(text));
    expect(({} as Record<string, unknown>)[0]).toBeUndefined();
    expect(m.tracks[1].id).toMatch(/^trk_/);
    expect(m.patterns[0].notes[m.tracks[1].id]).toHaveLength(1);
    const p = loose(createProject());
    p.tracks[1].id = p.tracks[0].id; p.patterns.push(p.patterns[0]);
    const d = migrate(p);
    expect(new Set(d.tracks.map((t) => t.id)).size).toBe(5);
    expect(d.patterns[0].id).not.toBe(d.patterns[1].id);
  });
});

describe('share links', () => {
  it('round-trips music, drops recordings and gets a new id', () => {
    const p = busy();
    p.samples = [{ id: 'sample:a', name: 'me', emoji: '🎤', color: '#ffffff', duration: 1, createdAt: 1 }];
    const url = shareLink(p), back = readShareLink(hash(url))!;
    expect(url).toMatch(/#share=[\w-]+$/);
    expect(back.id).not.toBe(p.id);
    expect(back.samples).toEqual([]);
    const strip = (x: Project) => x.patterns[0].notes.trk_drums.map(({ id: _, ...n }) => n);
    expect(strip(back)).toEqual(strip(p));
    expect(back.pads).toEqual(clone(p.pads));
  });
  it('ignores other hashes and refuses damaged or hostile ones', () => {
    expect(readShareLink('#play')).toBeNull();
    expect(() => readShareLink(SHARE_PREFIX)).toThrow(/damaged/);
    expect(() => readShareLink(SHARE_PREFIX + '!!!')).toThrow(/damaged/);
    expect(() => readShareLink(hash(shareLink(busy())).slice(0, -40))).toThrow(/damaged/);
    expect(() => readShareLink(SHARE_PREFIX + b64url(deflateSync(strToU8('[1,2]'))))).toThrow(/not a StarJam/);
    const bomb = b64url(deflateSync(new Uint8Array(60 * 1024 * 1024), { level: 9 }));
    expect(bomb.length).toBeLessThan(500_000);
    expect(() => readShareLink(SHARE_PREFIX + bomb)).toThrow(/damaged/);
  });
});

describe('samples and files', () => {
  it('encodes base64 across chunk borders', () => {
    for (const n of [0, 1, 2, 3, 0x6000 - 1, 0x6000, 0x6000 + 1, 70_001]) {
      const b = Uint8Array.from({ length: n }, (_, i) => (i * 31) & 255);
      expect(Array.from(base64ToBytes(bytesToBase64(b)))).toEqual(Array.from(b));
    }
  });
  it('cleans audio', () => {
    const c = cleanSampleData({ sampleRate: 48000, channels: [new Float32Array([0, NaN, 9, -Infinity, 0.5])] });
    expect(Array.from(c.channels[0])).toEqual([0, 0, 1, -1, 0.5]);
    expect(() => cleanSampleData({ sampleRate: 1, channels: [new Float32Array(4)] })).toThrow();
    expect(() => cleanSampleData({ sampleRate: 48000, channels: [new Float32Array(4), new Float32Array(5)] })).toThrow();
    expect(() => cleanSampleData({ sampleRate: 8000, channels: [new Float32Array(8000 * 61)] })).toThrow(/60 seconds/);
  });
  it('carries recordings inside project files under new ids', async () => {
    const pcm = Float32Array.from({ length: 5000 }, (_, i) => Math.sin(i / 9));
    const meta = await saveSample('Hello', { sampleRate: 44100, channels: [pcm, pcm.map((v) => -v)] });
    const p = busy();
    p.samples = [meta];
    p.pads[0] = makePad({ type: 'sound', instrumentId: meta.id, note: 60 });
    p.tracks[4].instrumentId = meta.id;
    p.patterns[0].notes[p.tracks[4].id] = [{ id: 'z', t: 0, d: 24, n: 60, v: 1, i: meta.id }];
    const back = await importProjectFile(await exportProjectFile(p));
    const id = back.samples[0].id;
    expect(id).not.toBe(meta.id);
    expect(back.id).not.toBe(p.id);
    expect(back.pads[0].action).toMatchObject({ instrumentId: id });
    expect(back.tracks[4].instrumentId).toBe(id);
    expect(back.patterns[0].notes[p.tracks[4].id][0].i).toBe(id);
    const audio = await loadSample(id);
    expect(audio?.sampleRate).toBe(44100);
    expect(Array.from(audio!.channels[1])).toEqual(Array.from(pcm.map((v) => -v)));
  });
  it('refuses bad files', async () => {
    const file = (v: unknown) => new Blob([typeof v === 'string' ? v : JSON.stringify(v)]);
    await expect(importProjectFile(file('nope'))).rejects.toThrow(/not a StarJam/);
    await expect(importProjectFile(file({ format: 'other' }))).rejects.toThrow(/not a StarJam/);
    const good = { format: 'starjam-project', project: createProject() };
    for (const s of [null, {}, { id: 'x' }, { id: 'sample:a', sampleRate: 44100, channels: ['%%'] }, { id: 'sample:a', sampleRate: 44100, channels: ['AAA='] }])
      await expect(importProjectFile(file({ ...good, samples: [s] }))).rejects.toThrow(/damaged recording/);
  });
});

describe('projects', () => {
  beforeAll(async () => { await persist.initPersistence(); await persist.saveNow(); });
  const s = () => useStore.getState();

  it('saves edits by itself and reports progress', async () => {
    s().edit((p) => { p.name = 'Auto'; });
    expect(s().saveState).toBe('dirty');
    await vi.waitFor(() => expect(s().saveState).toBe('saved'), 3000);
    expect((await persist.listProjects())[0].name).toBe('Auto');
  });
  it('undo during the save delay does not store the undone edit', async () => {
    const before = s().project;
    s().edit((p) => { p.bpm = 200; });
    s().undo();
    expect(s().project).toBe(before);
    await persist.saveNow();
    expect((await (await db()).get('projects', before.id))?.project.bpm).toBe(before.bpm);
    s().edit((p) => { p.bpm = 201; });
    const saving = persist.saveNow();
    s().undo();
    await saving; await persist.saveNow();
    expect((await (await db()).get('projects', before.id))?.project.bpm).toBe(before.bpm);
  });
  it('opens, duplicates, renames, deletes and brings back', async () => {
    const first = s().project.id;
    s().edit((p) => { p.bpm = 123; });
    await persist.adoptProject(createProject('Second'));
    const second = s().project.id;
    await persist.openProject(first);
    expect(s().project.bpm).toBe(123);
    await persist.duplicateProject(first);
    expect((await persist.listProjects()).map((p) => p.name).sort()).toEqual(['Auto', 'Auto copy', 'Second']);
    await persist.renameProject(second, 'Renamed');
    await persist.deleteProject(first);
    expect(s().project.id).not.toBe(first);
    expect((await persist.listProjects()).map((p) => p.name).sort()).toEqual(['Auto copy', 'Renamed']);
    await persist.undeleteProject(first);
    expect(s().project).toMatchObject({ id: first, bpm: 123 });
  });
  it('keeps at most ten versions and goes back to one', async () => {
    const id = s().project.id;
    for (let i = 0; i < 12; i++) { s().edit((p) => { p.bpm = 60 + i; }); await persist.takeSnapshot('v' + i); }
    const list = await persist.listSnapshots(id);
    expect(list).toHaveLength(10);
    const v5 = list.find((x) => x.label === 'v5')!;
    s().edit((p) => { p.bpm = 299; });
    await persist.restoreSnapshot(v5.id);
    expect(s().project.bpm).toBe(65);
    const after = await persist.listSnapshots(id);
    expect(after).toHaveLength(10);
    expect(after.some((x) => x.label === 'Before going back')).toBe(true);
  });
  it('keeps the version another tab wrote before replacing it', async () => {
    const d = await db(), id = s().project.id, r = (await d.get('projects', id))!;
    await d.put('projects', { ...r, rev: 'other', project: { ...r.project, name: 'Theirs' } });
    s().edit((p) => { p.name = 'Mine'; });
    await persist.saveNow();
    const snaps = await d.getAllFromIndex('snapshots', 'projectId', id);
    expect(snaps.find((x) => x.label === 'From another tab')?.project.name).toBe('Theirs');
    expect((await d.get('projects', id))?.project.name).toBe('Mine');
  });
  it('clears out only recordings nothing uses', async () => {
    const data = { sampleRate: 44100, channels: [new Float32Array(10)] };
    const keep = await saveSample('keep', data), drop = await saveSample('drop', data);
    s().edit((p) => { p.samples.push(keep); p.patterns.push(makePattern('x')); });
    await persist.saveNow();
    expect(await collectUnusedSamples()).toBe(0);
    await collectUnusedSamples(-1);
    expect(await loadSample(keep.id)).not.toBeNull();
    expect(await loadSample(drop.id)).toBeNull();
  });
});
