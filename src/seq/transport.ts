/**
 * Look-ahead scheduler. A worker wakes it about every 25 ms; it hands the engine every note that starts in the next
 * 120 ms, stamped with exact audio-clock times. The project is read from the store for every small window, so edits
 * are heard straight away.
 *
 * Ticks here count up from the start of playback and never wrap; count-in is negative. Time is a list of tempo
 * segments, which lets tempo and swing change at the edge of what is already scheduled without a jump.
 */
import { engine } from '../audio/engine';
import { bus, toast } from '../bus';
import { getState, useStore } from '../store';
import { TICKS_PER_BAR, TICKS_PER_STEP, PPQ, type Project, type VoiceHandle } from '../types';
import { getBacking } from '../music/backing';
import { createClock } from './clock';
import { backingWindow, patternTicks, patternWindow, secondsPerTick, unwarpTick, warpTick, type TickNote } from './flatten';
import { createRecorder } from './recorder';

export interface Position { playing: boolean; tick: number; patternId: string; songIndex: number; bar: number; beat: number; /** Which time round the current song part is on, from 0. */ repeat?: number }
export interface Transport {
  play(): void; stop(): void; toggle(): void;
  /** Starts playback with count-in when stopped, otherwise punches in or out. */
  toggleRecord(): void;
  /** Switch pattern at the next bar (immediately when stopped). */
  launchPattern(patternId: string): void;
  queuedPatternId: string | null;
  tap(): void;
  /** Smooth, audio-clock based; safe to call every frame. tick is within the current pattern. */
  position(): Position;
  /** Seconds from now until the next occurrence of a grid line (always more than 0). Stopped, it follows a free-running grid at the project tempo. */
  nextGridTime(ticks: number): number;
}

export const MIN_BPM = 40;
export const MAX_BPM = 240;
const CLOCK_MS = 25;
const AHEAD = 0.12;
const AHEAD_HIDDEN = 1.1;
/** After the page stutters, look further ahead for the rest of the run. */
const AHEAD_BUSY = 0.25;
const LEAD_IN = 0.06;
/** Notes that missed their moment by more than this are dropped rather than played in a clump. */
const TOO_LATE = 0.04;
/** After a longer stall (laptop sleep) the song resumes where it was. */
const STALL = 1;
const WINDOW = TICKS_PER_STEP / 2;

interface Segment { tick: number; time: number; bpm: number; swing: number }
/** base is the pass start as flattenProject counts it, so probability and backing line up with the export. */
export interface LivePass { start: number; base: number; patternId: string; song: boolean; songIndex: number; repeat: number }

let running = false;
let starting = false;
let segments: Segment[] = [];
let passes: LivePass[] = [];
let frontier = 0;
let ahead = AHEAD;
let sounding: { handle: VoiceHandle; start: number; end: number }[] = [];
let visuals: { tick: number; timer: ReturnType<typeof setTimeout> }[] = [];

/* ---------- time ---------- */

/** How long after its context time a sound reaches the ears. */
function outputDelay(): number {
  const l = engine.ctx?.outputLatency;
  return l && Number.isFinite(l) ? Math.min(0.4, l) : 0;
}
/** The audio clock moves in blocks (up to 40 ms on some machines). This follows it on the page clock, for anything that is seen or played by hand. */
let clockLead = -Infinity;
function smoothNow(): number {
  const page = performance.now() / 1000, raw = engine.now() - page;
  // The latest reading in a block is the truest. Creep back slowly for clock drift; start afresh after a pause.
  clockLead = Math.abs(raw - clockLead) > 0.1 ? raw : Math.max(raw, clockLead - 0.00002);
  return page + clockLead;
}
function segmentWhere(test: (s: Segment) => boolean): Segment {
  for (let i = segments.length - 1; i > 0; i--) if (test(segments[i])) return segments[i];
  return segments[0];
}
function timeOf(tick: number): number {
  const s = segmentWhere((x) => x.tick <= tick);
  return s.time + (warpTick(tick, s.swing) - warpTick(s.tick, s.swing)) * secondsPerTick(s.bpm);
}
function tickAt(time: number): number {
  const s = segmentWhere((x) => x.time <= time);
  return unwarpTick(warpTick(s.tick, s.swing) + (time - s.time) / secondsPerTick(s.bpm), s.swing);
}

/* ---------- arrangement ---------- */

const findPattern = (p: Project, id: string) => p.patterns.find((x) => x.id === id);
const playableSong = (p: Project) => p.song.some((slot) => findPattern(p, slot.patternId));
const slotRepeats = (n: number) => Math.max(1, Math.round(n));

