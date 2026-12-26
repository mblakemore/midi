import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { engine } from '../audio/engine';
import { createProject, makePad } from '../defaults';
import { recorder, transport } from '../seq/transport';
import { getState } from '../store';
import type { PadConfig, TriggerOptions } from '../types';
import { moveControl, resetTakeover, takeoverOf } from './controls';
import { installKeyboard } from './keyboard';
import { useLive } from './live';
import { getParam, PARAM_IDS, PARAMS, setParam } from './params';
import { applyCurve, describePad, heldPads, padDown, padUp, panic, releaseHeld, setPadOverride } from './perform';
import { SHIFT_PADS } from './shift';

let t = 0;
const voices: { o: TriggerOptions; released: number; stopped: number }[] = [];
const recorded: { o: TriggerOptions; done: number }[] = [];
const setPad = (patch: Partial<PadConfig>, i = 0) => getState().edit((p) => { p.pads[i] = { ...makePad(), ...patch }; });
const synth = { type: 'note', instrumentId: 'synth:strings', note: 60 } as const;

beforeEach(() => {
  vi.useFakeTimers();
  t = 0; voices.length = 0; recorded.length = 0;
  vi.spyOn(engine, 'now').mockImplementation(() => t);
  vi.spyOn(engine, 'init').mockResolvedValue();
  vi.spyOn(engine, 'stopAll').mockImplementation(() => {});
  vi.spyOn(engine, 'fxDown').mockImplementation(() => {});
  vi.spyOn(engine, 'fxUp').mockImplementation(() => {});
  vi.spyOn(engine, 'trigger').mockImplementation((given) => { const o = { ...given, time: given.time ?? t }; const v = { o, released: 0, stopped: 0 }; voices.push(v); return { id: voices.length, release() { v.released++; }, stop() { v.stopped++; } }; });
  vi.spyOn(recorder, 'noteOn').mockImplementation((o) => { const r = { o, done: 0 }; recorded.push(r); return () => { r.done++; }; });
  getState().loadProject(createProject());
  getState().set({ fullLevel: false, noteRepeat: false, octave: 0, bank: 0, playing: false });
  getState().setSettings({ velocityCurve: 'linear', softTakeover: true });
  useLive.setState({ transpose: 0, repeatRate: null, shift: false, testing: false });
  resetTakeover();
});
afterEach(() => { setPadOverride(null); panic(); vi.runOnlyPendingTimers(); vi.useRealTimers(); vi.restoreAllMocks(); });
const advance = (ms: number) => { for (let i = 0; i < ms; i += 5) { t += 0.005; vi.advanceTimersByTime(5); } };

