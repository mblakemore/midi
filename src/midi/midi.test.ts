import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../bus';
import { STARRYPAD_PROFILE } from '../defaults';
import { useLive } from '../input/live';
import { heldPads } from '../input/perform';
import { transport } from '../seq/transport';
import { getState } from '../store';
import { decode, explain, suggestOffset } from './parse';

class Port extends EventTarget {
  state = 'connected'; sent: number[][] = [];
  constructor(public id: string, public name: string) { super(); }
  open() { return Promise.resolve(this); }
  send(d: number[]) { this.sent.push(d); }
  msg(...data: number[]) { this.dispatchEvent(Object.assign(new Event('midimessage'), { data: new Uint8Array(data) })); }
}
const pad = new Port('1', 'STARRYPAD'), out = new Port('o', 'STARRYPAD');
const access = Object.assign(new EventTarget(), { inputs: new Map([['0', new Port('0', 'Midi Through Port-0')], ['1', pad]]), outputs: new Map([['o', out]]) });
Object.defineProperty(navigator, 'requestMIDIAccess', { configurable: true, value: async () => access });
const { midi } = await import('./midi');
const plug = (on: boolean) => { if (on) access.inputs.set('1', pad); else access.inputs.delete('1'); access.dispatchEvent(new Event('statechange')); };

describe('parsing', () => {
  it('reads notes and controls, and treats velocity 0 as off', () => {
    expect(decode([0x99, 36, 100])).toEqual({ type: 'on', channel: 10, num: 36, value: 100 });
    expect(decode([0x90, 36, 0])?.type).toBe('off');
    expect(decode([0x85, 36, 64])?.type).toBe('off');
    expect(decode([0xb0, 60, 127])).toEqual({ type: 'cc', channel: 1, num: 60, value: 127 });
  });
  it('ignores everything else, and broken data', () => {
    for (const d of [[0xe0, 0, 64], [0xf8], [0xd9, 50], [0x99, 36], [], [0xf0, 1, 2, 0xf7], [36, 100, 1], [0x99, 200, 1]]) expect(decode(d)).toBeNull();
    expect(explain([0xe0, 0, 64]).text).toContain('Pitch bend');
  });
  it('finds shifts, whole octaves first', () => {
    const pads = Array.from({ length: 48 }, (_, i) => 36 + i);
    expect(suggestOffset([24, 26, 35, 30], pads)).toBe(12);
    expect(suggestOffset([84, 90, 88], pads)).toBe(-12);
    expect(suggestOffset([5, 120], pads)).toBeNull();
  });
});

describe('device', () => {
  const events: string[] = [];
  bus.on('pad:down', (e) => events.push('down ' + e.pad));
  bus.on('pad:up', (e) => events.push('up ' + e.pad));
  bus.on('control', (e) => events.push(e.id + ' ' + e.value));
  beforeEach(async () => {
    getState().setSettings({ customProfiles: [], noteOffset: 0, midiChannel: 'all', ledEcho: false });
    await midi.connect(); plug(true);
    events.length = 0;
  });

  it('recognises the Starrypad and skips the system through port', () => {
    expect(getState().midi).toMatchObject({ state: 'ready', deviceName: 'STARRYPAD' });
    expect(getState().midi.inputs).toHaveLength(1);
    expect(midi.activeProfile()?.id).toBe('starrypad');
  });
  it('maps notes to pads on any channel and follows the bank', () => {
    pad.msg(0x99, 36, 100); pad.msg(0x89, 36, 0); pad.msg(0x90, 52, 90); pad.msg(0x90, 52, 0);
    expect(events).toEqual(['down 0', 'up 0', 'down 16', 'up 16']);
    expect(getState().bank).toBe(1);
  });
  it('fires the toggle Record button on both edges and momentary Play once', () => {
    const rec = vi.spyOn(transport, 'toggleRecord').mockImplementation(() => {}), play = vi.spyOn(transport, 'toggle').mockImplementation(() => {});
    pad.msg(0xb0, 62, 127); expect(rec).toHaveBeenCalledTimes(1);
    pad.msg(0xb0, 62, 0); expect(rec).toHaveBeenCalledTimes(2);
    pad.msg(0xb0, 60, 127); pad.msg(0xb0, 60, 0); expect(play).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });
  it('switches knob and fader banks independently', () => {
    pad.msg(0xb0, 14, 10); pad.msg(0xb0, 22, 10);
    expect(useLive.getState()).toMatchObject({ knobBank: 2, faderBank: 1 });
  });
  it('lets go of held pads when unplugged', () => {
    pad.msg(0x99, 40, 100); expect(heldPads.has(4)).toBe(true);
    plug(false);
    expect(heldPads.size).toBe(0);
    expect(getState().midi.deviceName).toBeNull();
    pad.msg(0x99, 41, 100); expect(heldPads.size).toBe(0);
  });
  it('releases the right pad when the offset changes mid-hold', () => {
    pad.msg(0x99, 40, 100); getState().setSettings({ noteOffset: 12 }); pad.msg(0x89, 40, 0);
    expect(events).toEqual(['down 4', 'up 4']);
  });
  it('offers a fix after several notes outside the pads', () => {
    const toasts: { action?: { run: () => void } }[] = [];
    const off = bus.on('toast', (t) => toasts.push(t));
    for (const n of [24, 25, 26, 27]) pad.msg(0x99, n, 90);
    expect(toasts).toHaveLength(1);
    toasts[0].action?.run(); off();
    expect(getState().settings.noteOffset).toBe(12);
    pad.msg(0x99, 24, 90); expect(events).toContain('down 0'); pad.msg(0x89, 24, 0);
  });
  it('learns the next message without playing it, and can be cancelled', async () => {
    const p = midi.learnNext(); pad.msg(0x89, 1, 0); pad.msg(0x99, 99, 70);
    expect(await p).toEqual({ kind: 'note', num: 99, channel: 10, value: 70 });
    const abort = new AbortController(), q = midi.learnNext({ signal: abort.signal }); abort.abort();
    expect(await q).toBeNull();
    expect(await midi.learnNext({ timeoutMs: 5 })).toBeNull();
    expect(events).toEqual([]);
  });
  it('prefers a custom profile', () => {
    const own = structuredClone(STARRYPAD_PROFILE);
    Object.assign(own, { id: 'mine', builtin: false }); own.pads[0] = { kind: 'cc', num: 99 };
    getState().setSettings({ customProfiles: [own] });
    pad.msg(0xb0, 99, 127); pad.msg(0xb0, 99, 0); pad.msg(0x99, 36, 100);
    expect(events).toEqual(['down 0', 'up 0']);
  });
  it('filters by channel and echoes LEDs only when asked', () => {
    getState().setSettings({ midiChannel: 1 }); pad.msg(0x99, 36, 100); expect(events).toEqual([]);
    getState().setSettings({ midiChannel: 'all' }); pad.msg(0x99, 36, 100); pad.msg(0x89, 36, 0); expect(out.sent).toEqual([]);
    getState().setSettings({ ledEcho: true }); pad.msg(0x99, 36, 127); pad.msg(0x89, 36, 0);
    expect(out.sent).toEqual([[0x99, 36, 127], [0x89, 36, 0]]);
  });
});
