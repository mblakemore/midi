/** Web MIDI access, hot-plug, parsing, learn. Status goes to store.midi. */
import { bus, toast } from '../bus';
import { STARRYPAD_PROFILE } from '../defaults';
import { isButton, moveControl, pressControl, releaseControl, resetTakeover } from '../input/controls';
import { useLive } from '../input/live';
import { padDown, padUp, releaseHeld } from '../input/perform';
import { getState, useStore, type MidiStatus } from '../store';
import type { BankIndex, ButtonControlId, ControlId, DeviceProfile } from '../types';
import { decode, suggestOffset } from './parse';

type Learned = { kind: 'note' | 'cc'; num: number; channel: number; value: number };

let access: MIDIAccess | null = null;
let connecting: Promise<void> | null = null;
let profile: DeviceProfile | null = null;
const attached = new Map<string, { port: MIDIInput; off: () => void }>();
/** Note or CC that is down now -> the pad it started, so releases match even if the mapping changes meanwhile. */
const active = new Map<string, number>();
const pressedButtons = new Set<ButtonControlId>();
const flashes = new Map<ButtonControlId, ReturnType<typeof setTimeout>>();
const learners = new Set<(m: Learned) => void>();
let unknown: { note: number; at: number }[] = [];
let lastShiftHint = -Infinity;
/** For the debug screen. */
const probes = new Set<(data: number[], port: MIDIInput) => void>();
const probed = new Map<MIDIInput, () => void>();
const openErrors = new Map<string, string>();
let accessError: string | null = null;
const describe = (e: unknown) => (e instanceof Error ? e.name + ' ' + e.message : String(e)).trim();
/** While someone is debugging, hear every port, including ones StarJam does not play from. */
function probePorts() {
  if (!access || !probes.size) return;
  for (const port of access.inputs.values()) {
    if (probed.has(port)) continue;
    const fn = (e: Event) => { const data = Array.from((e as MIDIMessageEvent).data ?? []); if (data.length) probes.forEach((p) => p(data, port)); };
    port.addEventListener('midimessage', fn);
    probed.set(port, () => port.removeEventListener('midimessage', fn));
    port.open().then(() => openErrors.delete(port.id), (e: unknown) => { openErrors.set(port.id, describe(e)); });
  }
}
function unprobe() { probed.forEach((off) => off()); probed.clear(); }

/* ---------- profiles ---------- */
const allProfiles = () => [...getState().settings.customProfiles, STARRYPAD_PROFILE];
const matches = (p: DeviceProfile, name: string) => p.match.some((m) => m.trim() && name.toLowerCase().includes(m.trim().toLowerCase()));
const isVirtual = (name: string) => /midi through|midi thru|iac driver/i.test(name);

interface Lookup { notes: Map<number, number>; padCcs: Map<number, number>; ccs: Map<number, ControlId> }
let lookupFor: DeviceProfile | null = null;
let lookup: Lookup = { notes: new Map(), padCcs: new Map(), ccs: new Map() };
function getLookup(): Lookup {
  const p = profile ?? STARRYPAD_PROFILE;
  if (p !== lookupFor) {
    lookupFor = p;
    lookup = { notes: new Map(), padCcs: new Map(), ccs: new Map() };
    p.pads.forEach((m, i) => { if (m) (m.kind === 'note' ? lookup.notes : lookup.padCcs).set(m.num, i); });
    for (const [id, num] of Object.entries(p.cc)) if (num !== undefined) lookup.ccs.set(num, id as ControlId);
  }
  return lookup;
}

/* ---------- messages ---------- */
function hitPad(key: string, pad: number, velocity: number) {
  const { override } = useLive.getState();
  const bank = Math.floor(pad / 16) as BankIndex;
  if (!override && getState().bank !== bank) getState().set({ bank });
  active.set(key, pad);
  padDown(pad, velocity, 'midi');
}
function liftPad(key: string) {
  const pad = active.get(key);
  if (pad === undefined) return;
  active.delete(key);
  padUp(pad, 'midi');
}

function button(id: ButtonControlId, value: number) {
  if ((profile ?? STARRYPAD_PROFILE).buttonMode[id] === 'toggle') {
    // The unit alternates 127 and 0, one message per press, and never reports the release.
    pressControl(id, 'midi');
    clearTimeout(flashes.get(id));
    flashes.set(id, setTimeout(() => { flashes.delete(id); releaseControl(id, 'midi'); }, 140));
  } else if (value > 0) {
    if (pressedButtons.has(id)) return;
    pressedButtons.add(id);
    pressControl(id, 'midi');
  } else if (pressedButtons.delete(id)) releaseControl(id, 'midi');
}