/** What plays from 'at' on. 'prev' is null when starting. */
function choosePass(prev: LivePass | null, at: number): LivePass {
  const s = getState(), p = s.project, queued = transport.queuedPatternId;
  if (!s.songMode || queued || !playableSong(p)) {
    const id = queued ?? s.patternId;
    return { start: at, base: at, patternId: findPattern(p, id) ? id : p.patterns[0]?.id ?? '', song: false, songIndex: 0, repeat: 0 };
  }
  const sameSlot = prev?.song && p.song[prev.songIndex]?.patternId === prev.patternId;
  let index = 0, repeat = 0;
  if (prev?.song) {
    if (sameSlot && prev.repeat + 1 < slotRepeats(p.song[prev.songIndex].repeats)) { index = prev.songIndex; repeat = prev.repeat + 1; }
    else index = prev.songIndex + 1;
  } else if (prev) index = Math.max(0, p.song.findIndex((slot) => slot.patternId === prev.patternId));
  if (index >= p.song.length) index = 0;
  while (!findPattern(p, p.song[index].patternId)) index = (index + 1) % p.song.length;
  let base = 0;
  for (let i = 0; i <= index; i++) {
    const pattern = findPattern(p, p.song[i].patternId);
    if (pattern) base += patternTicks(pattern) * (i < index ? slotRepeats(p.song[i].repeats) : repeat);
  }
  return { start: at, base, patternId: p.song[index].patternId, song: true, songIndex: index, repeat };
}

/** The pass that covers a bar line: the current one, or a new one when it ended or something else was asked for. */
function passFrom(prev: LivePass | null, at: number): LivePass {
  if (!prev) return choosePass(null, at);
  const s = getState(), pattern = findPattern(s.project, prev.patternId), wantSong = s.songMode && playableSong(s.project);
  if (!pattern || at - prev.start >= patternTicks(pattern) || transport.queuedPatternId && (prev.song || transport.queuedPatternId !== prev.patternId)) return choosePass(prev, at);
  if (!transport.queuedPatternId && (prev.song !== wantSong || (!prev.song && s.patternId !== prev.patternId))) return choosePass(prev, at);
  return prev;
}
function passAt(tick: number): LivePass | null {
  for (let i = passes.length - 1; i >= 0; i--) if (passes[i].start <= tick) return passes[i];
  return null;
}

/* ---------- scheduling ---------- */

function show(tick: number, time: number, run: () => void) {
  const entry = { tick, timer: setTimeout(() => { visuals = visuals.filter((v) => v !== entry); run(); }, Math.max(0, (time + outputDelay() - smoothNow()) * 1000)) };
  visuals.push(entry);
}

/** The moment a pass becomes audible the rest of the app follows it. */
function arrive(pass: LivePass) {
  if (pass.song) return;
  if (transport.queuedPatternId === pass.patternId) {
    transport.queuedPatternId = null;
    getState().set({ patternId: pass.patternId, songMode: false });
  }
}

function sound(e: TickNote, tick: number, now: number) {
  const time = timeOf(tick);
  if (time < now - TOO_LATE) return;
  const { id: _id, tick: _tick, ticks, ...options } = e;
  const duration = timeOf(tick + ticks) - time;
  const handle = engine.trigger({ ...options, time, duration });
  sounding.push({ handle, start: time, end: time + duration });
}

function scheduleWindow(from: number, to: number, now: number) {
  const { project, settings } = getState(), time = timeOf(from);
  if (from >= 0 && from % TICKS_PER_BAR === 0) {
    const prev = passes.at(-1) ?? null, pass = passFrom(prev, from);
    if (pass !== prev) passes.push(pass);
  }
  const pass = from >= 0 ? passes.at(-1) : undefined;
  if (from % PPQ === 0) {
    const beat = ((from / PPQ) % 4 + 4) % 4, local = pass ? from - pass.start : from;
    if ((from < 0 || settings.metronome) && time >= now - TOO_LATE) engine.click(time, beat === 0);
    show(from, time, () => bus.emit('beat', { beat, bar: Math.floor(local / TICKS_PER_BAR) }));
  }
  if (!pass) return;
  const local = from - pass.start;
  if (from % TICKS_PER_STEP === 0) {
    show(from, time, () => {
      if (local === 0) arrive(pass);
      bus.emit('step', { step: local / TICKS_PER_STEP, tick: local, patternId: pass.patternId, songIndex: pass.songIndex });
    });
  }
  const pattern = findPattern(project, pass.patternId), offset = pass.start - pass.base;
  if (pattern) {
    // Silent tracks are skipped here so they neither use voices nor light up the visuals.
    const solo = project.tracks.some((t) => t.solo), audible = new Set(project.tracks.filter((t) => (solo ? t.solo : true) && !t.mute).map((t) => t.id));
    for (const e of patternWindow(project, pattern, pass.base, local, local + to - from)) {
      const tick = e.tick + offset;
      if (audible.has(e.trackId ?? '') && !take.alreadyHeard(e.id, tick)) sound(e, tick, now);
    }
  }
  for (const e of backingWindow(project, from - offset, to - offset)) sound(e, e.tick + offset, now);
}

