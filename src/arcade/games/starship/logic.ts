/** The rules of Starship Meridian. Pure: a mission is a row of stages, each a small machine that eats time, knobs and hits and gives events. */
import type { Rng } from '../../../music/rng';
import type { Difficulty, Stars } from '../../types';

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
/** seconds and beat come from the music clock, so slow frames change nothing. */
export interface Tick { dt: number; beat: number; spb: number; k1: number; k2: number; f1: number; f2: number }
export interface Hit { pad: number; beat: number; /** Seconds from the nearest beat, + is late. */ error: number }
export type Ev =
  | { type: 'call'; pads: number[]; again: boolean } | { type: 'system'; pad: number } | { type: 'wrong'; pad: number; hint?: 'up' | 'down' }
  | { type: 'green'; on: boolean } | { type: 'lit' } | { type: 'count'; n: number } | { type: 'separate'; n: number; error: number; clean: boolean } | { type: 'late'; error: number } | { type: 'missed' }
  | { type: 'shot'; pad: number; beat: boolean; chain: number; hits: number[] } | { type: 'empty'; pad: number } | { type: 'nova'; hits: number[] } | { type: 'overcharge' }
  | { type: 'spawn'; id: number } | { type: 'impact'; id: number } | { type: 'dodge'; id: number } | { type: 'crystal'; id: number }
  | { type: 'show'; pad: number; i: number } | { type: 'turn' } | { type: 'echo'; pad: number; i: number } | { type: 'cracked'; left: number } | { type: 'round'; n: number }
  | { type: 'play' } | { type: 'locked'; pad: number; left: number } | { type: 'chord' } | { type: 'jump' } | { type: 'scrape' } | { type: 'ring'; clean: boolean } | { type: 'exit' }
  | { type: 'marker'; n: number; clean: boolean } | { type: 'bump' } | { type: 'contact' } | { type: 'clamp'; n: number; clean: boolean } | { type: 'docked' }
  | { type: 'bolt'; id: number } | { type: 'block'; column: number; perfect: boolean } | { type: 'zap'; column: number }
  | { type: 'hurt'; amount: number } | { type: 'heal'; amount: number } | { type: 'score'; points: number };

export const WINDOW: Record<Difficulty, [number, number]> = { chill: [0.09, 0.22], normal: [0.055, 0.13], expert: [0.04, 0.09] };

export abstract class Stage {
  abstract readonly id: 'checklist' | 'throttle' | 'staging' | 'field' | 'giant' | 'chord' | 'tunnel' | 'dock' | 'clamps' | 'repair' | 'shield';
  done = false; /** Attempts that counted: good and all. */ good = 0; all = 0;
  protected out: Ev[] = [];
  private from: number | null = null;
  /** Beats since this stage began. */
  protected at(beat: number): number { this.from ??= beat; return beat - this.from; }
  protected get base(): number { return this.from ?? 0; }
  constructor(protected d: Difficulty) {}
  drain(): Ev[] { const e = this.out; this.out = []; return e; }
  protected mark(ok: boolean, points = 0): void { this.all++; if (ok) this.good++; if (points) this.out.push({ type: 'score', points }); }
  protected hurt(amount: number): void { this.out.push({ type: 'hurt', amount: amount * ({ chill: 0.5, normal: 1, expert: 1.5 })[this.d] }); }
  protected onBeat(error: number): 0 | 1 | 2 { const e = Math.abs(error), [p, g] = WINDOW[this.d]; return e <= p ? 2 : e <= g ? 1 : 0; }
  abstract step(t: Tick): void;
  hit(_h: Hit): void { /* most stages listen */ }
  button(_id: 'A' | 'B'): void { /* few stages need it */ }
}

