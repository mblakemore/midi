/** One run through a lesson: clock, backing, waiting, looping and judging. No React and no globals, so it can be tested with a fake clock. */
import { chordNotes } from '../music/theory';
import { PPQ, TICKS_PER_BAR, type PadAction, type TriggerOptions } from '../types';
import type { LearnLesson } from './dsl';
import { addStray, addVerdict, easeFor, emptyTally, judge, matchHit, type LessonMode, type RunNote, type Tally, type Verdict } from './judge';

export interface SessionPort {
  /** Audio clock in seconds. */
  now(): number;
  /** Seconds between scheduling a sound and hearing it. */
  latency(): number;
  trigger(o: TriggerOptions): void;
  click(time: number, accent: boolean): void;
  /** Drop everything scheduled but not yet heard. */
  cancel(): void;
}
export interface SessionOptions {
  mode: LessonMode;
  speed: number;
  /** Whole bars, end not included. */
  loop: { from: number; to: number } | null;
  metronome: boolean;
  backing: number; // 0..1.5
  /** Extra seconds the player tends to be late by, from the timing test. */
  calibration: number;
}
export interface SessionEvents {
  judged?(note: RunNote, verdict: Verdict): void;
  stray?(pad: number): void;
  /** Watch mode reached a note. */
  shown?(note: RunNote): void;
  looped?(): void;
  finished?(): void;
}
export type SessionState = 'idle' | 'running' | 'paused' | 'done';

const AHEAD = 0.14; // seconds of backing scheduled in advance
const START_DELAY = 0.08;
/** Practice mode accepts the right pad this many ticks early. */
const EAGER_TICKS = PPQ / 2;

export class LessonSession {
  readonly notes: RunNote[];
  readonly barTicks: number;
  readonly beatTicks: number;
  readonly totalTicks: number;
  readonly ease: number;
  tally: Tally = emptyTally();
  state: SessionState = 'idle';
  /** Tick we are waiting at in practice mode, or null while time flows. */
  waitingAt: number | null = null;
  options: SessionOptions;

  private anchorTick = 0;
  private anchorTime = 0;
  private scheduled = 0; // everything before this tick has been handed to the audio engine
  private backing: { t: number; d: number; o: TriggerOptions }[];
  private shownUpTo = 0;

  constructor(readonly lesson: LearnLesson, options: SessionOptions, private port: SessionPort, private events: SessionEvents = {}) {
    this.options = options;
    this.barTicks = lesson.barTicks ?? TICKS_PER_BAR;
    this.beatTicks = lesson.beatTicks ?? PPQ;
    this.totalTicks = lesson.bars * this.barTicks;
    this.ease = easeFor(lesson.level);
    this.notes = lesson.notes.map((n, index) => ({ ...n, index, verdict: null, offset: 0 }));
    this.backing = (lesson.backingParts ?? []).flatMap((p) => p.notes.map((n) => ({
      t: n.t, d: n.d, o: { instrumentId: p.instrumentId, note: n.n, velocity: n.v, gain: p.volume, pan: p.pan, reverb: p.reverb, trackId: 'backing' },
    }))).sort((a, b) => a.t - b.t);
  }

  get secondsPerTick(): number { return 60 / (this.lesson.bpm * this.options.speed * PPQ); }
  private get from(): number { return this.options.loop ? this.options.loop.from * this.barTicks : 0; }
  private get to(): number { return this.options.loop ? Math.min(this.totalTicks, this.options.loop.to * this.barTicks) : this.totalTicks; }
  private rawTick(time: number): number { return this.anchorTick + (time - this.anchorTime) / this.secondsPerTick; }
  private timeOf(tick: number): number { return this.anchorTime + (tick - this.anchorTick) * this.secondsPerTick; }

  /** Where the music is for the listener's ears, in ticks. Negative during the count-in. */
  position(time = this.port.now()): number {
    if (this.state !== 'running') return this.anchorTick;
    if (this.waitingAt !== null) return this.waitingAt;
    const tick = this.rawTick(time - this.port.latency());
    const hold = this.holdTick();
    return hold !== null ? Math.min(hold, tick) : tick;
  }

