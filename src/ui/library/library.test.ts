import { describe, expect, it } from 'vitest';
import { createProject } from '../../defaults';
import { useStore } from '../../store';
import { findSound, freshEdit, processSample } from './samplerDsp';
import { ALL, padActionFor, putKitOnBank, putOnPad, putOnTrack, sampleEntry, searchSounds } from './sounds';

const entry = (id: string) => ALL.find((e) => e.id === id)!;

describe('search', () => {
  it('puts name matches first and finds tags, categories and single drums', () => {
    expect(searchSounds('whistle', [])[0].id).toBe('synth:whistle');
    expect(searchSounds('fart', []).slice(0, 3).map((e) => e.id)).toContain('fx:fart');
    expect(searchSounds('duck', []).map((e) => e.id)).toContain('fx:quack');
    expect(searchSounds('sci-fi', []).length).toBeGreaterThan(5);
    const snares = searchSounds('snare 909', []);
    expect(snares[0]).toMatchObject({ id: 'kit:909', note: 38 });
    expect(searchSounds('zzzz', [])).toEqual([]);
  });
  it('includes recordings', () => {
    const mine = sampleEntry({ id: 'sample:x', name: 'Granny laugh', emoji: '👵', color: '#ffffff', duration: 1, createdAt: 0 });
    expect(searchSounds('gran', [mine])[0].id).toBe('sample:x');
  });
});

describe('assigning', () => {
  it('drops the old label, keeps the colour and a melody note already on the pad', () => {
    const s = useStore.getState;
    s().loadProject(createProject());
    const color = s().project.pads[0].color;
    putOnPad(0, entry('fx:boing'));
    expect(s().project.pads[0]).toMatchObject({ color, label: undefined, emoji: undefined, action: { type: 'sound', instrumentId: 'fx:boing', note: 60 } });
    putOnPad(1, entry('synth:koto'), 65);
    putOnPad(1, entry('synth:sitar'));
    expect(s().project.pads[1].action).toEqual({ type: 'note', instrumentId: 'synth:sitar', note: 65 });
    expect(padActionFor(entry('synth:sub-bass'))).toMatchObject({ note: 36 });
  });
  it('fills a bank with a kit in one undo step', () => {
    const s = useStore.getState;
    s().loadProject(createProject());
    putKitOnBank(1, 'kit:909');
    expect(s().project.pads.slice(16, 32).map((p) => 'note' in p.action && p.action.note)).toEqual(Array.from({ length: 16 }, (_, i) => 36 + i));
    expect(s().project.pads[22].chokeGroup).toBe(1);
    s().undo();
    expect(s().project.pads[16].action).toMatchObject({ instrumentId: 'fx:boing' });
  });
  it('changes a matching track and adds one otherwise', () => {
    const s = useStore.getState;
    s().loadProject(createProject());
    expect(putOnTrack(entry('synth:koto'), 'trk_bass')).toBe('Bass');
    expect(s().project.tracks[1].instrumentId).toBe('synth:koto');
    expect(putOnTrack(entry('kit:909'), 'trk_bass')).toBe('909 House');
    expect(s().project.tracks.at(-1)).toMatchObject({ kind: 'drum', instrumentId: 'kit:909' });
    expect(s().trackId).toBe(s().project.tracks.at(-1)!.id);
  });
});

describe('sample editing', () => {
  const rate = 1000;
  const data = { sampleRate: rate, channels: [Float32Array.from({ length: 1000 }, (_, i) => (i >= 300 && i < 600 ? (i % 2 ? 0.25 : -0.25) : 0))] };
  it('finds the sound inside silence', () => {
    const { start, end } = findSound(data);
    expect(start).toBeCloseTo(0.29, 2);
    expect(end).toBeCloseTo(0.66, 2);
  });
  it('trims, normalises, fades and reverses without touching the original', () => {
    const before = data.channels[0].slice();
    const out = processSample(data, { ...freshEdit(data), start: 0.3, end: 0.6 }).channels[0];
    expect(out).toHaveLength(300);
    expect(Math.max(...out)).toBeCloseTo(0.9, 5);
    expect(out[0]).toBeCloseTo(0, 5);
    expect(out[299]).toBeCloseTo(0, 5);
    const ramp = { sampleRate: rate, channels: [Float32Array.from({ length: 100 }, (_, i) => i / 100)] };
    const back = processSample(ramp, { ...freshEdit(ramp), reverse: true, normalize: false }).channels[0];
    expect(back[10]).toBeGreaterThan(back[80]);
    const faded = processSample(data, { ...freshEdit(data), start: 0.3, end: 0.6, fadeIn: 0.2 }).channels[0];
    expect(Math.abs(faded[50])).toBeLessThan(Math.abs(faded[250]) / 3);
    expect(data.channels[0]).toEqual(before);
  });
  it('handles silence and tiny selections', () => {
    const quiet = { sampleRate: rate, channels: [new Float32Array(50)] };
    expect(processSample(quiet, freshEdit(quiet)).channels[0].every((v) => v === 0)).toBe(true);
    expect(processSample(data, { ...freshEdit(data), start: 0.5, end: 0.5 }).channels[0]).toHaveLength(1);
  });
});
