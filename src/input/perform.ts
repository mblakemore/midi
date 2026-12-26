/** The only path from any input to sound. */
import { engine } from '../audio/engine';
import { bus, toast, type InputSource } from '../bus';
import { describeInstrument } from '../instruments';
import { chordName, chordNotes, noteName } from '../music/theory';
import { recorder, transport } from '../seq/transport';
import { getKitPiece, getOneShot } from '../sounds';
import { DRUM_PIECES } from '../sounds/catalog';
import { getState, useStore } from '../store';
import { TICKS_PER_BAR, type FxId, type PadAction, type PadConfig, type Project, type RepeatRate, type Settings, type TriggerOptions, type VoiceHandle } from '../types';
import { COMMANDS, runCommand } from './commands';
import { FX_INFO } from './fx';
import { useLive } from './live';

export const RATE_TICKS: Record<RepeatRate, number> = {
  '1/4': TICKS_PER_BAR / 4, '1/8': TICKS_PER_BAR / 8, '1/8T': TICKS_PER_BAR / 12, '1/16': TICKS_PER_BAR / 16, '1/16T': TICKS_PER_BAR / 24, '1/32': TICKS_PER_BAR / 32,
};
const TAP_SECONDS = 0.45; // how long a one-shot melodic note is held
const LOOKAHEAD = 0.1;

/* ---------- velocity ---------- */
export function applyCurve(v: number, curve: Settings['velocityCurve']): number {
  const x = Math.min(1, Math.max(0, v));
  if (x === 0) return 0;
  switch (curve) {
    case 'soft': return Math.pow(x, 0.55);
    case 'hard': return Math.pow(x, 1.8);
    case 'fixed': return 1;
    default: return x;
  }
}

/* ---------- a sounding action ---------- */
interface Sounding {
  stop(): void;
  /** Context time at which it falls silent by itself; Infinity when it needs stopping. */
  endsAt: number;
}
const SILENT: Sounding = { stop() {}, endsAt: 0 };

const isMelodic = (id: string) => describeInstrument(id, getState().project).kind === 'melodic';

/** The notes an action plays, without timing. */
export function notesFor(a: PadAction, cfg: Partial<PadConfig>, velocity: number, shift = 0): TriggerOptions[] {
  const base = {
    velocity, pitch: cfg.pitch ?? 0, reverse: cfg.reverse ?? false, gain: cfg.volume ?? 1, pan: cfg.pan ?? 0,
    reverb: cfg.reverb ?? 0, delay: cfg.delay ?? 0, choke: cfg.chokeGroup ?? 0,
  };
  const clamp = (n: number) => Math.min(127, Math.max(0, n));
  switch (a.type) {
    case 'sound': {
      const kit = describeInstrument(a.instrumentId, getState().project).kind === 'drumkit';
      return [{ ...base, instrumentId: a.instrumentId, note: a.note ?? (kit ? 36 : 60) }];
    }
    case 'note': return [{ ...base, instrumentId: a.instrumentId, note: clamp(a.note + shift) }];
    case 'chord': return chordNotes(a.root + shift, a.quality, a.inversion ?? 0).map((n) => ({ ...base, instrumentId: a.instrumentId, note: clamp(n) }));
    default: return [];
  }
}

/** Rough length of a rendered sound, so a toggle knows when it has already finished. */
function soundSeconds(o: TriggerOptions, project: Project): number {
  const kind = describeInstrument(o.instrumentId, project).kind;
  const len = kind === 'drumkit' ? getKitPiece(o.instrumentId, o.note)?.duration
    : kind === 'sample' ? project.samples.find((s) => s.id === o.instrumentId)?.duration
    : getOneShot(o.instrumentId)?.duration;
  const semis = (o.pitch ?? 0) + (kind === 'drumkit' ? 0 : o.note - 60);
  return (len ?? 1) / Math.pow(2, semis / 12);
}