/* ---------- Launch ---------- */
/** The ship calls systems, one at first and then as little runs to remember. */
export class Checklist extends Stage {
  readonly id = 'checklist'; calls: number[][]; call = 0; step_ = 0; on: number[] = []; wrong = 0; waited = 0; private announced = -1; private quiet = 0;
  constructor(d: Difficulty, rng: Rng, systems = 8) {
    super(d);
    const order = Array.from({ length: systems }, (_, i) => i).sort(() => rng() - 0.5), sizes = d === 'chill' ? [1, 1, 1, 1, 2] : d === 'normal' ? [1, 1, 1, 2, 3] : [1, 2, 2, 3];
    this.calls = sizes.map((n) => order.splice(0, n));
  }
  get next(): number { return this.calls[this.call]?.[this.step_] ?? -1; }
  /** Show the pad? Always for single calls, after a wait for runs. */
  get help(): boolean { return this.d === 'expert' ? this.waited > 6 : this.calls[this.call]?.length === 1 || this.waited > (this.d === 'chill' ? 1.2 : 3); }
  step(t: Tick): void {
    this.at(t.beat); this.waited += t.dt; this.quiet += t.dt;
    if (this.announced !== this.call && this.quiet > 0.7) { this.announced = this.call; this.waited = 0; this.out.push({ type: 'call', pads: this.calls[this.call], again: false }); }
    else if (this.waited > 9) { this.waited = 3.1; this.out.push({ type: 'call', pads: this.calls[this.call].slice(this.step_), again: true }); }
  }
  hit(h: Hit): void {
    if (this.done || this.announced !== this.call || this.on.includes(h.pad)) return;
    if (h.pad !== this.next) { if (h.pad < 8) { this.wrong++; this.mark(false); this.hurt(3); this.out.push({ type: 'wrong', pad: h.pad }); } return; }
    this.on.push(h.pad); this.step_++; this.waited = 0; this.mark(true, 200); this.out.push({ type: 'system', pad: h.pad });
    if (this.step_ >= this.calls[this.call].length) { this.call++; this.step_ = 0; this.quiet = 0; if (this.call >= this.calls.length) this.done = true; }
  }
  button(id: 'A' | 'B'): void { if (id === 'A' && this.announced === this.call) this.out.push({ type: 'call', pads: this.calls[this.call].slice(this.step_), again: true }); }
}
/** Hold the engine note on the called note while the target climbs. */
export class Throttle extends Stage {
  readonly id = 'throttle'; rpm = 0; target = 0.3; charge = 0; heat = 0; inside = false; readonly width: number; private total = 0; private green = 0;
  constructor(d: Difficulty, private seconds: number, private steps: number[] = [0.35, 0.5, 0.62, 0.55, 0.78]) { super(d); this.width = { chill: 0.13, normal: 0.095, expert: 0.06 }[d]; }
  step(t: Tick): void {
    if (this.done) return;
    this.at(t.beat);
    this.rpm += (t.f1 - this.rpm) * (1 - Math.exp(-t.dt * 5));
    const want = this.steps[Math.min(this.steps.length - 1, Math.floor(this.charge * this.steps.length))]; this.target += (want - this.target) * (1 - Math.exp(-t.dt * 1.6));
    const off = this.rpm - this.target, inside = Math.abs(off) <= this.width;
    if (inside !== this.inside) { this.inside = inside; this.out.push({ type: 'green', on: inside }); }
    if (inside) { this.charge = clamp(this.charge + t.dt / this.seconds); this.heat = Math.max(0, this.heat - t.dt * 0.6); } else { this.charge = clamp(this.charge - (this.d === 'expert' ? 0.02 : 0) * t.dt); this.heat = clamp(this.heat + (off > 0 ? t.dt * 0.34 : -t.dt * 0.3)); }
    if (this.heat >= 1) { this.heat = 0.55; this.hurt(6); }
    // Searching for the first few seconds is learning, not a mistake.
    if (this.charge > 0.04) { this.total += t.dt; if (inside) this.green += t.dt; }
    if (this.charge >= 1) { this.done = true; this.all = 10; this.good = Math.round(10 * clamp(1.12 * this.green / Math.max(0.1, this.total))); this.out.push({ type: 'lit' }, { type: 'score', points: this.good * 150 }); }
  }
}
/** 3, 2, 1, now. A miss only means another count. */
export class Staging extends Stage {
  readonly id = 'staging'; n = 0; next = 0; private told = -99; private hitAt = -99;
  constructor(d: Difficulty, private times = 3) { super(d); }
  /** Beats until the release. */
  left(beat: number): number { return this.next - beat; }
  step(t: Tick): void {
    if (this.done) return;
    if (!this.next) { this.at(t.beat); this.next = Math.ceil(t.beat / 4) * 4 + 8; }
    const left = this.next - t.beat, n = Math.ceil(left - 1e-6);
    if (n !== this.told && n >= 1 && n <= 3) { this.told = n; this.out.push({ type: 'count', n }); }
    if (left < -WINDOW[this.d][1] / t.spb - 0.15) { this.mark(false); this.hurt(4); this.out.push({ type: 'missed' }); this.again(); }
  }
  private again(): void { this.next += 8; this.told = -99; }
  hit(h: Hit): void {
    if (this.done || !this.next || h.beat - this.hitAt < 0.3) return;
    this.hitAt = h.beat;
    const off = h.beat - this.next; if (Math.abs(off) > 1.4) return;
    const g = Math.abs(off) < 0.5 ? this.onBeat(h.error) : 0;
    if (!g) { this.mark(false); this.hurt(3); this.out.push({ type: 'late', error: off }); this.again(); return; }
    this.n++; this.mark(true, g === 2 ? 800 : 500); this.out.push({ type: 'separate', n: this.n, error: h.error, clean: g === 2 });
    if (this.n >= this.times) this.done = true; else this.again();
  }
}