function onUnknownNote(note: number) {
  const now = performance.now();
  unknown = [...unknown.filter((u) => now - u.at < 12_000), { note, at: now }].slice(-12);
  if (unknown.length < 4 || now - lastShiftHint < 30_000) return;
  const { settings, setSettings } = getState();
  const by = suggestOffset(unknown.map((u) => u.note + settings.noteOffset), [...getLookup().notes.keys()]);
  if (by === null) return;
  lastShiftHint = now;
  unknown = [];
  toast('Your Starrypad looks shifted (octave or transpose). Want StarJam to line it up?', 'info', {
    label: 'Line it up',
    run: () => { setSettings({ noteOffset: settings.noteOffset + by }); toast('Lined up. Hit a pad to check.', 'success'); },
  });
}

function onMessage(e: MIDIMessageEvent, port: string) {
  const data = e.data ? Array.from(e.data) : [];
  if (!data.length || data[0] >= 0xf8) return; // clock and active sensing
  bus.emit('midi:raw', { data, port, time: e.timeStamp || performance.now(), direction: 'in' });
  const m = decode(data);
  if (!m) return;
  const { midiChannel, noteOffset } = getState().settings;
  if (midiChannel !== 'all' && m.channel !== midiChannel) return;

  if (learners.size && (m.type === 'on' || m.type === 'cc')) {
    const got: Learned = { kind: m.type === 'on' ? 'note' : 'cc', num: m.num, channel: m.channel, value: m.value };
    [...learners].forEach((fn) => fn(got));
    return;
  }
  const map = getLookup();
  const key = (m.type === 'cc' ? 'c' : 'n') + m.channel + ':' + m.num;
  if (m.type === 'on') {
    const pad = map.notes.get(m.num + noteOffset);
    if (pad === undefined) onUnknownNote(m.num);
    else hitPad(key, pad, m.value / 127);
  } else if (m.type === 'off') liftPad(key);
  else {
    const id = map.ccs.get(m.num);
    if (id && isButton(id)) button(id, m.value);
    else if (id) moveControl(id, m.value / 127, 'midi');
    else {
      const pad = map.padCcs.get(m.num);
      if (pad === undefined) return;
      if (m.value === 0) liftPad(key);
      else if (!active.has(key)) hitPad(key, pad, m.value / 127);
    }
  }
}

/* ---------- ports ---------- */
function letGo() {
  active.clear();
  releaseHeld('midi');
  pressedButtons.forEach((id) => releaseControl(id, 'midi'));
  pressedButtons.clear();
}

function refresh() {
  if (!access) return;
  const inputs = [...access.inputs.values()].filter((i) => i.state !== 'disconnected');
  const real = inputs.filter((i) => !isVirtual(i.name ?? ''));
  const { deviceProfileId } = getState().settings;
  const chosen = deviceProfileId === 'auto' ? undefined : allProfiles().find((p) => p.id === deviceProfileId);
  let found: { port: MIDIInput; profile: DeviceProfile } | undefined;
  for (const p of chosen ? [chosen] : allProfiles()) {
    const port = real.find((i) => matches(p, i.name ?? ''));
    if (port) { found = { port, profile: p }; break; }
  }
  // Nothing recognised: listen to whatever is there with the common 36-and-up pad layout.
  const wanted = found ? real.filter((i) => matches(found.profile, i.name ?? '')) : real;
  const before = getState().midi.deviceName;
  const wasProfile = profile;
  profile = found?.profile ?? (real.length ? chosen ?? STARRYPAD_PROFILE : null);
  const name = found?.port.name ?? real[0]?.name ?? null;

  let dropped = wasProfile !== null && wasProfile.id !== profile?.id;
  for (const [id, a] of attached) if (!wanted.includes(a.port)) { a.off(); attached.delete(id); dropped = true; }
  if (dropped) { letGo(); resetTakeover(); }
  for (const port of wanted) {
    if (attached.has(port.id)) continue;
    const fn = (e: Event) => onMessage(e as MIDIMessageEvent, port.name ?? 'MIDI');
    port.addEventListener('midimessage', fn);
    attached.set(port.id, { port, off: () => port.removeEventListener('midimessage', fn) });
    // addEventListener alone does not open the port.
    port.open().then(() => openErrors.delete(port.id), (e: unknown) => { openErrors.set(port.id, describe(e)); toast('"' + (port.name ?? 'MIDI device') + '" is busy. Close other music apps that use it, then plug it in again.', 'error'); });
  }
  probePorts();

  const midi: MidiStatus = { state: 'ready', deviceName: name, inputs: real.map((i) => ({ id: i.id, name: i.name ?? 'MIDI device' })) };
  const old = getState().midi;
  if (old.state !== 'ready' || old.deviceName !== name || JSON.stringify(old.inputs) !== JSON.stringify(midi.inputs)) getState().set({ midi });
  if (name && name !== before) toast(!found ? name + ' connected with the standard pad layout' : profile?.builtin ? 'Starrypad connected. Go hit something!' : name + ' connected', 'success');
  else if (!name && before) toast(before + ' unplugged. Keyboard and touch still work.', 'info');
}

