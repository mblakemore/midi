/** Rules of the race. Pure: no DOM, no sound. The road is measured in beats, so everything on it is on the music by construction. */
import type { Rng } from '../../../music/rng';
import type { Difficulty } from '../../types';

export const LANES = 4;
/** Centre of a lane, in lane widths from the middle of the road. */
export const laneX = (lane: number): number => lane - (LANES - 1) / 2;
export const START = 8;
/** A wall stands half a beat behind its launch strip. */
export const WALL_AFTER = 0.5;
/** Length of a jump in beats. */
export const AIR = 1;
export const DRIVE_BEATS = 16;
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/* ---------- the road ---------- */
export type SectionKind = 'intro' | 'verse' | 'build' | 'drop' | 'break' | 'build2' | 'drop2' | 'outro';
/** What a two-bar stretch of road asks for. */
export type Move = 'boost' | 'line' | 'slalom' | 'bend' | 'jump' | 'mix';
export interface Section { kind: SectionKind; bars: number; moves: Move[] }
export interface Orb { beat: number; lane: number }
export interface Barrier { beat: number; lane: number }
export interface Bend { from: number; to: number; dir: -1 | 1 }
export interface Chart {
  /** Beat of the finish line. */
  finish: number;
  sections: { kind: SectionKind; from: number; to: number }[];
  orbs: Orb[]; barriers: Barrier[]; /** Beats of the launch strips. */ jumps: number[]; bends: Bend[];
  /** The open lane at every beat. */
  safe: number[];
}
const WALLS: Record<Difficulty, number> = { chill: 1, normal: 2, expert: 3 };

export function buildChart(sections: Section[], difficulty: Difficulty, rng: Rng): Chart {
  const c: Chart = { finish: 0, sections: [], orbs: [], barriers: [], jumps: [], bends: [], safe: [] };
  let b = 0, lane = 1, lastDir: -1 | 1 = 1;
  const step = () => { const d = lane === 0 ? 1 : lane === LANES - 1 ? -1 : rng.chance(0.5) ? 1 : -1; lane += d; };
  const orb = (at: number) => { c.orbs.push({ beat: at, lane }); };
  /** Close some lanes. The lane the driver comes from is one of them, so the move means something. */
  const wall = (at: number, from: number) => {
    const others = [0, 1, 2, 3].filter((l) => l !== lane).sort((x, y) => (x === from ? -1 : y === from ? 1 : 0) || Math.abs(x - from) - Math.abs(y - from));
    for (const l of others.slice(0, WALLS[difficulty])) c.barriers.push({ beat: at, lane: l });
  };
  const fill = (to: number) => { while (c.safe.length < to) c.safe.push(lane); };
  const slalom = (from: number, beats: number[]) => { for (const o of beats) { const old = lane; fill(from + o - 1); step(); wall(from + o, old); orb(from + o); if (difficulty !== 'expert' || o % 2) orb(from + o + 1); } };
  const bend = (from: number, to: number) => { lastDir = rng.chance(0.75) ? (-lastDir as -1 | 1) : lastDir; c.bends.push({ from, to, dir: lastDir }); };
  for (const s of sections) {
    const from = b;
    for (let phrase = 0; b < from + s.bars * 4; phrase++, b += 8) {
      const move = s.moves[phrase % s.moves.length], end = Math.min(b + 8, from + s.bars * 4);
      if (b >= START - 4 || s.kind !== 'intro') {
        if (move === 'boost') for (let i = 0; i < 8; i++) orb(b + i);
        else if (move === 'line') for (let i = 0; i < 8; i++) { if (i && i % (difficulty === 'expert' ? 1 : 2) === 0) { fill(b + i); step(); } orb(b + i); }
        else if (move === 'slalom') slalom(b, difficulty === 'chill' ? [2, 6] : difficulty === 'normal' ? [1, 4, 6] : [1, 3, 5, 7]);
        else if (move === 'bend') { orb(b); orb(b + 1); bend(b + 2, b + 6); orb(b + 7); }
        else if (move === 'jump') for (const o of difficulty === 'chill' ? [3] : difficulty === 'normal' ? [2, 6] : [1, 4, 6]) { orb(b + o - 1); c.jumps.push(b + o); }
        else { slalom(b, difficulty === 'expert' ? [1, 3] : [1]); if (phrase % 2) { orb(b + 5); c.jumps.push(b + 6); } else bend(b + 4, b + 7); }
      }
      fill(end);
    }
    b = from + s.bars * 4;
    c.sections.push({ kind: s.kind, from, to: b });
    if (s.kind !== 'outro') c.finish = b;
  }
  const inside = (x: { beat: number }) => x.beat >= START && x.beat < c.finish;
  c.orbs = c.orbs.filter(inside).sort((x, y) => x.beat - y.beat); c.barriers = c.barriers.filter(inside).sort((x, y) => x.beat - y.beat);
  c.jumps = c.jumps.filter((x) => x >= START && x < c.finish - 1).sort((x, y) => x - y); c.bends = c.bends.filter((x) => x.from >= START && x.to < c.finish);
  return c;
}