/** Start notes now. hold: melodic notes last until stop(), other sounds are cut by stop(). */
function startNotes(notes: TriggerOptions[], hold: boolean, strumMs: number, record: boolean): Sounding {
  if (!notes.length) return SILENT;
  const t0 = engine.now();
  const project = getState().project;
  const parts: { voice: VoiceHandle; melodic: boolean; at: number; done: () => void }[] = [];
  let endsAt = 0;
  notes.forEach((n, i) => {
    const melodic = isMelodic(n.instrumentId);
    const at = t0 + (i * strumMs) / 1000;
    // No time means "right now": the engine can then wait for a sleeping context, and the recorder allows for output latency.
    const o: TriggerOptions = at > t0 ? { ...n, time: at } : { ...n };
    if (melodic && !hold) o.duration = TAP_SECONDS;
    const voice = engine.trigger(o);
    parts.push({ voice, melodic, at, done: record ? recorder.noteOn(o) : () => {} });
    endsAt = Math.max(endsAt, melodic ? (hold ? Infinity : at + TAP_SECONDS) : at + soundSeconds(o, project));
  });
  let over = false;
  const finish = () => { if (over) return false; over = true; parts.forEach((p) => p.done()); return true; };
  if (!hold) {
    setTimeout(finish, (parts[parts.length - 1].at - t0 + TAP_SECONDS) * 1000);
    return { stop() { finish(); }, endsAt };
  }
  return {
    endsAt,
    stop() {
      if (!finish()) return;
      const now = engine.now();
      for (const p of parts) {
        if (p.at > now + 0.005) p.voice.stop(); // strummed note that never got to sound
        else if (p.melodic) p.voice.release();
        else p.voice.stop();
      }
    },
  };
}

/** Repeats notes on the transport grid (or free-running at project tempo when stopped) until stopped. */
function startRepeat(notes: TriggerOptions[], rate: () => RepeatRate, record: boolean, onTick: () => void): Sounding {
  if (!notes.length) return SILENT;
  const pending: { voice: VoiceHandle; at: number }[] = [];
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const seconds = () => (RATE_TICKS[rate()] / (TICKS_PER_BAR / 4)) * (60 / Math.max(20, getState().project.bpm));
  const later = (ms: number, fn: () => void) => { const t = setTimeout(() => { timers.delete(t); fn(); }, Math.max(0, ms)); timers.add(t); };
  const recordings = new Set<() => void>();
  let last = engine.now(), next = last + seconds();
  const fire = (at: number, first: boolean) => {
    const gate = seconds() * 0.85;
    const wait = first ? 0 : (at - engine.now()) * 1000;
    last = at;
    next = at + seconds();
    for (const n of notes) {
      const o: TriggerOptions = { ...n, ...(first ? {} : { time: at }), ...(isMelodic(n.instrumentId) ? { duration: gate } : {}) };
      pending.push({ voice: engine.trigger(o), at });
      const report = () => {
        const done = recorder.noteOn(o);
        recordings.add(done);
        later(gate * 1000, () => { recordings.delete(done); done(); });
      };
      // Report each hit when it sounds, so releasing early never records notes nobody heard.
      if (record) { if (first) report(); else later(wait, report); }
    }
    if (!first) later(wait, onTick);
  };
  fire(last, true);
  const tick = () => {
    const now = engine.now();
    while (pending.length && pending[0].at < now) pending.shift();
    if (transport.position().playing) {
      // Ask for one grid line at a time, so swing and tempo changes are followed exactly.
      const line = now + transport.nextGridTime(RATE_TICKS[rate()]);
      if (line < now + LOOKAHEAD && line > last + seconds() * 0.35) fire(line, false);
      return;
    }
    if (next < now - 0.05) next = now; // the tab slept
    while (next < now + LOOKAHEAD) fire(next, false);
  };
  const timer = setInterval(tick, 25);
  return {
    endsAt: Infinity,
    stop() {
      clearInterval(timer);
      timers.forEach(clearTimeout);
      const now = engine.now();
      pending.forEach((p) => { if (p.at > now + 0.002) p.voice.stop(); });
      recordings.forEach((done) => done());
      recordings.clear();
    },
  };
}

const fxHolders = new Map<FxId, number>();
function holdFx(fx: FxId): Sounding {
  const n = fxHolders.get(fx) ?? 0;
  fxHolders.set(fx, n + 1);
  if (!n) engine.fxDown(fx);
  let done = false;
  return {
    endsAt: Infinity,
    stop() {
      if (done) return;
      done = true;
      const left = (fxHolders.get(fx) ?? 1) - 1;
      if (left > 0) fxHolders.set(fx, left);
      else { fxHolders.delete(fx); engine.fxUp(fx); }
    },
  };
}

/* ---------- pads ---------- */
interface Press { source: InputSource; action: PadAction; sounding: Sounding }
const held = new Map<number, Press>();
const latched = new Map<number, Press>();
export const heldPads = new Set<number>();