const setState = (state: MidiStatus['state']) => getState().set({ midi: { ...getState().midi, state } });

async function open(): Promise<void> {
  if (typeof navigator === 'undefined' || typeof navigator.requestMIDIAccess !== 'function') { setState('unsupported'); return; }
  setState('pending');
  try {
    access = await navigator.requestMIDIAccess({ sysex: false });
    accessError = null;
    access.addEventListener('statechange', refresh);
    refresh();
  } catch (e) { access = null; accessError = describe(e); setState('denied'); }
}

export const midi = {
  /** Ask for access. Call from a gesture. Never throws. */
  async connect(): Promise<void> {
    if (access) { refresh(); return; }
    connecting ??= open().finally(() => { connecting = null; });
    return connecting;
  },
  /** Let go of every port and ask the browser again from scratch. */
  async restart(): Promise<void> {
    const old = access;
    old?.removeEventListener('statechange', refresh);
    attached.forEach((a) => a.off()); attached.clear();
    unprobe(); openErrors.clear(); letGo(); learners.clear();
    access = null;
    if (old) await Promise.all([...old.inputs.values()].map((p) => p.close().catch(() => undefined)));
    return midi.connect();
  },
  /** Hear every message on every port until the returned function is called. */
  probe(fn: (data: number[], port: MIDIInput) => void): () => void {
    probes.add(fn); probePorts();
    return () => { probes.delete(fn); if (!probes.size) unprobe(); };
  },
  /** Send nothing to the unit until the returned function is called. */
  hush(): () => void { hushed++; return () => { hushed--; }; },
  inspect() {
    return {
      error: accessError,
      ports: [...(access?.inputs.values() ?? [])].map((p) => ({ id: p.id, name: p.name ?? 'MIDI device', maker: p.manufacturer ?? '', state: p.state as string, connection: p.connection as string, used: attached.has(p.id), virtual: isVirtual(p.name ?? ''), error: openErrors.get(p.id) ?? null })),
    };
  },
  activeProfile(): DeviceProfile | null { return profile; },
  /** Resolve with the next note-on or CC received; null on timeout or abort. */
  learnNext(o: { timeoutMs?: number; signal?: AbortSignal } = {}): Promise<Learned | null> {
    return new Promise((resolve) => {
      if (o.signal?.aborted) { resolve(null); return; }
      let timer: ReturnType<typeof setTimeout> | undefined;
      const done = (m: Learned | null) => {
        learners.delete(done);
        clearTimeout(timer);
        o.signal?.removeEventListener('abort', cancel);
        resolve(m);
      };
      const cancel = () => done(null);
      learners.add(done);
      o.signal?.addEventListener('abort', cancel);
      if (o.timeoutMs) timer = setTimeout(cancel, o.timeoutMs);
    });
  },
};

/* ---------- experimental LED echo ---------- */
let hushed = 0;
function echo(pad: number, velocity: number) {
  if (hushed || !access || !profile || !getState().settings.ledEcho) return;
  const m = profile.pads[pad];
  if (!m || m.kind !== 'note') return;
  const note = m.num - getState().settings.noteOffset;
  if (note < 0 || note > 127) return;
  const data = [velocity > 0 ? 0x99 : 0x89, note, Math.round(velocity * 127)];
  for (const out of access.outputs.values()) {
    if (!matches(profile, out.name ?? '')) continue;
    try { out.send(data); bus.emit('midi:raw', { data, port: out.name ?? 'MIDI', time: performance.now(), direction: 'out' }); } catch { /* port vanished; statechange follows */ }
  }
}
bus.on('pad:down', (e) => { if (e.source !== 'repeat') echo(e.pad, Math.max(0.01, e.velocity)); });
bus.on('pad:up', (e) => echo(e.pad, 0));

useStore.subscribe((s, prev) => {
  if (s.settings === prev.settings) return;
  if (s.settings.customProfiles !== prev.settings.customProfiles || s.settings.deviceProfileId !== prev.settings.deviceProfileId) refresh();
  if (s.settings.noteOffset !== prev.settings.noteOffset) unknown = [];
});

// Returning visitors who already said yes are connected without another click.
if (typeof navigator !== 'undefined') {
  if (typeof navigator.requestMIDIAccess !== 'function') setState('unsupported');
  else navigator.permissions?.query({ name: 'midi' as PermissionName }).then((p) => { if (p.state === 'granted') void midi.connect(); }, () => {});
}