/* ---------- the race ---------- */
export type Grade = 'perfect' | 'good' | 'off';
export const WINDOWS: Record<Difficulty, [perfect: number, good: number]> = { chill: [0.08, 0.2], normal: [0.05, 0.12], expert: [0.035, 0.085] };
export const grade = (error: number, d: Difficulty): Grade => { const e = Math.abs(error), [p, g] = WINDOWS[d]; return e <= p ? 'perfect' : e <= g ? 'good' : 'off'; };

export type Action = 'lane' | 'left' | 'jump' | 'right' | 'boost' | 'drive';
export const padAction = (pad: number): Action => (pad < 4 ? 'lane' : pad === 4 ? 'left' : pad === 7 ? 'right' : pad < 7 ? 'jump' : pad < 12 ? 'boost' : 'drive');

export interface RivalPlan { name: string; pace: number; lane: number }
export interface Rival extends RivalPlan { d: number; x: number; phase: number }
export interface GhostRun { d: number[]; x: number[] }
export type RaceEvent =
  | { type: 'boost'; grade: 'perfect' | 'good'; chain: number } | { type: 'off'; late: boolean; broke: number }
  | { type: 'orb'; i: number } | { type: 'crash'; i: number } | { type: 'smash'; i: number } | { type: 'near' }
  | { type: 'jump' } | { type: 'cleared' } | { type: 'trip'; i: number }
  | { type: 'drift'; dir: -1 | 1 } | { type: 'wide'; dir: -1 | 1 } | { type: 'drifted'; full: boolean }
  | { type: 'ready' } | { type: 'drive'; on: boolean } | { type: 'pass'; name: string; ahead: boolean }
  | { type: 'go' } | { type: 'finish' } | { type: 'empty' } | { type: 'dawn' };

export interface RaceOptions { difficulty: Difficulty; rivals: RivalPlan[]; endless?: boolean; ghost?: GhostRun | null }
/** Metres of race distance for one beat at pace 1. */
const METRES = 12;

export class Race {
  beat = 0; x = laneX(1); d = 0; pace = 1; kick = 0;
  chain = 0; best = 0; flow = 0.35; meter = 0; score = 0; energy = 1;
  perfect = 0; good = 0; off = 0; orbs = 0; crashes = 0; drives = 0;
  driveUntil = -1; jumpAt = -9; over: 'finish' | 'empty' | 'dawn' | null = null;
  drift: Bend | null = null; wide: Bend | null = null;
  rivals: Rival[]; run: GhostRun = { d: [], x: [] };
  got = new Set<number>();
  private events: RaceEvent[] = [];
  private aim = laneX(1); private lastSteer: number | null = null;
  private claimed = -1; private lastGood = START; private recent: number[] = [];
  private orbAt = 0; private wallAt = 0; private jumpI = 0; private driftFrom = 0; private place0 = 4; private wasReady = false;

  constructor(readonly chart: Chart, readonly o: RaceOptions) {
    this.rivals = o.rivals.map((r, i) => ({ ...r, d: 7 * (o.rivals.length - i), x: laneX(r.lane), phase: i * 2.1 }));
    this.place0 = this.place;
  }
  get driving(): boolean { return this.beat < this.driveUntil; }
  get ready(): boolean { return this.meter >= 1 && !this.driving; }
  get place(): number { return 1 + this.rivals.filter((r) => r.d > this.d).length; }
  get multiplier(): number { return Math.min(4, 1 + Math.floor(this.chain / 8)) * (this.driving ? 2 : 1); }
  /** 0..1 through a jump, or -1 on the road. */
  get air(): number { const t = (this.beat - this.jumpAt) / AIR; return t >= 0 && t < 1 ? t : -1; }
  /** Metres to the ghost: above 0 when it is ahead. */
  get ghostGap(): number | null { const g = this.o.ghost?.d; return g?.length ? g[clamp(Math.floor(this.beat), 0, g.length - 1)] - this.d : null; }
  drain(): RaceEvent[] { const e = this.events; this.events = []; return e; }
  private bendAt(beat: number): Bend | undefined { return this.chart.bends.find((b) => beat >= b.from - 1 && beat < b.to); }
  private points(n: number): void { this.score += Math.round(n * this.multiplier); }