  /** In practice mode: the earliest note still to be played. */
  private holdTick(): number | null {
    if (this.options.mode !== 'practice') return null;
    const n = this.notes.find((x) => !x.verdict && x.t >= this.from && x.t < this.to);
    return n ? n.t : null;
  }
  /** Notes to play next: all pads that share the earliest unplayed tick. */
  upcoming(): RunNote[] {
    const first = this.notes.find((x) => !x.verdict && x.t >= this.from && x.t < this.to);
    return first ? this.notes.filter((x) => !x.verdict && x.t === first.t) : [];
  }

  start(): void {
    this.tally = emptyTally();
    this.reset(this.from, this.to);
    this.leadIn();
    this.state = 'running';
    this.pump();
  }
  private reset(from: number, to: number) { for (const n of this.notes) if (n.t >= from && n.t < to) { n.verdict = null; n.offset = 0; } }
  /** Practice slides in quickly and silently; playing along gets a full bar of clicks. */
  private leadIn(): void {
    const beats = this.options.mode === 'practice' ? 2 : Math.max(3, Math.round(this.barTicks / this.beatTicks));
    this.anchor(this.from - beats * this.beatTicks, this.port.now() + START_DELAY);
    this.shownUpTo = this.from;
  }
  private anchor(tick: number, time: number) { this.anchorTick = tick; this.anchorTime = time; this.scheduled = tick; this.waitingAt = null; }

  pause(): void {
    if (this.state !== 'running') return;
    const at = this.position();
    this.port.cancel();
    this.state = 'paused';
    this.anchor(at, 0);
  }
  /** Rewinds two beats so there is time to get back in. */
  resume(): void {
    if (this.state !== 'paused') return;
    const at = Math.max(this.from - 2 * this.beatTicks, this.anchorTick - 2 * this.beatTicks);
    this.state = 'running';
    this.anchor(at, this.port.now() + START_DELAY);
    this.pump();
  }
  stop(): void { if (this.state === 'running') this.port.cancel(); this.state = 'idle'; this.waitingAt = null; this.anchorTick = this.from; }

  setSpeed(speed: number): void {
    if (this.state !== 'running' || this.waitingAt !== null) { this.options = { ...this.options, speed }; return; }
    const now = this.port.now(), tick = this.rawTick(now), scheduled = this.scheduled;
    this.port.cancel();
    this.options = { ...this.options, speed };
    this.anchor(tick, now);
    // Anything already heard stays heard; the rest is scheduled again at the new speed.
    this.scheduled = Math.min(scheduled, tick);
  }

  /** Call about every 25 ms. */
  pump(): void {
    if (this.state !== 'running') return;
    const now = this.port.now();
    const heard = this.rawTick(now - this.port.latency());
    const hold = this.holdTick();

    if (hold !== null && this.waitingAt === null && heard >= hold) this.waitingAt = hold;
    if (this.waitingAt !== null) return;

    if (this.options.mode === 'play') this.markMissed(heard);
    if (this.options.mode === 'watch') this.showNotes(heard);

    if (heard >= this.to && !this.awaitingLateHits(heard)) {
      if (this.options.loop) { this.reset(this.from, this.to); this.leadIn(); this.events.looped?.(); }
      else { this.state = 'done'; this.anchorTick = this.to; this.events.finished?.(); return; }
    }

    const limit = Math.min(this.rawTick(now + AHEAD), hold ?? Infinity, this.to);
    if (limit > this.scheduled) { this.schedule(this.scheduled, limit, now); this.scheduled = limit; }
  }
  private awaitingLateHits(heard: number) {
    return this.options.mode === 'play' && this.notes.some((n) => !n.verdict && n.t >= this.from && n.t < this.to) && heard < this.to + 0.3 / this.secondsPerTick;
  }
  private markMissed(heard: number) {
    const reach = (0.15 * this.ease) / this.secondsPerTick;
    for (const n of this.notes) {
      if (n.t >= this.to || n.t + reach >= heard) break;
      if (n.t < this.from || n.verdict) continue;
      n.verdict = 'miss';
      addVerdict(this.tally, 'miss');
      this.events.judged?.(n, 'miss');
    }
  }
  private showNotes(heard: number) {
    for (const n of this.notes) if (n.t >= this.shownUpTo && n.t <= heard && n.t < this.to) { n.verdict = 'perfect'; this.events.shown?.(n); }
    this.shownUpTo = Math.max(this.shownUpTo, Math.floor(heard) + 1);
  }

