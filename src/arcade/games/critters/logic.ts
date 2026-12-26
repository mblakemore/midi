/** Rules of Critter Grid. Time is counted in beats of the music; nothing here draws or makes a sound. */
import type { Rng } from '../../../music/rng';
import type { Difficulty, Stars } from '../../types';
import type { Kind } from './art';

/* ---------- plans ---------- */
export interface Spawn {
  id: number; kind: Kind; pad: number;
  /** Beat it is up. */
  at: number;
  /** Beats it stays. */
  up: number;
  /** Beats of warning before that: its voice and rustling grass. */
  cue: number;
  /** Ducks dig: the burrows passed under, one per beat, the last one is where it comes up. */
  path?: number[];
}
export interface Say { at: number; text: string; pads?: number[]; button?: 'A' }
export interface Wave { bars: number; title?: string; sub?: string; /** Beats between critters. */ gap: number; mix: Partial<Record<Kind, number>>; /** Chance of two at once. */ pair?: number; /** Stay up longer or shorter. */ up?: number }
export interface Plan { beats: number; spawns: Spawn[]; waves: { at: number; title?: string; sub?: string; index: number }[]; says: Say[] }

const STAY: Record<Kind, number> = { gus: 2.4, betty: 3.4, pig: 3.8, frog: 4, duck: 2.2, baby: 3, chick: 1.5 };
export const PACE: Record<Difficulty, number> = { chill: 1.6, normal: 1, expert: 0.72 };
/** Seconds around the beat in which a frog can be caught. */
export const BEAT_WINDOW: Record<Difficulty, number> = { chill: 0.2, normal: 0.12, expert: 0.085 };
const NEED = 1; // beats of tickling
const PERFECT = 0.05, GRACE = 0.13;

export const neighbours = (pad: number): number[] => [pad % 4 > 0 ? pad - 1 : -1, pad % 4 < 3 ? pad + 1 : -1, pad - 4, pad + 4].filter((p) => p >= 0 && p < 16);
export function digPath(end: number, steps: number, rng: Rng): number[] {
  const path = [end];
  while (path.length < steps) {
    const ways = neighbours(path[0]).filter((p) => !path.includes(p));
    if (!ways.length) break;
    path.unshift(rng.pick(ways));
  }
  return path;
}
function draw(mix: Partial<Record<Kind, number>>, rng: Rng): Kind {
  const all = Object.entries(mix) as [Kind, number][], sum = all.reduce((n, [, w]) => n + w, 0);
  let r = rng() * sum;
  for (const [k, w] of all) if ((r -= w) < 0) return k;
  return all[0][0];
}
export interface PlanOptions { difficulty: Difficulty; rng: Rng; from?: number; firstId?: number; /** Party: a burrow where the last player hid the baby. */ nest?: number | null; /** Already on their way from an earlier plan. */ taken?: Spawn[] }
/** Fills waves with critters. No burrow is ever used twice at once, and at most two babies sleep at a time. */
export function makePlan(waves: Wave[], o: PlanOptions, fixed: { spawns?: Omit<Spawn, 'id'>[]; says?: Say[] } = {}): Plan {
  const { difficulty, rng } = o, pace = PACE[difficulty], from = o.from ?? 0;
  let id = o.firstId ?? 1, t = from, lastPad = 5;
  const spawns: Spawn[] = (fixed.spawns ?? []).map((s) => ({ ...s, at: s.at + from, up: s.up * Math.max(1, pace), id: id++ })), marks: Plan['waves'] = [];
  const clash = (s: Omit<Spawn, 'id'>) => [...(o.taken ?? []), ...spawns].some((x) => x.pad === s.pad && s.at - s.cue < x.at + x.up * 1.6 + 1 && x.at - x.cue < s.at + s.up * 1.6 + 1);
  const during = (at: number, kind?: Kind) => spawns.filter((x) => (!kind || x.kind === kind) && x.at <= at && x.at + x.up > at).length;
  const place = (kind: Kind, at: number, up: number, pads?: number[]) => {
    const steps = 3 + (difficulty === 'chill' ? 0 : rng.int(0, 1)), cue = kind === 'duck' ? steps : 1;
    for (let tries = 0; tries < (pads?.length ?? 24); tries++) {
      const pad = pads?.[tries] ?? rng.int(0, 15);
      if (!pads && pad === lastPad && tries < 12) continue;
      const s = { kind, pad, at, up: Math.max(kind === 'chick' ? 1.1 : 1.35, STAY[kind] * up * pace), cue };
      if (at - cue < from + 0.5 || clash(s)) continue;
      const path = kind === 'duck' ? digPath(pad, steps, rng) : undefined;
      spawns.push({ ...s, id: id++, cue: path?.length ?? cue, ...(path ? { path } : {}) });
      lastPad = pad;
      return;
    }
  };
  waves.forEach((w, index) => {
    const end = t + w.bars * 4;
    marks.push({ at: t, title: w.title, sub: w.sub, index });
    if (o.nest !== undefined && o.nest !== null) for (let n = t + 4; n < end - 2; n += 9) place('baby', n, 0.9, [o.nest]);
    if (Object.keys(w.mix).length) for (let at = t + 2; at < end - 1.5; at += w.gap * (difficulty === 'chill' ? 1.4 : 1)) {
      const beat = Math.round(at * 2) / 2, busy = difficulty === 'expert' ? 5 : 4;
      if (during(beat) >= busy) continue;
      let kind = draw(w.mix, rng);
      if (kind === 'baby' && during(beat, 'baby') >= 2) kind = draw({ ...w.mix, baby: 0 }, rng);
      // Frogs and ducks come in on a whole beat, so that the count is easy to feel.
      place(kind, kind === 'frog' || kind === 'duck' ? Math.ceil(beat) : beat, w.up ?? 1);
      if (rng.chance((w.pair ?? 0) * (difficulty === 'expert' ? 1.4 : difficulty === 'chill' ? 0.5 : 1))) place(kind === 'baby' ? draw({ ...w.mix, baby: 0 }, rng) : kind === 'duck' ? 'gus' : kind, Math.ceil(beat), w.up ?? 1);
    }
    t = end;
  });
  spawns.sort((a, b) => a.at - b.at || a.id - b.id);
  return { beats: t, spawns, waves: marks, says: (fixed.says ?? []).map((s) => ({ ...s, at: s.at + from })) };
}