  /** steer 0..1 from the knob; a pad overrules it until the knob moves again. */
  step(beat: number, steer: number, throttle: number, spb: number): void {
    const before = this.beat, db = Math.min(4, beat - before);
    if (this.over || db <= 0) return;
    const { difficulty: d } = this.o, chill = d === 'chill', from = this.x, dt = db * spb;
    if (before < START && beat >= START) this.events.push({ type: 'go' });
    if (this.lastSteer === null) this.lastSteer = steer;
    if (Math.abs(steer - this.lastSteer) > 0.012) { this.lastSteer = steer; const raw = (clamp(steer) * LANES - 0.5) - (LANES - 1) / 2, lane = Math.round(raw + 1.5) - 1.5; this.aim = clamp(lane + (raw - lane) * 0.55, -1.75, 1.75); }
    const bend = this.chart.bends.find((b) => beat >= b.from && beat < b.to);
    let aim = this.aim;
    if (this.wide) aim = clamp(aim - this.wide.dir * 1.6 * (0.4 + throttle * 0.6), -1.95, 1.95);
    this.x += (aim - this.x) * (1 - Math.exp(-dt * 9));
    this.beat = beat;

    // The road.
    while (this.orbAt < this.chart.orbs.length && this.chart.orbs[this.orbAt].beat <= beat) {
      const o = this.chart.orbs[this.orbAt], near = Math.min(Math.abs(laneX(o.lane) - from), Math.abs(laneX(o.lane) - this.x));
      if (near < (this.driving ? 1.6 : chill ? 0.75 : 0.62)) { this.got.add(this.orbAt); this.orbs++; this.kick += 0.03; this.energy += 0.03; this.fill(0.014); this.points(50); this.events.push({ type: 'orb', i: this.orbAt }); }
      this.orbAt++;
    }
    while (this.wallAt < this.chart.barriers.length && this.chart.barriers[this.wallAt].beat <= beat) {
      const w = this.chart.barriers[this.wallAt], at = from + (this.x - from) * clamp((w.beat - before) / db), gap = Math.abs(laneX(w.lane) - at);
      if (gap < (chill ? 0.36 : 0.45)) {
        if (this.driving) { this.points(200); this.events.push({ type: 'smash', i: this.wallAt }); } else this.crash({ type: 'crash', i: this.wallAt }, throttle);
      } else if (gap < 0.8) { this.points(40); this.events.push({ type: 'near' }); }
      this.wallAt++;
    }
    while (this.jumpI < this.chart.jumps.length && this.chart.jumps[this.jumpI] + WALL_AFTER <= beat) {
      const w = this.chart.jumps[this.jumpI] + WALL_AFTER, t = (w - this.jumpAt) / AIR;
      if (t > 0.05 && t < 0.97) { this.points(150); this.fill(0.03); this.events.push({ type: 'cleared' }); }
      else if (this.driving) this.events.push({ type: 'smash', i: -1 - this.jumpI });
      else this.crash({ type: 'trip', i: this.jumpI }, throttle);
      this.jumpI++;
    }
    if (bend && !this.drift && !this.wide && beat > bend.from + 0.45) { this.wide = bend; this.kick -= chill ? 0 : 0.18 + 0.25 * throttle; this.flow -= 0.08; this.events.push({ type: 'wide', dir: bend.dir }); }
    if (this.wide && beat >= this.wide.to) this.wide = null;
    if (this.drift && beat >= this.drift.to) {
      const full = this.driftFrom <= this.drift.from + 0.5;
      this.kick += full ? 0.42 : 0.2; this.points(full ? 300 : 120); this.fill(full ? 0.08 : 0.04); this.events.push({ type: 'drifted', full }); this.drift = null;
    }

    // Speed.
    const base = 0.78 + 0.32 * clamp(throttle), racing = beat >= START;
    this.kick = clamp(this.kick * Math.exp(-0.9 * db), -0.6, 0.9);
    this.pace = base + this.kick + (this.driving ? 0.34 : 0);
    if (racing) this.d += this.pace * METRES * db;
    for (const r of this.rivals) {
      const gap = this.d - r.d, wave = Math.sin(beat * 0.11 + r.phase) * 0.05, wait = clamp(gap / 500, -0.06, 0.08);
      if (racing) r.d += (r.pace + wave + wait) * METRES * db;
      const lane = (this.chart.safe[Math.min(this.chart.safe.length - 1, Math.max(0, Math.floor(beat - gap / 22)))] ?? 1);
      r.x += (laneX(lane) + Math.sin(beat * 0.23 + r.phase) * 0.28 - r.x) * (1 - Math.exp(-dt * 4));
    }
    if (this.place !== this.place0 && beat > START + 4) {
      const ahead = this.place < this.place0, near = [...this.rivals].sort((p, q) => Math.abs(p.d - this.d) - Math.abs(q.d - this.d))[0];
      this.events.push({ type: 'pass', name: near.name, ahead });
      if (ahead) this.points(250);
    }
    this.place0 = this.place;

    // Silence thins the band and in the end the chain.
    if (racing && beat - this.lastGood > 1.6) this.flow -= 0.05 * db;
    if (this.chain && beat - this.lastGood > 5) this.chain = 0;
    this.flow = clamp(this.flow, this.o.endless ? 0.1 : 0.05);
    if (this.driveUntil > 0 && beat >= this.driveUntil) { this.driveUntil = -1; this.events.push({ type: 'drive', on: false }); }
    if (this.ready && !this.wasReady) this.events.push({ type: 'ready' });
    this.wasReady = this.ready;
    for (let i = this.run.d.length; i <= Math.floor(beat); i++) { this.run.d.push(Math.round(this.d * 10) / 10); this.run.x.push(Math.round(this.x * 100) / 100); }

    if (this.o.endless && racing) {
      this.energy = clamp(this.energy - db * (chill ? 0.008 : (d === 'expert' ? 0.026 : 0.02) + beat * 0.00003), chill ? 0.08 : 0);
      if (this.energy <= 0) { this.over = 'empty'; this.events.push({ type: 'empty' }); return; }
    }
    if (beat >= this.chart.finish) { this.over = this.o.endless ? 'dawn' : 'finish'; this.events.push({ type: this.o.endless ? 'dawn' : 'finish' }); }
  }
  private fill(v: number): void { if (!this.driving) this.meter = clamp(this.meter + v); }
  private crash(e: RaceEvent, throttle: number): void {
    const chill = this.o.difficulty === 'chill';
    this.crashes++; this.kick = Math.min(this.kick, 0) - (chill ? 0.15 : 0.35 + 0.3 * throttle); this.flow -= 0.15; this.energy -= chill ? 0.03 : 0.13; this.chain = Math.floor(this.chain / 2);
    this.events.push(e);
  }