/* ---------- Debris ---------- */
/** Half the window at distance 1. The grid of 4 by 4 cells covers x and y from -1 to 1 of it. */
export const SPREAD = 0.62, FAR = 130, SIZE = 5;
export type RockKind = 'rock' | 'iron' | 'crystal';
export interface Rock { id: number; kind: RockKind; /** Where it starts and where it will cross the ship's plane. */ x0: number; y0: number; x1: number; y1: number; born: number; life: number; /** Now, seen from the ship. */ x: number; y: number; z: number; gone: boolean }
/** Pad under a point of the window, or -1 outside the grid. */
export const cellAt = (nx: number, ny: number): number => (Math.abs(nx) >= 1 || Math.abs(ny) >= 1 ? -1 : Math.floor((ny + 1) * 2) * 4 + Math.floor((nx + 1) * 2));
export const cellCentre = (pad: number): [number, number] => [((pad % 4) + 0.5) / 2 - 1, (Math.floor(pad / 4) + 0.5) / 2 - 1];
export const REACH = 13;

export class Field extends Stage {
  readonly id = 'field'; rocks: Rock[] = []; x = 0; y = 0; chain = 0; best = 0; power = 0; shots = 0; aimed = 0; kills = 0; crystals = 0; impacts = 0;
  private wave = 0; private count = 0; private ids = 0; private used: number[] = [];
  constructor(d: Difficulty, private rng: Rng, readonly beats: number, private busy = 1) { super(d); }
  progress(beat: number): number { return clamp(this.at(beat) / this.beats); }
  static screen(r: Rock): [number, number] { const s = SPREAD * Math.max(2, r.z); return [r.x / s, r.y / s]; }
  cell(r: Rock): number { return cellAt(...Field.screen(r)); }
  private spawn(kind: RockKind, beat: number): void {
    const { rng } = this; let pad = rng.int(0, 15);
    for (let i = 0; i < 8 && this.used.includes(pad); i++) pad = rng.int(0, 15);
    this.used = [...this.used.slice(-3), pad];
    const [cx, cy] = cellCentre(pad), s = SPREAD * FAR, aimAtShip = kind !== 'crystal';
    const tx = aimAtShip ? this.x + rng.range(-1.5, 1.5) : clamp(this.x + rng.pick([-1, 1]) * rng.range(5, 10), -REACH + 2, REACH - 2), ty = aimAtShip ? this.y + rng.range(-1.5, 1.5) : clamp(this.y + rng.range(-7, 7), -REACH + 3, REACH - 3);
    const r: Rock = { id: this.ids++, kind, x0: cx * s * 0.96 + this.x, y0: cy * s * 0.96 + this.y, x1: tx, y1: ty, born: beat, life: { chill: 11, normal: 9, expert: 7.5 }[this.d] * (kind === 'crystal' ? 1.1 : 1), x: 0, y: 0, z: FAR, gone: false };
    this.rocks.push(r); this.out.push({ type: 'spawn', id: r.id });
  }
  step(t: Tick): void {
    if (this.done) return;
    const at = this.at(t.beat), k = 1 - Math.exp(-t.dt * 4.5);
    this.x += ((t.k1 * 2 - 1) * REACH - this.x) * k; this.y += ((t.k2 * 2 - 1) * REACH - this.y) * k;
    // New rocks come on beats, thicker towards the end.
    while (this.wave < at && at < this.beats - 9) {
      const p = this.wave / this.beats, every = { chill: 4, normal: p < 0.25 ? 3 : p < 0.7 ? 2 : 1.5, expert: p < 0.3 ? 2 : 1.25 }[this.d] / this.busy;
      const n = this.count++, kind: RockKind = p > 0.4 && this.d !== 'chill' && n % 7 === 5 ? 'iron' : n % 6 === 3 ? 'crystal' : 'rock';
      this.spawn(kind, t.beat); this.wave += every;
    }
    for (const r of this.rocks) {
      if (r.gone) continue;
      const q = (t.beat - r.born) / r.life; r.z = FAR * (1 - q); r.x = r.x0 + (r.x1 - r.x0) * q - this.x; r.y = r.y0 + (r.y1 - r.y0) * q - this.y;
      if (r.z > 0) continue;
      r.gone = true; const near = Math.hypot(r.x, r.y);
      if (r.kind === 'crystal') { if (near < SIZE * 1.25) { this.crystals++; this.out.push({ type: 'crystal', id: r.id }, { type: 'heal', amount: 5 }, { type: 'score', points: 400 }); } }
      else if (near < SIZE) { this.impacts++; this.chain = 0; this.mark(false); this.hurt(r.kind === 'iron' ? 12 : 8); this.out.push({ type: 'impact', id: r.id }); }
      else { this.out.push({ type: 'dodge', id: r.id }); if (r.kind === 'iron') this.mark(true, 300); }
    }
    this.rocks = this.rocks.filter((r) => !r.gone);
    if (at >= this.beats) this.done = true;
  }
  hit(h: Hit): void {
    if (this.done) return;
    const on = this.onBeat(h.error) > 0, targets = this.rocks.filter((r) => r.kind === 'rock' && this.cell(r) === h.pad).sort((a, b) => a.z - b.z);
    this.shots++;
    if (!targets.length) { this.chain = 0; this.mark(false); this.out.push({ type: 'empty', pad: h.pad }); return; }
    this.aimed++; const dead = [targets[0]];
    if (on) {
      this.chain++; this.best = Math.max(this.best, this.chain);
      // A shot on the beat leaps to a second rock.
      const more = this.rocks.filter((r) => r.kind === 'rock' && r !== targets[0]).sort((a, b) => a.z - b.z)[0]; if (more && this.chain % 4 === 0) dead.push(more);
      if (this.power < 8 && ++this.power === 8) this.out.push({ type: 'overcharge' });
    } else this.chain = 0;
    this.destroy(dead); this.mark(true, on ? 150 + Math.min(16, this.chain) * 20 : 100);
    this.out.push({ type: 'shot', pad: h.pad, beat: on, chain: this.chain, hits: dead.map((r) => r.id) });
  }
  private destroy(list: Rock[]): void { for (const r of list) r.gone = true; this.kills += list.length; this.rocks = this.rocks.filter((r) => !r.gone); }
  button(id: 'A' | 'B'): void {
    if (id !== 'A' || this.power < 8 || this.done) return;
    const all = this.rocks.filter((r) => r.kind !== 'crystal'); this.power = 0; this.destroy(all);
    this.out.push({ type: 'nova', hits: all.map((r) => r.id) }, { type: 'score', points: 200 * all.length });
  }
}