/* ---------- a round ---------- */
export type State = 'cue' | 'up' | 'tickle' | 'leaving' | 'caught' | 'gone';
export interface Critter { spawn: Spawn; state: State; /** Beat it goes home by itself. */ until: number; knocks: number; dodges: number; since: number; step: number }
export type Happening =
  | { type: 'cue' | 'pop' | 'clank' | 'tickle' | 'tease' | 'dodge' | 'wake' | 'tuck'; pad: number; kind: Kind; left?: number }
  | { type: 'step'; pad: number; kind: Kind; from: number; left: number }
  | { type: 'catch'; pad: number; kind: Kind; points: number; perfect: boolean; psychic: boolean; quick: boolean }
  | { type: 'escape'; pad: number; kind: Kind; carrot: boolean }
  | { type: 'whiff' | 'limp' | 'dizzy'; pad: number }
  | { type: 'regrow' };
const POINTS: Record<Kind, number> = { gus: 100, betty: 150, pig: 200, frog: 200, duck: 250, chick: 500, baby: 0 };
export const BELL = 14, BELL_BEATS = 8, REGROW = 8;

export class Round {
  live: Critter[] = [];
  score = 0; combo = 0; best = 0; caught = 0; escaped = 0; wakes = 0; tickles = 0; perfects = 0; psychics = 0; whiffs = 0; babies = 0;
  /** Catches since the dinner bell last rang. */
  bell = 0; bellUntil = -1; dizzyUntil = -1; beat = -Infinity;
  private queue: Spawn[] = [];
  private misses: number[] = [];
  constructor(readonly o: { difficulty: Difficulty; carrots: number; /** Seconds per beat. */ spb: number; /** Carrots cannot run out. */ safe?: boolean }) { this.carrots = o.carrots; }
  carrots: number;
  get safe(): boolean { return this.o.safe ?? this.o.difficulty === 'chill'; }
  get lost(): boolean { return this.carrots <= 0; }
  get multiplier(): number { return 1 + Math.min(4, Math.floor(this.combo / 8)); }
  get idle(): boolean { return !this.queue.length && !this.live.length; }
  add(spawns: Spawn[]): void { this.queue.push(...spawns); this.queue.sort((a, b) => a.at - a.cue - (b.at - b.cue)); }
  /** Voices are played ahead of time by the audio clock, so the game asks what is coming. */
  upcoming(before: number): Spawn[] { return this.queue.filter((s) => s.at - s.cue <= before); }
  clear(): void { this.queue = []; this.live = []; }
  at(pad: number): Critter | undefined { return this.live.find((c) => c.spawn.pad === pad && c.state !== 'gone' && c.state !== 'caught'); }