  private schedule(a: number, b: number, now: number) {
    const spt = this.secondsPerTick;
    const at = (tick: number) => Math.max(now, this.timeOf(tick));
    const { mode, metronome, backing } = this.options;
    for (let beat = Math.ceil(a / this.beatTicks); beat * this.beatTicks < b; beat++) {
      const t = beat * this.beatTicks;
      const counting = t < this.from && mode !== 'practice';
      if (counting || (metronome && t >= this.from)) this.port.click(at(t), ((t % this.barTicks) + this.barTicks) % this.barTicks === 0);
    }
    if (backing > 0) for (const n of this.backing) {
      if (n.t >= b) break;
      if (n.t >= a && n.t >= this.from) this.port.trigger({ ...n.o, gain: (n.o.gain ?? 1) * backing, time: at(n.t), duration: n.d * spt });
    }
    if (mode === 'watch') for (const n of this.notes) {
      if (n.t >= b) break;
      if (n.t >= a && n.t >= this.from) for (const o of notesOf(this.lesson, n.pad)) this.port.trigger({ ...o, time: at(n.t), duration: Math.max(0.25, (n.d ?? 48) * spt * 0.95) });
    }
  }

  /** A pad was hit. ago is how many seconds earlier than now it happened. */
  hit(pad: number, ago = 0): void {
    if (this.state !== 'running' || this.options.mode === 'watch' || !this.lesson.pads[pad]) return;
    if (this.options.mode === 'practice') this.practiceHit(pad); else this.playHit(pad, ago);
  }
  private practiceHit(pad: number) {
    const next = this.upcoming();
    const note = next.find((n) => n.pad === pad);
    const heard = this.position();
    if (!note) {
      // Touching a pad that was just played correctly is not a mistake.
      if (next.length && heard >= next[0].t - EAGER_TICKS) { addStray(this.tally); this.events.stray?.(pad); }
      return;
    }
    if (heard < note.t - EAGER_TICKS) return;
    note.offset = this.waitingAt !== null ? 0 : (heard - note.t) * this.secondsPerTick;
    note.verdict = Math.abs(note.offset) <= 0.09 ? 'perfect' : 'good';
    addVerdict(this.tally, note.verdict);
    if (this.waitingAt !== null && next.length === 1) this.anchor(note.t, this.port.now());
    this.events.judged?.(note, note.verdict);
    this.pump();
  }
  private playHit(pad: number, ago: number) {
    const spt = this.secondsPerTick;
    const tick = this.rawTick(this.port.now() - ago - this.port.latency() - this.options.calibration);
    const found = matchHit(this.notes.filter((n) => n.t >= this.from && n.t < this.to), pad, tick, spt, this.ease);
    if (!found) {
      if (tick >= this.from) { addStray(this.tally); this.events.stray?.(pad); }
      return;
    }
    const verdict = judge(found.offset, this.ease) as Verdict;
    found.note.verdict = verdict;
    found.note.offset = found.offset;
    addVerdict(this.tally, verdict);
    this.events.judged?.(found.note, verdict);
  }
}

/** Kits and full chords are louder than single notes; this evens out the lesson pads. */
export const padGain = (a: PadAction): number => (a.type === 'chord' ? 0.8 : a.type === 'sound' && a.instrumentId.startsWith('kit:') ? 0.72 : 1);

/** What a lesson pad sounds like when the computer plays it. */
export function notesOf(lesson: LearnLesson, pad: number): TriggerOptions[] {
  const a = lesson.pads[pad]?.action;
  if (a?.type === 'sound') return [{ instrumentId: a.instrumentId, note: a.note ?? 60, velocity: 0.85, gain: padGain(a) }];
  if (a?.type === 'note') return [{ instrumentId: a.instrumentId, note: a.note, velocity: 0.85, reverb: 0.15 }];
  if (a?.type === 'chord') return chordNotes(a.root, a.quality, a.inversion ?? 0).map((note) => ({ instrumentId: a.instrumentId, note, velocity: 0.8, gain: padGain(a), reverb: 0.15 }));
  return [];
}

export const lessonInstruments = (lesson: LearnLesson): string[] => [...new Set([
  ...Object.values(lesson.pads).flatMap(({ action }) => ('instrumentId' in action ? [action.instrumentId] : [])),
  ...(lesson.backingParts ?? []).map((p) => p.instrumentId),
])];