/* ---------- Hear it, then play it: the giant rock and the reactor ---------- */
/** The machine plays a run on beats, then waits for the same run. */
abstract class Echo extends Stage {
  round = 0; run: number[] = []; shown = 0; got = 0; turn: 'show' | 'you' = 'show'; waited = 0; private start = -1; private fails = 0;
  protected abstract readonly miss: number;
  constructor(d: Difficulty, protected rng: Rng, readonly rounds: number[], private pads: number[], private gap = 1) { super(d); this.make(); }
  /** After a miss the run gets one shorter, so nobody is stuck. */
  private make(): void { const n = Math.max(2, this.rounds[this.round] - (this.d === 'expert' ? 0 : this.fails)); this.run = []; while (this.run.length < n) { const p = this.rng.pick(this.pads); if (p !== this.run.at(-1)) this.run.push(p); } }
  /** Help appears when the player hesitates. */
  get help(): number { return this.turn === 'you' && this.waited > { chill: 1, normal: 3.2, expert: 8 }[this.d] ? this.run[this.got] : -1; }
  step(t: Tick): void {
    if (this.done) return;
    this.at(t.beat); this.waited += t.dt;
    if (this.start < 0) { this.start = Math.ceil(t.beat + 0.6); this.shown = 0; this.got = 0; this.turn = 'show'; }
    if (this.turn === 'show') {
      while (this.shown < this.run.length && t.beat >= this.start + this.shown * this.gap) { this.out.push({ type: 'show', pad: this.run[this.shown], i: this.shown }); this.shown++; }
      if (this.shown === this.run.length && t.beat >= this.start + this.run.length * this.gap - 0.25) { this.turn = 'you'; this.waited = 0; this.out.push({ type: 'turn' }); }
    } else if (this.waited > 10) { this.fail(-1); this.waited = 0; }
  }
  private fail(pad: number): void { this.mark(false); this.hurt(this.miss); this.out.push({ type: 'wrong', pad }); this.fails++; if (this.d !== 'expert') this.make(); this.start = -1; this.turn = 'show'; this.shown = 0; this.got = 0; }
  hit(h: Hit): void {
    if (this.done || this.turn !== 'you' || !this.pads.includes(h.pad)) return;
    if (h.pad !== this.run[this.got]) { this.fail(h.pad); return; }
    this.waited = 0; this.mark(true, 150 + 50 * this.onBeat(h.error)); this.out.push({ type: 'echo', pad: h.pad, i: this.got++ });
    if (this.got < this.run.length) return;
    this.fails = 0; this.round++; this.out.push({ type: 'round', n: this.round }, { type: 'cracked', left: this.rounds.length - this.round });
    if (this.round >= this.rounds.length) this.done = true; else { this.make(); this.start = -1; }
  }
  button(id: 'A' | 'B'): void { if (id === 'A' && this.turn === 'you') { this.start = -1; this.turn = 'show'; } }
}
export class Giant extends Echo { readonly id = 'giant'; protected readonly miss = 5; constructor(d: Difficulty, rng: Rng) { super(d, rng, { chill: [3, 3], normal: [3, 4, 4], expert: [4, 5, 6] }[d], Array.from({ length: 16 }, (_, i) => i)); } }
export class Repair extends Echo { readonly id = 'repair'; protected readonly miss = 5; constructor(d: Difficulty, rng: Rng, rounds: number[]) { super(d, rng, d === 'chill' ? rounds.map((n) => Math.max(2, n - 1)) : d === 'expert' ? rounds.map((n) => n + 1) : rounds, [0, 1, 2, 3, 4, 5, 6, 7]); } }