  private loseCarrot(): boolean { this.combo = 0; if (this.safe && this.carrots <= 1) return false; this.carrots--; return true; }
  update(beat: number): Happening[] {
    const out: Happening[] = [], grace = GRACE / this.o.spb;
    this.beat = beat;
    while (this.queue.length && this.queue[0].at - this.queue[0].cue <= beat) {
      const spawn = this.queue.shift()!;
      this.live.push({ spawn, state: 'cue', until: spawn.at + spawn.up * (spawn.at < this.bellUntil ? 1.6 : 1), knocks: 0, dodges: 0, since: spawn.at - spawn.cue, step: 0 });
      out.push({ type: 'cue', pad: spawn.path?.[0] ?? spawn.pad, kind: spawn.kind });
    }
    for (const c of this.live) {
      const { spawn: s } = c;
      if (c.state === 'cue' && s.path) while (c.step < s.path.length - 1 && beat >= s.at - s.cue + c.step + 1) { c.step++; out.push({ type: 'step', kind: s.kind, from: s.path[c.step - 1], pad: s.path[c.step], left: s.path.length - 1 - c.step }); }
      if (c.state === 'cue' && beat >= s.at) { c.state = 'up'; c.since = s.at; out.push({ type: 'pop', pad: s.pad, kind: s.kind }); if (s.kind === 'baby') this.babies++; }
      if (c.state === 'tickle' && beat - c.since >= NEED) { this.tickles++; out.push(this.take(c, beat, false, false)); }
      if (c.state === 'up' && beat >= c.until) { c.state = 'leaving'; c.since = c.until; }
      if (c.state === 'leaving' && beat >= c.until + grace) {
        c.state = 'gone'; c.since = beat;
        if (s.kind === 'baby') out.push({ type: 'tuck', pad: s.pad, kind: 'baby' });
        else if (s.kind === 'chick') out.push({ type: 'escape', pad: s.pad, kind: 'chick', carrot: false });
        else { this.escaped++; out.push({ type: 'escape', pad: s.pad, kind: s.kind, carrot: this.loseCarrot() }); }
      }
    }
    // Leave a little time for the last animation.
    this.live = this.live.filter((c) => (c.state !== 'gone' && c.state !== 'caught') || beat - c.since < 1.5);
    return out;
  }
  private take(c: Critter, beat: number, perfect: boolean, psychic: boolean): Happening {
    const { kind, pad, at, up } = c.spawn, late = Math.max(0, beat - at) / up;
    c.state = 'caught'; c.since = beat;
    if (kind !== 'chick') this.caught++;
    this.combo++; this.best = Math.max(this.best, this.combo); this.bell = Math.min(BELL, this.bell + 1);
    if (perfect) this.perfects++;
    if (psychic) this.psychics++;
    const points = Math.round((POINTS[kind] + 50 * Math.max(0, 1 - late) + (perfect ? 100 : 0) + (psychic ? 100 : 0)) * this.multiplier / 10) * 10;
    this.score += points;
    return { type: 'catch', pad, kind, points, perfect, psychic, quick: late < 0.25 };
  }
  hit(pad: number, beat: number): Happening[] {
    const { difficulty, spb } = this.o, out: Happening[] = [];
    if (beat < this.dizzyUntil) return [{ type: 'limp', pad }];
    const c = this.at(pad), kind = c?.spawn.kind;
    const early = c?.state === 'cue' && beat >= c.spawn.at - 0.6 && kind !== 'baby' && kind !== 'duck' && kind !== 'frog';
    if (!c || !kind || c.state === 'tickle' || (c.state === 'cue' && !early)) {
      if (c?.state === 'tickle') return out;
      this.whiffs++;
      if (difficulty !== 'chill') {
        this.combo = difficulty === 'expert' ? 0 : Math.floor(this.combo / 2);
        this.misses = [...this.misses.filter((b) => beat - b < 3), beat];
        // Hammering everything makes the hammer dizzy.
        if (this.misses.length >= 6) { this.misses = []; this.dizzyUntil = beat + 3; return [{ type: 'dizzy', pad }]; }
      }
      return [{ type: 'whiff', pad }];
    }
    if (kind === 'baby') {
      c.state = 'caught'; c.since = beat; this.wakes++;
      this.score = Math.max(0, this.score - 200);
      this.loseCarrot();
      return [{ type: 'wake', pad, kind }];
    }
    if (kind === 'betty' && c.knocks === 0) { c.knocks = 1; c.until = Math.max(c.until, beat + 1.4 * PACE[difficulty]); if (early) { c.state = 'up'; c.since = beat; } return [{ type: 'clank', pad, kind }]; }
    if (kind === 'pig') { c.state = 'tickle'; c.since = beat; return [{ type: 'tickle', pad, kind }]; }
    if (kind === 'frog') {
      const off = Math.abs(beat - Math.round(beat)) * spb;
      if (off > BEAT_WINDOW[difficulty]) {
        this.combo = difficulty === 'chill' ? this.combo : 0;
        if (++c.dodges >= 3 && difficulty !== 'chill') { c.until = Math.min(c.until, beat); }
        return [{ type: 'dodge', pad, kind, left: 3 - c.dodges }];
      }
      out.push(this.take(c, beat, off <= PERFECT * (difficulty === 'chill' ? 1.6 : 1), false));
    } else out.push(this.take(c, beat, false, early));
    const count = difficulty === 'expert' ? this.combo : this.caught;
    if (out[0].type === 'catch' && count > 0 && count % REGROW === 0 && this.carrots < this.o.carrots) { this.carrots++; out.push({ type: 'regrow' }); }
    return out;
  }
  release(pad: number, beat: number): Happening[] {
    const c = this.at(pad);
    if (c?.state !== 'tickle') return [];
    if (beat - c.since >= NEED - GRACE / this.o.spb) { this.tickles++; return [this.take(c, beat, false, false)]; }
    c.state = 'up'; c.until = Math.max(c.until, beat + 1); c.since = beat;
    return [{ type: 'tease', pad, kind: 'pig' }];
  }
  /** Grandma puts one carrot back between waves, so that one bad wave is not the end of the night. */
  replant(): Happening[] { if (this.lost || this.carrots >= this.o.carrots) return []; this.carrots++; return [{ type: 'regrow' }]; }
  /** Dinner time: everyone stays up to listen. */
  ring(beat: number): boolean {
    if (this.bell < BELL) return false;
    this.bell = 0; this.bellUntil = beat + BELL_BEATS;
    for (const c of this.live) if (c.state === 'cue' || c.state === 'up') c.until += c.spawn.up * 0.6;
    return true;
  }
}
/** 1 for getting through, 2 for a tidy job, 3 for a nearly perfect night. */
export function starsFor(r: Pick<Round, 'caught' | 'escaped' | 'wakes'>, won: boolean): Stars {
  if (!won) return 0;
  const share = r.caught / Math.max(1, r.caught + r.escaped);
  return share >= 0.95 && r.wakes === 0 ? 3 : share >= 0.85 && r.wakes <= 1 ? 2 : 1;
}