describe('pads', () => {
  it('gate sounds only while held and reports the length', () => {
    setPad({ action: synth, mode: 'gate' });
    padDown(0, 0.5, 'midi'); expect(voices[0].o).toMatchObject({ note: 60, velocity: 0.5 }); expect(voices[0].o.duration).toBeUndefined();
    expect(recorded[0].done).toBe(0);
    padUp(0, 'midi'); expect(voices[0].released).toBe(1); expect(recorded[0].done).toBe(1); expect(heldPads.size).toBe(0);
  });
  it('one-shot melodic notes end by themselves', () => {
    setPad({ action: synth }); padDown(0, 1, 'midi'); expect(voices[0].o.duration).toBeGreaterThan(0);
    advance(600); expect(recorded[0].done).toBe(1); padUp(0, 'midi'); expect(voices[0].released + voices[0].stopped).toBe(0);
  });
  it('toggle latches, then stops', () => {
    setPad({ action: synth, mode: 'toggle' });
    padDown(0, 1, 'midi'); padUp(0, 'midi'); expect(useLive.getState().latched.has(0)).toBe(true); expect(voices[0].released).toBe(0);
    padDown(0, 1, 'midi'); padUp(0, 'midi'); expect(voices).toHaveLength(1); expect(voices[0].released).toBe(1); expect(useLive.getState().latched.size).toBe(0);
  });
  it('reassigning, releasing by source and panic leave nothing sounding', () => {
    setPad({ action: synth, mode: 'toggle' }); padDown(0, 1, 'midi'); padUp(0, 'midi');
    setPad({ action: { ...synth, note: 62 }, mode: 'gate' }); expect(voices[0].released).toBe(1);
    padDown(0, 1, 'keyboard'); releaseHeld('midi'); expect(voices[1].released).toBe(0); releaseHeld('keyboard'); expect(voices[1].released).toBe(1);
    padDown(0, 1, 'midi'); getState().loadProject(createProject()); expect(voices[2].released).toBe(1);
    padDown(0, 1, 'midi'); panic(); expect(heldPads.size).toBe(0);
  });
  it('repeats on time and drops what was only scheduled', () => {
    getState().edit((p) => { p.bpm = 120; });
    setPad({ action: { type: 'sound', instrumentId: 'kit:808', note: 42 }, mode: 'repeat', repeatRate: '1/8' });
    padDown(0, 1, 'midi'); advance(990);
    const times = voices.map((v) => v.o.time as number);
    times.slice(1).forEach((x, i) => expect(x - times[i]).toBeCloseTo(0.25, 5));
    const heard = voices.filter((v) => (v.o.time as number) <= t).length;
    padUp(0, 'midi');
    expect(voices.filter((v) => v.stopped).length).toBe(voices.length - heard);
    expect(recorded).toHaveLength(heard); expect(recorded.every((r) => r.done === 1)).toBe(true);
    const n = voices.length; advance(500); expect(voices).toHaveLength(n);
  });
  it('locks repeats to the transport grid', () => {
    getState().edit((p) => { p.bpm = 120; });
    vi.spyOn(transport, 'position').mockReturnValue({ playing: true, tick: 0, patternId: '', songIndex: 0, bar: 0, beat: 0 });
    vi.spyOn(transport, 'nextGridTime').mockImplementation((ticks) => { const s = (ticks / 96) * 0.5; return (Math.floor(t / s + 1e-9) + 1) * s - t; });
    t = 0.07;
    setPad({ action: { type: 'sound', instrumentId: 'kit:808', note: 42 }, mode: 'repeat', repeatRate: '1/16' });
    padDown(0, 1, 'midi'); advance(500); padUp(0, 'midi');
    voices.slice(1).forEach((v) => { const g = (v.o.time as number) / 0.125; expect(Math.abs(g - Math.round(g))).toBeLessThan(1e-6); });
    expect(voices.length).toBeGreaterThan(3);
  });
  it('plays chords with strum, octave and transpose', () => {
    setPad({ action: { type: 'chord', instrumentId: 'synth:strings', root: 48, quality: 'maj', strumMs: 20 }, mode: 'gate' });
    getState().set({ octave: 1 }); useLive.setState({ transpose: 2 }); padDown(0, 1, 'midi');
    expect(voices.map((v) => v.o.note)).toEqual([62, 66, 69]); expect(voices[2].o.time).toBeCloseTo(0.04);
    padUp(0, 'midi'); expect(voices[0].released).toBe(1); expect(voices[2].stopped).toBe(1);
  });
  it('shares a live effect between two pads', () => {
    for (const i of [0, 1]) setPad({ action: { type: 'fx', fx: 'crush' } }, i);
    padDown(0, 1, 'midi'); padDown(1, 1, 'midi'); padUp(0, 'midi'); expect(engine.fxUp).not.toHaveBeenCalled(); padUp(1, 'midi');
    expect(engine.fxDown).toHaveBeenCalledTimes(1); expect(engine.fxUp).toHaveBeenCalledTimes(1);
  });
  it('honours full level, fixed velocity and curves', () => {
    expect(applyCurve(0.5, 'soft')).toBeGreaterThan(0.5); expect(applyCurve(0.5, 'hard')).toBeLessThan(0.5); expect(applyCurve(0.1, 'fixed')).toBe(1);
    setPad({ action: synth, fixedVelocity: true }); padDown(0, 0.2, 'midi'); expect(voices[0].o.velocity).toBe(1);
  });
  it('lessons replace pads, ignore the hardware bank and are never recorded', () => {
    setPadOverride({ 3: makePad(synth) }); padDown(19, 1, 'midi'); padUp(19, 'midi'); padDown(0, 1, 'midi');
    expect(voices).toHaveLength(1); expect(recorded).toHaveLength(0);
    setPadOverride(null); padDown(0, 1, 'midi'); expect(voices).toHaveLength(2);
  });
  it('names pads', () => {
    expect(describePad(getState().project.pads[0])).toEqual({ label: 'Kick', emoji: '🦶' });
    expect(describePad(makePad({ type: 'chord', instrumentId: 'synth:strings', root: 45, quality: 'min7' })).label).toBe('Am7');
  });
});