/* ---------- Warp ---------- */
/** Two octaves of the C minor scale and a bit: one note per pad, low to high. */
export const NOTES = [48, 50, 51, 53, 55, 56, 58, 60, 62, 63, 65, 67, 68, 70, 72, 74];
/** Chords as pads. The first note is given. */
export const CHORDS: Record<'three' | 'four' | 'five', number[][]> = {
  three: [[0, 2, 4], [3, 5, 7], [5, 7, 9], [2, 4, 6], [4, 6, 8]], // Cm Fm Ab Eb Gm
  four: [[0, 4, 6, 9], [3, 5, 7, 9], [5, 7, 9, 11], [2, 4, 6, 8], [1, 4, 6, 10]],
  five: [[0, 4, 6, 8, 9], [5, 7, 9, 11, 13], [3, 7, 9, 11, 12], [2, 6, 8, 11, 13]],
};
export class Chord extends Stage {
  readonly id = 'chord'; locked: number[]; tries = 0; strain = 0; private asked = false; private wrongs = 0; idle = 0;
  constructor(d: Difficulty, readonly target: number[]) { super(d); this.locked = d === 'expert' ? [] : [target[0]]; }
  get rest(): number[] { return this.target.filter((p) => !this.locked.includes(p)); }
  /** A pad to point at, when it has gone on too long. */
  get help(): number { return this.d !== 'expert' && (this.wrongs >= (this.d === 'chill' ? 1 : 3) || this.idle > (this.d === 'chill' ? 8 : 16)) ? this.rest[0] ?? -1 : -1; }
  step(t: Tick): void { if (this.done) return; const at = this.at(t.beat); this.idle += t.dt; if (!this.asked && at > 1) { this.asked = true; this.out.push({ type: 'play' }); } else if (this.asked && this.idle > 9 && Math.floor((this.idle - t.dt) / 9) !== Math.floor(this.idle / 9)) this.out.push({ type: 'play' }); }
  hit(h: Hit): void {
    if (this.done || this.locked.includes(h.pad)) return;
    this.tries++; this.idle = 0;
    if (this.target.includes(h.pad)) {
      this.locked.push(h.pad); this.wrongs = 0; this.mark(true, 300); this.out.push({ type: 'locked', pad: h.pad, left: this.rest.length });
      if (!this.rest.length) { this.done = true; this.out.push({ type: 'chord' }); }
      return;
    }
    const near = [...this.rest].sort((a, b) => Math.abs(a - h.pad) - Math.abs(b - h.pad))[0];
    this.wrongs++; this.strain++; this.mark(false); this.hurt(5); this.out.push({ type: 'wrong', pad: h.pad, hint: near > h.pad ? 'up' : 'down' });
  }
  button(id: 'A' | 'B'): void { if (id === 'A') { this.out.push({ type: 'play' }); this.idle = Math.min(this.idle, 8.9); } }
}
/** Push the fader to jump, then stay in the middle of the tunnel. */
export class Tunnel extends Stage {
  readonly id = 'tunnel'; charge = 0; ride = -1; x = 0; y = 0; cx = 0; cy = 0; off = 0; private low = false; private phase: [number, number]; private gate = 0; private lastRing = 0; private sore = 0; private k0: [number, number] = [0, 0];
  constructor(d: Difficulty, rng: Rng, readonly beats: number, private wild = 1) { super(d); this.phase = [rng.range(0, 6.28), rng.range(0, 6.28)]; }
  get width(): number { return { chill: 0.62, normal: 0.45, expert: 0.32 }[this.d]; }
  path(at: number): [number, number] {
    const grow = clamp(at / 6), a = this.wild * 0.62 * grow, ease = clamp(1 - at / 5), [p, q] = this.phase;
    return [a * (Math.sin(at * 0.42 + p) * 0.75 + Math.sin(at * 0.23 + q) * 0.5) + this.k0[0] * ease, a * (Math.sin(at * 0.33 + q) * 0.7 + Math.sin(at * 0.19 + p) * 0.4) + this.k0[1] * ease];
  }
  step(t: Tick): void {
    if (this.done) return;
    this.at(t.beat); const k = 1 - Math.exp(-t.dt * 7);
    this.x += (t.k1 * 2 - 1 - this.x) * k; this.y += (t.k2 * 2 - 1 - this.y) * k;
    if (this.ride < 0) {
      // A fader already at the top has to come down first: nobody jumps by accident.
      if (t.f1 < 0.6) this.low = true;
      const push = this.low ? clamp((t.f1 - 0.6) / 0.35) : 0; this.charge = clamp(this.charge + (push > 0.05 ? t.dt * push / 1.3 : -t.dt * 0.5));
      if (this.charge >= 1) { this.gate = Math.ceil(t.beat); this.ride = 0; this.k0 = [this.x, this.y]; this.out.push({ type: 'jump' }); }
      return;
    }
    this.ride = Math.max(0, t.beat - this.gate); [this.cx, this.cy] = this.path(this.ride);
    this.off = Math.hypot(this.x - this.cx, this.y - this.cy); this.sore = Math.max(0, this.sore - t.dt);
    if (this.off > this.width * 1.9 && this.sore <= 0 && this.ride > 3) { this.sore = 1.3; this.hurt(4); this.out.push({ type: 'scrape' }); }
    const ring = Math.floor(this.ride); if (ring > this.lastRing) { this.lastRing = ring; if (ring > 2) { const clean = this.off < this.width; this.mark(clean, clean ? 120 : 0); this.out.push({ type: 'ring', clean }); } }
    if (this.ride >= this.beats) { this.done = true; this.out.push({ type: 'exit' }); }
  }
  /** True when the fader has to be lowered before it can be pushed. */
  get blocked(): boolean { return this.ride < 0 && !this.low; }
}

