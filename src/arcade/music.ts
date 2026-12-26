/** Look-ahead music player for games. Tells the time in beats as the player hears them. No DOM and no globals, so it runs in tests with a fake port. */
import { PPQ, type TriggerOptions } from '../types';
import type { MusicClock, Song } from './types';

export interface MusicPort {
  /** Audio clock, seconds. */
  now(): number;
  /** Seconds from scheduling to hearing, plus the player's own calibration. */
  latency(): number;
  trigger(o: TriggerOptions): void;
  click(time: number, accent: boolean): void;
  /** Drop scheduled notes that have not started. */
  cancel(): void;
}
/** A stretch of one song at one tempo. */
interface Pass { song: Song; from: number; to: number; /** Song beat at 'from'. */ offset: number; time: number; spb: number; loop: boolean; onEnd?: () => void }
const AHEAD = 0.15, START = 0.09;

export class MusicPlayer implements MusicClock {
  private passes: Pass[] = [];
  private scheduled = 0;
  private rate = 1;
  private levels = new Map<string, number>();
  private listeners = new Set<(beat: number) => void>();
  private lastBeat = -Infinity;
  private held: number | null = null; // heard beat while paused
  private waiting: { song: Song; loop: boolean; onEnd?: () => void } | null = null;
  constructor(private port: MusicPort) {}

  get playing(): boolean { return this.passes.length > 0; }
  private passAt(beat: number): Pass | undefined { return this.passes.find((p) => beat < p.to) ?? this.passes.at(-1); }
  get song(): Song | null { return this.passAt(this.beat)?.song ?? null; }
  get bpm(): number { const p = this.passAt(this.beat); return p ? 60 / p.spb : 120; }
  get beat(): number { return this.held ?? this.beatAgo(0); }
  get songBeat(): number { const b = this.beat, p = this.passAt(b); return p ? Math.max(0, p.offset + b - p.from) : 0; }

  private beatAt(time: number): number {
    const p = [...this.passes].reverse().find((x) => time >= x.time) ?? this.passes[0];
    return p ? p.from + (time - p.time) / p.spb : 0;
  }
  beatAgo(ago: number): number { return this.held ?? this.beatAt(this.port.now() - this.port.latency() - ago); }
  timeOf(beat: number): number { const p = this.passAt(beat); return p ? p.time + (beat - p.from) * p.spb : this.port.now(); }
  error(ago: number, target: number): number { const p = this.passAt(target); return p ? (this.beatAgo(ago) - target) * p.spb : 0; }

  play(song: Song, o: { loop?: boolean; countIn?: number; onEnd?: () => void } = {}): void {
    this.port.cancel();
    const count = o.countIn ?? 0, spb = 60 / (song.bpm * this.rate);
    this.levels.clear(); this.waiting = null; this.held = null;
    this.passes = [{ song, from: 0, to: song.beats, offset: 0, time: this.port.now() + START + count * spb, spb, loop: o.loop ?? true, onEnd: o.onEnd }];
    this.scheduled = -count; this.lastBeat = -count - 1;
    this.pump();
  }
  queue(song: Song, o: { at?: 'bar' | 'end'; loop?: boolean; onEnd?: () => void } = {}): void {
    const last = this.passes.at(-1);
    if (!last) { this.play(song, o); return; }
    this.waiting = { song, loop: o.loop ?? true, onEnd: o.onEnd };
    if ((o.at ?? 'bar') === 'bar') {
      const bar = last.song.bar ?? 4, inSong = last.offset + Math.max(this.scheduled, last.from) - last.from;
      last.to = Math.min(last.to, last.from + Math.ceil(inSong / bar - 1e-6) * bar - last.offset);
      if (last.to <= last.from) last.to = last.from + bar;
      last.onEnd = undefined;
    }
  }
  stop(): void { this.port.cancel(); this.passes = []; this.waiting = null; this.held = null; }
  level(partId: string, value: number): void { this.levels.set(partId, Math.min(1.5, Math.max(0, value))); }
  setRate(rate: number): void {
    const next = Math.min(3, Math.max(0.25, rate));
    if (next === this.rate) return;
    this.rate = next;
    if (this.held === null && this.passes.length) { const beat = this.beatAt(this.port.now()); this.port.cancel(); this.rebase(beat, this.port.now()); }
  }
  /** Continue from a beat at a given time with the current rate. */
  private rebase(beat: number, time: number): void {
    const at = this.passAt(beat);
    if (!at) return;
    let t = time;
    this.passes = this.passes.slice(this.passes.indexOf(at)).map((p, i) => {
      const from = i === 0 ? beat : p.from, spb = 60 / (p.song.bpm * this.rate), next = { ...p, from, offset: p.offset + from - p.from, time: t, spb };
      t += (p.to - from) * spb;
      return next;
    });
    this.scheduled = beat;
  }
  onBeat(fn: (beat: number) => void): () => void { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }

  /* ---- driven by the host ---- */
  pause(): void { if (this.held !== null || !this.passes.length) return; this.held = this.beat; this.port.cancel(); }
  resume(): void { if (this.held === null) return; const b = this.held; this.held = null; this.rebase(b, this.port.now() + START); }

  /** Call about every 25 ms. */
  pump(): void {
    if (this.held !== null || !this.passes.length) return;
    const now = this.port.now(), limit = now + AHEAD;
    for (let guard = 0; guard < 64; guard++) {
      const p = this.passAt(this.scheduled);
      if (!p) return;
      const until = Math.min(p.to, p.from + (limit - p.time) / p.spb);
      if (until > this.scheduled) { this.schedule(p, this.scheduled, until, now); this.scheduled = until; }
      if (this.scheduled < p.to - 1e-9) break;
      if (this.passes.at(-1) !== p) { this.scheduled = p.to; continue; }
      const next = this.waiting ?? (p.loop ? { song: p.song, loop: true, onEnd: p.onEnd } : null);
      this.waiting = null;
      if (!next) break;
      this.passes.push({ ...next, from: p.to, to: p.to + next.song.beats, offset: 0, time: p.time + (p.to - p.from) * p.spb, spb: 60 / (next.song.bpm * this.rate) });
      this.scheduled = p.to;
    }
  }
  private schedule(p: Pass, a: number, b: number, now: number): void {
    const at = (beat: number) => Math.max(now, p.time + (beat - p.from) * p.spb), bar = p.song.bar ?? 4;
    for (let c = Math.ceil(a - 1e-9); c < Math.min(0, b); c++) this.port.click(at(c), c % bar === 0);
    const lo = (a - p.from + p.offset) * PPQ, hi = (b - p.from + p.offset) * PPQ;
    for (const part of p.song.parts) {
      const level = part.volume * (this.levels.get(part.id) ?? 1);
      if (level < 0.005) continue;
      for (const n of part.notes) {
        if (n.t < lo - 1e-6 || n.t >= hi - 1e-6) continue;
        this.port.trigger({
          instrumentId: n.i ?? part.instrumentId, note: n.n, velocity: n.v, gain: level * (n.x?.gain ?? 1), pan: part.pan, reverb: part.reverb, delay: part.delay,
          pitch: n.x?.pitch, trackId: 'backing', time: at(p.from - p.offset + n.t / PPQ), duration: Math.max(0.04, (n.d / PPQ) * p.spb),
        });
      }
    }
  }
  /** Call every frame: beat callbacks, song ends, and forgetting what was played. */
  tick(): void {
    if (this.held !== null || !this.passes.length) return;
    const b = this.beat, end = this.passes.at(-1)!;
    const top = end.loop || this.waiting ? Infinity : end.to - 1e-6; // the last song's end is not a beat
    for (let n = Math.max(Math.floor(this.lastBeat) + 1, Math.floor(b) - 4); n <= Math.floor(Math.min(b, top)); n++) { this.lastBeat = n; for (const fn of [...this.listeners]) fn(n); }
    while (this.passes.length && b >= this.passes[0].to) {
      const done = this.passes[0], last = this.passes.length === 1;
      if (last && (done.loop || this.waiting)) return; // the next pass is about to be added
      this.passes.shift();
      if (last) this.stop();
      done.onEnd?.();
      if (last) return;
    }
  }
}