describe('knobs', () => {
  it('reads back what was written, for every parameter', () => {
    for (const id of PARAM_IDS) { setParam(id, 0.75); expect(getParam(id), id).toBeCloseTo(0.75, 2); expect(PARAMS[id].format(0.75)).toBeTruthy(); }
  });
  it('picks up softly, then follows', () => {
    getState().edit((p) => { p.master.reverb = 0.5; p.controls['K1:0'] = { type: 'param', param: 'master.reverb' }; });
    moveControl('K1:0', 0.1, 'midi'); expect(getParam('master.reverb')).toBe(0.5); expect(takeoverOf('K1:0')?.waiting).toBe(true);
    moveControl('K1:0', 0.3, 'midi'); expect(getParam('master.reverb')).toBe(0.5);
    moveControl('K1:0', 0.6, 'midi'); expect(getParam('master.reverb')).toBeCloseTo(0.6);
    moveControl('K1:0', 0.9, 'midi'); expect(getParam('master.reverb')).toBeCloseTo(0.9);
    setParam('master.reverb', 0.2); moveControl('K1:0', 0.95, 'midi'); expect(getParam('master.reverb')).toBeCloseTo(0.2);
    getState().setSettings({ softTakeover: false }); moveControl('K1:0', 0.95, 'midi'); expect(getParam('master.reverb')).toBeCloseTo(0.95);
  });
  it('shift functions work', () => {
    SHIFT_PADS[1].run(); expect(getState().noteRepeat).toBe(true); expect(SHIFT_PADS[1].on?.()).toBe(true);
    SHIFT_PADS[14].run(); expect(getState().project.swing).toBeCloseTo(0.66);
  });
});

describe('keyboard', () => {
  const key = (type: string, code: string, k: string, o: KeyboardEventInit = {}, target: EventTarget = document.body) => target.dispatchEvent(new KeyboardEvent(type, { code, key: k, bubbles: true, cancelable: true, ...o }));
  it('plays, survives a bank change mid-hold and ignores text fields', () => {
    const off = installKeyboard();
    key('keydown', 'KeyZ', 'z'); expect(heldPads.has(0)).toBe(true);
    key('keydown', 'KeyB', 'b'); expect(getState().bank).toBe(1);
    key('keyup', 'KeyZ', 'z'); expect(heldPads.size).toBe(0);
    key('keydown', 'KeyX', 'x'); expect(heldPads.has(17)).toBe(true); window.dispatchEvent(new Event('blur')); expect(heldPads.size).toBe(0);
    const input = document.body.appendChild(document.createElement('input')); key('keydown', 'KeyZ', 'z', {}, input); expect(heldPads.size).toBe(0); input.remove();
    getState().set({ dialog: 'midi' }); key('keydown', 'KeyC', 'c'); expect(heldPads.size).toBe(0); getState().set({ dialog: null });
    getState().edit((p) => { p.bpm = 99; }); key('keydown', 'KeyZ', 'z', { ctrlKey: true }); expect(getState().project.bpm).toBe(110); expect(heldPads.size).toBe(0);
    off();
  });
});