/* ---------- Docking ---------- */
export const MARKERS = [0.2, 0.42, 0.62, 0.8, 0.97];
/** Bring four errors to nothing. The two tones throb as fast as the ship is wrong. */
export class Dock extends Stage {
  readonly id = 'dock'; dist = 1; x = 0; y = 0; roll = 0; /** Where the port is. */ px: number; py: number; pr: number; marker = 0; scrapes = 0; closing = 0; private hold = 0; private t0 = 0; private drift: [number, number, number]; private home: [number, number, number]; private armed = false;
  constructor(d: Difficulty, rng: Rng) {
    super(d); const far = () => rng.pick([-1, 1]) * rng.range(0.35, 0.65);
    this.home = [far(), far(), rng.pick([-1, 1]) * rng.range(0.3, 0.55)]; [this.px, this.py, this.pr] = this.home; this.drift = [rng.range(0, 6), rng.range(0, 6), rng.range(0, 6)];
  }
  /** Which axes matter: one more after every marker. */
  get axes(): number { return this.d === 'expert' ? 3 : Math.min(3, this.marker + 1); }
  get error(): number { const e = [this.x - this.px, this.y - this.py, this.roll - this.pr].slice(0, this.axes); return Math.hypot(...e); }
  get tolerance(): number { return { chill: 0.2, normal: 0.13, expert: 0.085 }[this.d] * (this.marker === MARKERS.length - 1 ? 0.85 : 1); }
  /** Beats per second between the two tones. */
  get throb(): number { return this.error < this.tolerance * 0.35 ? 0 : Math.min(11, this.error * 13); }
  get aligned(): boolean { return this.error <= this.tolerance; }
  get stop(): number { return MARKERS[this.marker] ?? 1; }
  step(t: Tick): void {
    if (this.done) return;
    this.at(t.beat); this.t0 += t.dt; const k = 1 - Math.exp(-t.dt * 5), sway = { chill: 0, normal: 0.05, expert: 0.12 }[this.d] * Math.min(1.6, this.marker * 0.4), spin = this.marker >= 3 ? { chill: 0.08, normal: 0.22, expert: 0.4 }[this.d] : 0;
    this.x += (t.k1 * 2 - 1 - this.x) * k; this.y += (t.k2 * 2 - 1 - this.y) * k; this.roll += (t.f2 * 2 - 1 - this.roll) * k;
    [this.px, this.py, this.pr] = this.home.map((h, i) => h + Math.sin(this.t0 * [0.31, 0.27, 0.22][i] + this.drift[i]) * sway + (i === 2 ? Math.sin(this.t0 * 0.35) * spin : 0)) as [number, number, number];
    // An axis that is not in play yet is flown by the computer.
    if (this.axes < 2) this.y += (this.py - this.y) * (1 - Math.exp(-t.dt * 9)); if (this.axes < 3) this.roll += (this.pr - this.roll) * (1 - Math.exp(-t.dt * 9));
    if (t.f1 < 0.45) this.armed = true;
    const push = this.armed ? clamp((t.f1 - 0.5) * 2) : 0, before = this.dist; this.closing = push;
    this.dist = clamp(this.dist - push * t.dt * 0.062, 0, 1);
    const wall = 1 - this.stop;
    if (this.dist <= wall) {
      if (this.aligned) {
        this.hold += t.dt; this.dist = wall;
        if (this.hold > (this.marker === MARKERS.length - 1 ? 1.4 : 0.9)) { this.hold = 0; const clean = this.error < this.tolerance * 0.6; this.mark(true, clean ? 1000 : 700); this.out.push({ type: 'marker', n: ++this.marker, clean }); if (this.marker >= MARKERS.length) { this.done = true; this.out.push({ type: 'contact' }); } else this.home = this.home.map((h, i) => (i === this.marker ? h : clamp(-h * 0.8, -0.6, 0.6))) as [number, number, number]; }
      } else { this.hold = 0; if (before > wall || push > 0.05) { this.dist = Math.min(1, wall + 0.06); this.scrapes++; this.mark(false); this.hurt(6); this.out.push({ type: 'bump' }); } }
    }
  }
  get blocked(): boolean { return !this.armed; }
}
/** Four clamps in a row, on four beats. */
export class Clamps extends Stage {
  readonly id = 'clamps'; next = 0; n = 0; private last = -9; private told = -9;
  step(t: Tick): void {
    if (this.done) return;
    if (!this.next) { this.at(t.beat); this.next = Math.ceil(t.beat / 4) * 4 + 4; }
    const left = this.next - t.beat, n = Math.ceil(left - 1e-6); if (this.n === 0 && n !== this.told && n >= 1 && n <= 3) { this.told = n; this.out.push({ type: 'count', n }); }
    if (left < -0.6) { this.mark(false); this.out.push({ type: 'missed' }); this.n = 0; this.next = Math.ceil((t.beat + 2.5) / 4) * 4; this.told = -9; }
  }
  hit(h: Hit): void {
    if (this.done || !this.next || h.pad > 3 || h.beat - this.last < 0.2) return;
    this.last = h.beat; if (Math.abs(h.beat - this.next) > 0.5) return;
    const g = h.pad === this.n ? this.onBeat(h.error) : 0;
    if (!g) { this.mark(false); this.out.push({ type: 'late', error: h.beat - this.next }); this.n = 0; this.next = Math.ceil((h.beat + 2.5) / 4) * 4; this.told = -9; return; }
    this.n++; this.next++; this.mark(true, g === 2 ? 500 : 300); this.out.push({ type: 'clamp', n: this.n, clean: g === 2 });
    if (this.n === 4) { this.done = true; this.out.push({ type: 'docked' }); }
  }
}