/* ---------- the baron ---------- */
export interface Phrase { notes: { pad: number; at: number }[]; /** Beats for the call; the answer gets as many and two more. */ beats: number; phase: number }
const RHYTHMS: Record<number, number[][]> = {
  3: [[0, 1, 2], [0, 1.5, 2.5], [0, 0.5, 2]], 4: [[0, 1, 2, 3], [0, 1, 1.5, 2.5], [0, 0.5, 1, 2]], 5: [[0, 1, 2, 3, 4], [0, 1, 1.5, 2, 4], [0, 1.5, 3, 4, 5]],
  6: [[0, 1, 2, 3, 4, 5], [0, 1, 2, 2.5, 3, 5], [0, 0.5, 1, 3, 4, 5]], 7: [[0, 1, 2, 3, 4, 5, 6], [0, 1, 1.5, 2, 4, 5, 6]],
};
export const PIPES = [[5, 6, 9, 10], [4, 5, 6, 7, 9, 10], [4, 5, 6, 7, 8, 9, 10, 11]];
/** Six phrases in three acts, each longer than the last. */
export function makePhrases(difficulty: Difficulty, rng: Rng): Phrase[] {
  const more = difficulty === 'expert' ? 1 : 0;
  return ([[0, 3], [0, 4], [1, 4], [1, 5], [2, 5], [2, 6]] as const).map(([phase, len]) => {
    const n = difficulty === 'chill' ? Math.min(4, Math.max(3, len - 1)) : len + more, rhythm = rng.pick(RHYTHMS[n]), notes: Phrase['notes'] = [];
    // Never three of the same pipe in a row, and at least two different ones.
    for (const at of rhythm) { let pad = rng.pick(PIPES[phase]); while (notes.at(-1)?.pad === pad && (notes.at(-2)?.pad === pad || notes.length === 1)) pad = rng.pick(PIPES[phase]); notes.push({ pad, at }); }
    return { notes, beats: rhythm[rhythm.length - 1] < 4 ? 4 : 8, phase };
  });
}
export type DuelEvent = { type: 'call'; pad: number; index: number } | { type: 'yourTurn' } | { type: 'right'; pad: number; index: number; onBeat: boolean; points: number } | { type: 'wrong'; pad: number; want: number } | { type: 'slow'; want: number } | { type: 'phrase'; index: number; clean: boolean; points: number } | { type: 'again' };
/** Call and response. The baron starts a phrase on a bar line; the answer may be free in time, but keeping his rhythm pays more. */
export class Duel {
  index = 0; mode: 'rest' | 'call' | 'answer' | 'over' = 'rest'; start = 0; position = 0; tries = 0; score = 0; onBeats = 0; flubs = 0; combo = 0; best = 0;
  private called = 0; private good = true;
  constructor(readonly phrases: Phrase[], readonly o: { spb: number; difficulty: Difficulty }) {}
  get phrase(): Phrase { return this.phrases[Math.min(this.index, this.phrases.length - 1)]; }
  get deadline(): number { const { beats } = this.phrase; return this.start + beats * 2 + (this.o.difficulty === 'chill' ? 8 : this.o.difficulty === 'normal' ? 3 : 1.5); }
  get want(): number | null { return this.mode === 'answer' ? this.phrase.notes[this.position]?.pad ?? null : null; }
  begin(beat: number): void { this.mode = 'call'; this.start = beat; this.called = 0; this.position = 0; this.good = true; }
  update(beat: number): DuelEvent[] {
    const out: DuelEvent[] = [], { notes, beats } = this.phrase;
    if (this.mode === 'call') {
      while (this.called < notes.length && beat >= this.start + notes[this.called].at) { out.push({ type: 'call', pad: notes[this.called].pad, index: this.called }); this.called++; }
      if (beat >= this.start + beats - 0.5) { this.mode = 'answer'; out.push({ type: 'yourTurn' }); }
    } else if (this.mode === 'answer' && beat >= this.deadline) { this.tries++; this.flubs++; this.combo = 0; this.mode = 'rest'; out.push({ type: 'slow', want: notes[this.position].pad }); }
    return out;
  }
  hit(pad: number, beat: number): DuelEvent[] {
    if (this.mode !== 'answer') return [];
    const { notes, beats } = this.phrase, note = notes[this.position];
    if (note.pad !== pad) { this.tries++; this.flubs++; this.combo = 0; this.mode = 'rest'; return [{ type: 'wrong', pad, want: note.pad }]; }
    const onBeat = Math.abs(beat - (this.start + beats + note.at)) * this.o.spb <= 0.14, index = this.position++;
    this.combo++; this.best = Math.max(this.best, this.combo);
    if (onBeat) this.onBeats++; else this.good = false;
    const points = (onBeat ? 200 : 100) * (1 + Math.min(4, Math.floor(this.combo / 8)));
    this.score += points;
    const out: DuelEvent[] = [{ type: 'right', pad, index, onBeat, points }];
    if (this.position === notes.length) {
      const bonus = 500 + (this.good ? 500 : 0) + (this.tries === 0 ? 250 : 0);
      this.score += bonus; this.tries = 0; this.index++; this.mode = this.index >= this.phrases.length ? 'over' : 'rest';
      out.push({ type: 'phrase', index: this.index, clean: this.good, points: bonus });
    }
    return out;
  }
}
export const duelStars = (flubs: number, escaped: number, won: boolean): Stars => (!won ? 0 : flubs + escaped === 0 ? 3 : flubs + escaped <= 3 ? 2 : 1);

/* ---------- party ---------- */
export const PARTY_ROUNDS = 3;
/** Who plays, in which round, and with how many points. Everybody meets the same critters in the same round. */
export class Party {
  scores: number[]; turn = 0; nests: (number | null)[] = [];
  constructor(readonly players: number) { this.scores = Array.from({ length: players }, () => 0); }
  get player(): number { return this.turn % this.players; }
  get round(): number { return Math.floor(this.turn / this.players); }
  get over(): boolean { return this.turn >= this.players * PARTY_ROUNDS; }
  /** Ends a turn. nest is where this player hides the baby for the next one. */
  end(points: number, nest: number | null): void { this.scores[this.player] += points; this.turn++; this.nests[this.turn] = nest; }
  get nest(): number | null { return this.nests[this.turn] ?? null; }
  /** Player numbers, best first. */
  get ranking(): number[] { return this.scores.map((_s, i) => i).sort((a, b) => this.scores[b] - this.scores[a] || a - b); }
  get draw(): boolean { const [a, b] = this.ranking; return this.scores[a] === this.scores[b]; }
}