  /** beat is the heard beat of the hit, error its distance to the nearest beat in seconds. */
  hit(pad: number, beat: number, error: number): void {
    if (this.over) return;
    const act = padAction(pad), slot = Math.round(beat), g = grade(error, this.o.difficulty), racing = slot >= START;
    if (act === 'drive' && this.ready && racing) { this.driveUntil = beat + DRIVE_BEATS; this.meter = 0; this.drives++; this.flow = 1; this.events.push({ type: 'drive', on: true }); }
    if (act === 'lane') this.aim = laneX(pad);
    if (act === 'jump' && this.air < 0) { this.jumpAt = beat; this.events.push({ type: 'jump' }); }
    if (act === 'left' || act === 'right') {
      const dir = act === 'left' ? -1 : 1, bend = this.bendAt(beat);
      if (bend && bend.dir === dir) { if (this.drift !== bend) { this.drift = bend; this.driftFrom = beat; this.wide = null; this.events.push({ type: 'drift', dir }); } }
      else this.aim = clamp(Math.round(this.aim + 1.5) - 1.5 + dir, -1.5, 1.5); // no bend: a quick sidestep
    }
    if (!racing) return;
    if (g === 'off') {
      this.recent.push(beat);
      if (act === 'drive') return;
      this.off++;
      // Emergency moves are allowed off the beat, they only cost a little.
      const broke = this.chain; this.chain = act === 'boost' ? 0 : Math.max(0, this.chain - 4);
      this.flow -= act === 'boost' ? 0.14 : 0.05;
      this.events.push({ type: 'off', late: error > 0, broke: act === 'boost' ? broke : 0 });
      return;
    }
    if (slot === this.claimed) return; // both hands on one beat
    this.claimed = slot; this.lastGood = beat;
    this.recent = this.recent.filter((b) => beat - b < 1);
    const mashing = this.recent.length > 0, top = g === 'perfect' && !mashing;
    if (top) this.perfect++; else this.good++;
    this.chain++; this.best = Math.max(this.best, this.chain);
    this.kick += mashing ? 0.04 : top ? 0.2 : 0.13; this.flow = clamp(this.flow + (top ? 0.07 : 0.045)); this.energy = clamp(this.energy + (mashing ? 0 : top ? 0.018 : 0.012));
    this.fill(mashing ? 0 : top ? 0.034 : 0.02); this.points(top ? 100 : 60);
    this.events.push({ type: 'boost', grade: top ? 'perfect' : 'good', chain: this.chain });
  }
}