/* ---------- Shields ---------- */
export interface Bolt { id: number; beat: number; column: number; state: 0 | 1 | 2 }
/** Four columns of pads, four quarters of the shield. Bolts land on the beat. */
export class Shield extends Stage {
  readonly id = 'shield'; bolts: Bolt[] = []; readonly lead = 4; blocked = 0; private made = false;
  constructor(d: Difficulty, private rng: Rng, readonly beats: number) { super(d); }
  step(t: Tick): void {
    if (this.done) return;
    const at = this.at(t.beat);
    if (!this.made) {
      this.made = true; const first = Math.ceil(t.beat / 4) * 4 + 4; let c = 1;
      // One bar repeated, then changed: a pattern to fall into.
      const bar = () => { const hits = this.d === 'chill' ? [0, 2] : this.d === 'normal' ? this.rng.pick([[0, 1, 2], [0, 2, 3], [0, 1, 2, 3]]) : this.rng.pick([[0, 1, 1.5, 2, 3], [0, 0.5, 1, 2, 3], [0, 1, 2, 2.5, 3]]); return hits.map((b) => { c = (c + this.rng.int(1, 3)) % 4; return [b, c] as const; }); };
      for (let b = 0, now = bar(); b < this.beats; b += 4) { if (b % 8 === 0) now = bar(); for (const [o, column] of now) this.bolts.push({ id: this.bolts.length, beat: first + b + o, column, state: 0 }); }
    }
    for (const b of this.bolts) if (!b.state && t.beat > b.beat + WINDOW[this.d][1] / t.spb) { b.state = 2; this.mark(false); this.hurt(5); this.out.push({ type: 'zap', column: b.column }); }
    if (at > 8 && this.bolts.every((b) => b.state)) this.done = true;
  }
  hit(h: Hit): void {
    const c = h.pad % 4, b = this.bolts.filter((x) => !x.state && x.column === c).sort((p, q) => Math.abs(p.beat - h.beat) - Math.abs(q.beat - h.beat))[0]; if (!b) return;
    // Bolts can fall between beats, so measure against the bolt itself.
    const spb = this.spb, e = (h.beat - b.beat) * spb; if (Math.abs(e) > 0.4) return;
    const g = this.onBeat(e); if (!g) { this.mark(false); this.out.push({ type: 'empty', pad: h.pad }); return; }
    b.state = 1; this.blocked++; this.mark(true, g === 2 ? 250 : 150); this.out.push({ type: 'block', column: c, perfect: g === 2 });
  }
  spb = 0.5;
}