function schedule() {
  if (!running) return;
  const now = engine.now(), { bpm, swing } = getState().project, late = now - timeOf(frontier);
  if (late > STALL) segments = [{ tick: frontier, time: now + LEAD_IN, bpm, swing }];
  else if (late > 0) ahead = AHEAD_BUSY;
  const last = segments[segments.length - 1];
  if (last.bpm !== bpm || last.swing !== swing) {
    const next = { tick: frontier, time: timeOf(frontier), bpm, swing };
    if (last.tick === frontier) segments[segments.length - 1] = next; else segments.push(next);
  }
  const horizon = now + (typeof document !== 'undefined' && document.hidden ? AHEAD_HIDDEN : ahead);
  while (timeOf(frontier) < horizon) {
    const to = (Math.floor(frontier / WINDOW) + 1) * WINDOW;
    scheduleWindow(frontier, to, now);
    frontier = to;
  }
  // Keep a few seconds of history for the recorder and for screens that lag behind the sound.
  const old = tickAt(now - 4);
  while (segments.length > 1 && segments[1].tick < old) segments.shift();
  while (passes.length > 1 && passes[1].start < old) passes.shift();
  sounding = sounding.filter((v) => v.end > now);
  take.forget(frontier);
}

/** Take back everything that has not sounded yet (clicks included), so a launch just before the bar line still makes it. */
function rewind() {
  const now = engine.now();
  engine.cancelScheduled();
  frontier = Math.min(frontier, Math.floor(tickAt(now)) + 1);
  segments = segments.filter((s, i) => i === 0 || s.tick <= frontier);
  passes = passes.filter((p) => p.start < frontier);
  sounding = sounding.filter((v) => v.start <= now);
  visuals = visuals.filter((v) => { if (v.tick >= frontier) clearTimeout(v.timer); return v.tick < frontier; });
}

const clock = createClock(schedule);
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', schedule);

/* ---------- control ---------- */

function usedInstruments(p: Project): string[] {
  const ids = new Set<string>();
  for (const pattern of p.patterns) for (const t of p.tracks) for (const e of pattern.notes[t.id] ?? []) ids.add(e.i ?? t.instrumentId);
  for (const part of getBacking(p.backing.id)?.parts ?? []) if (!p.backing.mutedParts.includes(part.id)) ids.add(part.instrumentId);
  return [...ids];
}

function begin(countInBars: number, record: boolean) {
  const { bpm, swing } = getState().project;
  void engine.preload(usedInstruments(getState().project)).catch(() => { /* sounds then load on first use */ });
  running = true;
  ahead = AHEAD;
  frontier = -countInBars * TICKS_PER_BAR || 0;
  segments = [{ tick: frontier, time: engine.now() + LEAD_IN, bpm, swing }];
  passes = [];
  if (record) take.begin();
  getState().set({ playing: true, recording: record });
  bus.emit('transport:start', {});
  schedule();
  clock.start(CLOCK_MS);
}

function start(countInBars = 0, record = false) {
  if (running || starting) return;
  if (engine.ready) { begin(countInBars, record); return; }
  starting = true;
  engine.init().then(
    () => { if (starting) { starting = false; if (engine.ready) begin(countInBars, record); } },
    () => { starting = false; toast('Sound could not start. Click the page and try again.', 'error'); },
  );
}

let taps: number[] = [];