const syncLatched = () => useLive.setState({ latched: new Set(latched.keys()) });
function unlatch(pad: number): boolean {
  const l = latched.get(pad);
  if (!l) return false;
  latched.delete(pad);
  l.sounding.stop();
  syncLatched();
  return true;
}

const EMPTY: PadConfig = { action: { type: 'none' }, color: '#4b4b6b', mode: 'oneshot', repeatRate: '1/16', volume: 1, pan: 0, pitch: 0, reverse: false, chokeGroup: 0, fixedVelocity: false, reverb: 0, delay: 0 };
/** The configuration in force for a pad, lessons included. */
export function activePad(pad: number): PadConfig {
  const { override } = useLive.getState();
  return override ? override[pad] ?? EMPTY : getState().project.pads[pad] ?? EMPTY;
}

const startAudio = () => { engine.init().catch((e: unknown) => toast('Sound could not start: ' + (e instanceof Error ? e.message : String(e)), 'error')); };
let lastNudge = 0;
function wakeAudio(source: InputSource) {
  if (engine.ready) return;
  // Clicks and keys may unlock audio; a MIDI message is not a gesture as far as browsers are concerned.
  if (source === 'pointer' || source === 'keyboard') { startAudio(); return; }
  const now = performance.now();
  if (source === 'midi' && now - lastNudge > 8000) { lastNudge = now; toast('Your Starrypad works! Click anywhere on the page once to switch the sound on.', 'fun'); }
}

/** pad 0..47. Emits bus pad:down, runs the pad's action honouring mode, choke, velocity curve, full level and note repeat, and reports to the recorder. */
export function padDown(padIn: number, velocity: number, source: InputSource): void {
  const { override, transpose, repeatRate, testing, captured } = useLive.getState();
  // Lessons use sixteen pads whichever bank the hardware is on.
  const pad = override ? padIn % 16 : padIn;
  if (pad < 0 || pad > 47) return;
  if (held.has(pad)) lift(pad);

  const s = getState();
  const cfg = activePad(pad);
  // Light touches come in very low on this hardware. Games need every hit to count, so they get a floor.
  const v = captured ? 0.35 + 0.65 * Math.sqrt(Math.min(1, Math.max(0, velocity))) : s.fullLevel || cfg.fixedVelocity ? 1 : source === 'learn' ? velocity : applyCurve(velocity, s.settings.velocityCurve);
  heldPads.add(pad);
  bus.emit('pad:down', { pad, velocity: v, source, time: performance.now() });
  if (testing) { held.set(pad, { source, action: cfg.action, sounding: SILENT }); return; }
  wakeAudio(source);

  const press: Press = { source, action: cfg.action, sounding: SILENT };
  held.set(pad, press);
  const a = cfg.action;
  if (a.type === 'command') return runCommand(a.command);
  if (a.type === 'pattern') {
    if (!s.project.patterns.some((p) => p.id === a.patternId)) return toast('That pattern no longer exists. Pick another one for this pad.', 'error');
    if (s.songMode) s.set({ songMode: false });
    transport.launchPattern(a.patternId);
    if (!s.playing) transport.play();
    return;
  }
  if (a.type === 'none') return;

  const toggling = cfg.mode === 'toggle';
  if (toggling) {
    const running = latched.get(pad);
    const finished = !!running && running.sounding.endsAt <= engine.now();
    if (unlatch(pad) && !finished) return;
  }
  const record = !override && source !== 'learn';
  let sounding: Sounding;
  if (a.type === 'fx') sounding = holdFx(a.fx);
  else {
    const notes = notesFor(a, cfg, v, override ? 0 : s.octave * 12 + transpose);
    if (cfg.mode === 'repeat' || (s.noteRepeat && !override)) {
      const rate = () => useLive.getState().repeatRate ?? (getState().project.pads[pad]?.repeatRate ?? cfg.repeatRate);
      sounding = startRepeat(notes, override && !repeatRate ? () => cfg.repeatRate : rate, record, () => bus.emit('pad:down', { pad, velocity: v, source: 'repeat', time: performance.now() }));
    } else sounding = startNotes(notes, cfg.mode !== 'oneshot', a.type === 'chord' ? a.strumMs ?? 0 : 0, record);
  }
  if (toggling) { latched.set(pad, { ...press, sounding }); syncLatched(); }
  else press.sounding = sounding;
}