/* ---------- the mission ---------- */
export type MissionId = 'launch' | 'debris' | 'warp' | 'docking' | 'alert';
export function stagesFor(id: MissionId, d: Difficulty, rng: Rng): Stage[] {
  const pick = (k: keyof typeof CHORDS, not: number[][] = []) => rng.pick(CHORDS[k].filter((c) => !not.includes(c))), long = d === 'expert' ? 1.25 : d === 'chill' ? 0.8 : 1;
  switch (id) {
    case 'launch': return [new Checklist(d, rng), new Throttle(d, 16 * long), new Staging(d, 3)];
    case 'debris': return [new Field(d, rng, 64), new Giant(d, rng), new Field(d, rng, 72, 1.3), new Giant(d, rng)];
    case 'warp': { const a = pick('three'), b = pick(d === 'chill' ? 'three' : 'four', [a]), c = pick(d === 'chill' ? 'four' : 'five', [b]); return [new Chord(d, a), new Tunnel(d, rng, 24, 0.75), new Chord(d, b), new Tunnel(d, rng, 28, 1), new Chord(d, c), new Tunnel(d, rng, 36, 1.2)]; }
    case 'docking': return [new Dock(d, rng), new Clamps(d)];
    case 'alert': return [new Repair(d, rng, [3, 4]), new Shield(d, rng, 32), new Field(d, rng, 40, 1.25), new Repair(d, rng, [4, 5]), new Shield(d, rng, 24), new Chord(d, pick('four')), new Tunnel(d, rng, 40, 1.15)];
  }
}
/** Seconds that earn the time star, and seconds after which even a patient ship gives up. */
export const CLOCK: Record<MissionId, [par: number, limit: number]> = { launch: [100, 240], debris: [170, 420], warp: [165, 420], docking: [120, 330], alert: [265, 600] };

export class Mission {
  readonly stages: Stage[]; index = 0; hull = 100; score = 0; seconds = 0; over: 'win' | 'hull' | 'time' | null = null; lowest = 100;
  private last: number | null = null;
  constructor(readonly id: MissionId, readonly d: Difficulty, rng: Rng) { this.stages = stagesFor(id, d, rng); }
  get stage(): Stage { return this.stages[Math.min(this.index, this.stages.length - 1)]; }
  get progress(): number { return this.index / this.stages.length; }
  get precision(): number { let g = 0, a = 0; for (const s of this.stages) if (s.all) { g += s.good / s.all; a++; } return a ? g / a : 0; }
  step(beat: number, spb: number, k: { k1: number; k2: number; f1: number; f2: number }): Ev[] {
    const dt = this.last === null ? 0 : clamp((beat - this.last) * spb, 0, 0.5); this.last = beat;
    if (this.over) return [];
    this.seconds += dt; const s = this.stage; if (s instanceof Shield) s.spb = spb; s.step({ dt, beat, spb, ...k });
    return this.collect();
  }
  hit(h: Hit): Ev[] { if (this.over) return []; this.stage.hit(h); return this.collect(); }
  button(id: 'A' | 'B'): Ev[] { if (this.over) return []; this.stage.button(id); return this.collect(); }
  private collect(): Ev[] {
    const out = this.stage.drain();
    for (const e of out) { if (e.type === 'hurt') { this.hull = Math.max(this.d === 'chill' ? 12 : 0, this.hull - e.amount); this.lowest = Math.min(this.lowest, this.hull); } else if (e.type === 'heal') this.hull = Math.min(100, this.hull + e.amount); else if (e.type === 'score') this.score += e.points; }
    // A finished job gives the repair drones a moment.
    if (this.hull <= 0) this.over = 'hull'; else if (this.d !== 'chill' && this.seconds > CLOCK[this.id][1]) this.over = 'time';
    else if (this.stage.done) { this.index++; this.hull = Math.min(100, this.hull + (this.d === 'expert' ? 4 : 10)); if (this.index >= this.stages.length) { this.over = 'win'; this.score += Math.round(this.hull * 30 + this.precision * 3000 + Math.max(0, CLOCK[this.id][0] - this.seconds) * 20); } }
    return out;
  }
  /** One star each for hull, time and precision, and one for getting there at all. */
  get marks(): { hull: boolean; time: boolean; precision: boolean } { return { hull: this.hull >= 65, time: this.seconds <= CLOCK[this.id][0], precision: this.precision >= 0.75 }; }
  get stars(): Stars { if (this.over !== 'win') return 0; const m = this.marks; return Math.max(1, Number(m.hull) + Number(m.time) + Number(m.precision)) as Stars; }
}