export const transport: Transport = {
  queuedPatternId: null,
  play() { start(); },
  stop() {
    starting = false;
    transport.queuedPatternId = null;
    if (running) {
      const now = engine.now();
      take.finish();
      running = false;
      clock.stop();
      engine.cancelScheduled();
      for (const v of sounding) if (v.start <= now) v.handle.release(now);
      sounding = [];
      for (const v of visuals) clearTimeout(v.timer);
      visuals = [];
      bus.emit('transport:stop', {});
    }
    const s = getState();
    if (s.playing || s.recording) s.set({ playing: false, recording: false });
  },
  toggle() { if (running || starting) transport.stop(); else start(); },
  toggleRecord() {
    const { recording, settings, set } = getState();
    if (!running) { start(settings.countIn, true); return; }
    if (recording && tickAt(engine.now()) < 0) { transport.stop(); return; }
    if (!recording) take.begin();
    set({ recording: !recording });
  },
  launchPattern(patternId) {
    const s = getState();
    if (!findPattern(s.project, patternId)) return;
    if (!running) { s.set({ patternId, songMode: false }); return; }
    const tick = tickAt(engine.now()), current = passAt(tick);
    const same = current && !current.song && current.patternId === patternId;
    transport.queuedPatternId = same ? null : patternId;
    if (same && s.patternId !== patternId) s.set({ patternId });
    // The next bar may already be on its way out: take it back and schedule it again.
    if (tick >= 0 && frontier > Math.ceil(tick / TICKS_PER_BAR) * TICKS_PER_BAR) rewind();
    schedule();
  },
  tap() {
    const now = performance.now(), last = taps.at(-1);
    if (last !== undefined && now - last > 2000) taps = [];
    taps = [...taps.slice(-7), now];
    if (taps.length < 3) return;
    const beat = (now - taps[0]) / (taps.length - 1);
    const bpm = Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(60000 / beat)));
    getState().edit((p) => { p.bpm = bpm; }, { key: 'bpm' });
  },
  position() {
    const s = getState();
    if (!running) return { playing: false, tick: 0, patternId: s.patternId, songIndex: 0, bar: 0, beat: 0 };
    const at = tickAt(smoothNow() - outputDelay()), pass = at >= 0 ? passAt(at) : null;
    if (!pass) return { playing: true, tick: 0, patternId: passes[0]?.patternId ?? choosePass(null, 0).patternId, songIndex: passes[0]?.songIndex ?? 0, bar: 0, beat: 0 };
    const pattern = findPattern(s.project, pass.patternId);
    const tick = pattern ? (at - pass.start) % patternTicks(pattern) : 0;
    return { playing: true, tick, patternId: pass.patternId, songIndex: pass.songIndex, bar: Math.floor(tick / TICKS_PER_BAR), beat: Math.floor(tick / PPQ) % 4, repeat: pass.repeat };
  },
  nextGridTime(ticks) {
    const now = engine.now(), grid = Math.max(1, ticks), soon = now + 0.001;
    if (running) {
      let line = Math.floor(tickAt(soon) / grid) * grid + grid;
      while (timeOf(line) <= soon) line += grid;
      return timeOf(line) - now;
    }
    const { bpm, swing } = getState().project, spt = secondsPerTick(bpm);
    let line = Math.floor(unwarpTick(soon / spt, swing) / grid) * grid + grid;
    while (warpTick(line, swing) * spt <= soon) line += grid;
    return warpTick(line, swing) * spt - now;
  },
};

const take = createRecorder({
  isRunning: () => running,
  now: () => engine.now(),
  heardNow: () => smoothNow() - outputDelay(),
  tickAt,
  /** Which pattern a tick belongs to, including the bar that is about to start. */
  locate(tick) {
    let pass = passAt(tick);
    if (!pass) return null;
    let pattern = findPattern(getState().project, pass.patternId);
    if (pattern && tick - pass.start >= patternTicks(pattern)) {
      pass = passFrom(pass, pass.start + patternTicks(pattern));
      pattern = findPattern(getState().project, pass.patternId);
    }
    return pattern ? { patternId: pattern.id, tick: Math.max(0, tick - pass.start) % patternTicks(pattern), length: patternTicks(pattern) } : null;
  },
});

export const recorder = {
  /** The dispatcher reports every performed note here, always. When recording it lands in the armed track (melodic note with that track's instrument) or the 'pads' track; it always feeds the rolling "Catch that!" buffer. Returns a function to call on release. */
  noteOn: take.noteOn,
  /** Turn the last few bars played into a new pattern. Returns its id, or null if nothing was played. */
  catchThat: take.catchThat,
};

// Another project was opened: nothing that is playing or remembered belongs to it.
let projectId = getState().project.id;
useStore.subscribe((s) => {
  if (s.project.id === projectId) return;
  projectId = s.project.id;
  transport.stop();
  take.clear();
});