function lift(pad: number): void {
  const p = held.get(pad);
  if (!p) return;
  held.delete(pad);
  heldPads.delete(pad);
  p.sounding.stop();
  bus.emit('pad:up', { pad, source: p.source });
}
export function padUp(padIn: number, source: InputSource): void {
  const pad = useLive.getState().override ? padIn % 16 : padIn;
  // Another input may have taken the pad over in the meantime; its own release ends it.
  if (held.get(pad)?.source === source) lift(pad);
}

/** Let go of everything one kind of input (or all of them) is holding. */
export function releaseHeld(source?: InputSource): void {
  for (const [pad, p] of [...held]) if (!source || p.source === source) lift(pad);
}
/** Silence everything, latched pads and live effects included. */
export function panic(): void {
  releaseHeld();
  [...latched.keys()].forEach(unlatch);
  fxHolders.clear();
  engine.stopAll();
}

/** Play an action without a pad (library audition, chord preview). Returns a stop function. */
export function previewAction(a: PadAction, velocity = 0.85, cfg: Partial<PadConfig> = {}): () => void {
  if (!engine.ready) startAudio();
  if (a.type === 'fx') {
    const s = holdFx(a.fx);
    const t = setTimeout(s.stop, 1500);
    return () => { clearTimeout(t); s.stop(); };
  }
  const t0 = engine.now(), strum = a.type === 'chord' ? (a.strumMs ?? 0) / 1000 : 0;
  const voices = notesFor(a, cfg, velocity).map((n, i) =>
    ({ melodic: isMelodic(n.instrumentId), voice: engine.trigger({ ...n, trackId: 'preview', time: t0 + i * strum, ...(isMelodic(n.instrumentId) ? { duration: 0.9 } : {}) }) }));
  return () => voices.forEach((v) => (v.melodic ? v.voice.release() : v.voice.stop()));
}

/** Lessons temporarily replace pads 0..15. Pass null to restore. */
export function setPadOverride(map: Record<number, PadConfig> | null): void {
  releaseHeld();
  [...latched.keys()].forEach(unlatch);
  useLive.setState({ override: map });
}

// A pad that is reassigned, or belongs to a project that was just closed, must not ring on.
useStore.subscribe((s, prev) => {
  if (s.project.pads === prev.project.pads || useLive.getState().override) return;
  for (const [pad, p] of [...held]) if (s.project.pads[pad]?.action !== p.action) { p.sounding.stop(); p.sounding = SILENT; }
  for (const [pad, p] of [...latched]) if (s.project.pads[pad]?.action !== p.action) unlatch(pad);
});

/* ---------- labels ---------- */
const memo = new WeakMap<PadConfig, { project: Project; value: { label: string; emoji: string } }>();
/** The label and emoji shown on a pad. */
export function describePad(p: PadConfig): { label: string; emoji: string } {
  const project = getState().project;
  const hit = memo.get(p);
  if (hit && (hit.project === project || (p.action.type !== 'pattern' && hit.project.samples === project.samples))) return hit.value;
  const auto = describeAction(p.action, project);
  const value = { label: p.label || auto.label, emoji: p.emoji || auto.emoji };
  memo.set(p, { project, value });
  return value;
}
export function describeAction(a: PadAction, project: Project): { label: string; emoji: string } {
  switch (a.type) {
    case 'none': return { label: '', emoji: '' };
    case 'sound': {
      const m = describeInstrument(a.instrumentId, project);
      const piece = m.kind === 'drumkit' ? DRUM_PIECES.find((d) => d.note === (a.note ?? 36)) : undefined;
      return piece ? { label: piece.name, emoji: piece.emoji } : { label: m.name, emoji: m.emoji };
    }
    case 'note': return { label: noteName(a.note), emoji: describeInstrument(a.instrumentId, project).emoji };
    case 'chord': return { label: chordName(a.root, a.quality), emoji: describeInstrument(a.instrumentId, project).emoji };
    case 'pattern': return { label: project.patterns.find((x) => x.id === a.patternId)?.name ?? 'Missing pattern', emoji: '🔁' };
    case 'fx': return { label: FX_INFO[a.fx].name, emoji: FX_INFO[a.fx].emoji };
    case 'command': return { label: COMMANDS[a.command].name, emoji: COMMANDS[a.command].emoji };
  }
}
