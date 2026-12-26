/** Rules of World Tour: the plan of a show, judging, the crowd, rehearsal. Pure code: time comes in as beats and as a function that turns a beat into seconds late (+) or early (-). */
import { DRUM, note } from '../../../music/notation';
import type { Difficulty, Song, Stars } from '../../types';
import { arrange, type FormBar } from './band';
import { barTicks, melodyOf, padsOf, type Song8 } from './songs';

export const STAGE_PADS = [12, 13, 14, 15] as const;
/** Seconds late (+) or early (-) for a beat, at the moment in question. */
export type Err = (beat: number) => number;
export type NoteState = 'wait' | 'perfect' | 'good' | 'miss';
export interface TourNote { id: number; beat: number; len: number; pad: number; n: number; state: NoteState }

export const RULES: Record<Difficulty, { perfect: number; good: number; rate: number; loss: number; floor: number; win: number }> = {
  chill: { perfect: 0.09, good: 0.2, rate: 0.85, loss: 0.5, floor: 0.2, win: 0 },
  normal: { perfect: 0.05, good: 0.12, rate: 1, loss: 2.4, floor: 0, win: 0.45 },
  expert: { perfect: 0.04, good: 0.09, rate: 1.12, loss: 3.2, floor: 0, win: 0.6 },
};
/** How excited the crowd must be to ask for more. */
export const ENCORE_AT = 0.6;

/* ---------- judging ---------- */
export type Verdict = 'perfect' | 'good' | 'early' | 'late' | 'stray';
export class Judge {
  private from = 0;
  constructor(public notes: TourNote[], private perfect: number, private good: number) {}
  hit(pad: number, err: Err): { kind: Verdict; note: TourNote | null; off: number } {
    let best: TourNote | null = null, off = 0;
    for (let i = this.from; i < this.notes.length; i++) {
      const n = this.notes[i], e = err(n.beat);
      if (e < -0.45) break;
      if (n.pad !== pad || n.state !== 'wait') continue;
      if (!best || Math.abs(e) < Math.abs(off)) { best = n; off = e; }
    }
    if (!best) return { kind: 'stray', note: null, off: 0 };
    if (Math.abs(off) > this.good) return { kind: off < 0 ? 'early' : 'late', note: null, off };
    best.state = Math.abs(off) <= this.perfect ? 'perfect' : 'good';
    return { kind: best.state, note: best, off };
  }
  /** Notes that can no longer be reached. */
  sweep(err: Err): TourNote[] {
    const gone: TourNote[] = [];
    for (; this.from < this.notes.length; this.from++) {
      const n = this.notes[this.from];
      if (err(n.beat) <= this.good) break;
      if (n.state === 'wait') { n.state = 'miss'; gone.push(n); }
    }
    return gone;
  }
  /** 0..1 over the notes that have been decided. */
  accuracy(): number {
    const done = this.notes.filter((n) => n.state !== 'wait');
    return done.length ? done.reduce((s, n) => s + (n.state === 'perfect' ? 1 : n.state === 'good' ? 0.75 : 0), 0) / done.length : 0;
  }
  count(state: NoteState): number { return this.notes.filter((n) => n.state === state).length; }
  next(n: number): TourNote[] { const out: TourNote[] = []; for (let i = this.from; i < this.notes.length && out.length < n; i++) if (this.notes[i].state === 'wait') out.push(this.notes[i]); return out; }
}

/* ---------- the plan of a show ---------- */
export type StageFx = 'flames' | 'lasers' | 'confetti' | 'wave';
export const STAGE_FX: StageFx[] = ['flames', 'lasers', 'confetti', 'wave'];
export interface Cue { beat: number; pad: number; done: boolean; missed: boolean }
export interface Hold { from: number; to: number; held: number; done: boolean }
export interface Build { from: number; to: number; fill: number; done: boolean }
export interface Plan {
  main: Song; encore: Song; bye: Song;
  notes: TourNote[]; encoreNotes: TourNote[];
  cues: Cue[]; holds: Hold[]; builds: Build[]; claps: Cue[];
  marks: { beat: number; name: string }[];
  /** All in beats of the whole show. */
  introTo: number; noise: number; build: number; decide: number; mainTo: number; encoreTo: number; finale: number; byeAt: number;
  bar: number;
}
/** Bars that last about four to five seconds: the length of intros and builds. */
export const breath = (s: Song8): number => { const sec = (s.beats * 60) / s.bpm; return sec < 1.5 ? 4 : 2; };
const pickup = (s: Song8): number => { const first = melodyOf(s).notes[0].t, bar = barTicks(s); return first < bar ? bar - first : 0; };

/** Fewer notes for a relaxed evening: the ones on the beat stay, the band plays the others. */
export function simplify(notes: TourNote[], minBeats: number): TourNote[] {
  const strong = (n: TourNote) => Math.abs(n.beat - Math.round(n.beat)) < 0.01, out: TourNote[] = [];
  notes.forEach((n, i) => {
    const last = out[out.length - 1], next = notes.slice(i + 1).find(strong);
    if (last && n.beat - last.beat < minBeats - 0.01) return;
    if (!strong(n) && next && next.beat - n.beat < minBeats - 0.01) return;
    out.push(n);
  });
  return out;
}

export function planShow(s: Song8, difficulty: Difficulty): Plan {
  const bar = barTicks(s), beats = s.beats, { notes: written, bars } = melodyOf(s), pads = padsOf(s).notes, chords = s.chords.split('|').map((c) => c.trim()), p = pickup(s), air = breath(s);
  let id = 0;
  const place = (from: number, to: number, shift: number): TourNote[] => written.flatMap((n, i) => (n.t >= from && n.t < to ? [{ id: id++, beat: (n.t + shift) / 96, len: n.d / 96, pad: pads[i].pad, n: n.n, state: 'wait' as const }] : []));
  const form: FormBar[] = Array.from({ length: air }, (_, i) => ({ chord: i === air - 1 && p ? s.turn : s.home, energy: i ? 1 : 0, role: 'intro', src: 0 }));
  const notes: TourNote[] = [], marks: Plan['marks'] = [], ends: number[] = [];
  s.passes.forEach((energy, pass) => {
    const at = form.length;
    notes.push(...place(bar - p, (bars + 1) * bar - (pass < s.passes.length - 1 ? 0 : 0), (at - 1) * bar));
    for (const sec of s.sections) { marks.push({ beat: (at + sec.from - 1) * beats, name: sec.name }); ends.push((at + sec.to) * beats); }
    for (let i = 0; i < bars; i++) form.push({ chord: chords[i], energy: Number(energy[i]), role: 'tune', src: i + 1 });
  });
  const parts = s.sections.length, drops = s.drops ?? [parts, 2];
  const builds: Build[] = drops.map((part, pass) => { const to = ends[pass * parts + part - 1]; return { from: to - air * beats, to, fill: 0, done: false }; });
  const noise = form.length * beats;
  for (let i = 0; i < air; i++) form.push({ chord: s.home, energy: 2, role: 'noise', src: 0 });
  const build = form.length * beats;
  for (let i = 0; i < air; i++) form.push({ chord: s.turn, energy: 2, role: 'build', src: 0 });
  const mainTo = form.length * beats;
  builds.push({ from: build, to: mainTo, fill: 0, done: false });

  const [a, b] = s.chorus, again: FormBar[] = [];
  for (let i = a; i <= b; i++) again.push({ chord: chords[i - 1], energy: 3, role: 'tune', src: i });
  again.push({ chord: s.turn, energy: 3, role: 'end', src: 0 }, { chord: s.home, energy: 3, role: 'last', src: 0 });
  const encoreNotes = place(a * bar - p, (b + 1) * bar - (b === bars ? 0 : p), mainTo * 96 - a * bar), encoreTo = mainTo + (b - a + 1) * beats;

  const easy = difficulty === 'chill', least = 0.42 / (60 / (s.bpm * RULES[difficulty].rate));
  const mine = easy ? simplify(notes, least) : notes, mineEncore = easy ? simplify(encoreNotes, least) : encoreNotes;
  /** The band doubles the tune; how loud is up to the game. Notes a relaxed player does not get are always played. */
  const doubled = (all: TourNote[], own: TourNote[], shift: number): Song['parts'] => {
    const ev = (n: TourNote) => note((n.beat - shift) * 96, n.len * 90, n.n, 0.75), rest = all.filter((n) => !own.includes(n) && n.beat >= shift);
    return [{ id: 'guide', instrumentId: s.lead, volume: 0.5, reverb: 0.15, notes: own.filter((n) => n.beat >= shift).map(ev) }, ...(rest.length ? [{ id: 'helper', instrumentId: s.lead, volume: 0.55, reverb: 0.15, notes: rest.map(ev) }] : [])];
  };
  const onsets = notes.map((n) => ({ t: Math.round(n.beat * 96) })), later = encoreNotes.map((n) => ({ t: Math.round((n.beat - mainTo) * 96) })).filter((n) => n.t >= 0);
  const effects = { id: 'fx', instrumentId: 'fx:riser', volume: 0.35, reverb: 0.2, notes: builds.map((x) => ({ ...note(x.to * 96 - 1, 96, 60, 0.8), i: 'fx:impact' })) };
  const main: Song = { bpm: s.bpm, beats: mainTo, bar: beats, parts: [...arrange(s, form, onsets), ...doubled([...notes, ...encoreNotes.filter((n) => n.beat < mainTo)], [...mine, ...mineEncore.filter((n) => n.beat < mainTo)], 0), effects] };
  const encore: Song = { bpm: s.bpm * 1.06, beats: again.length * beats, bar: beats, parts: [...arrange(s, again, later), ...doubled(encoreNotes, mineEncore, mainTo)] };
  const bye: Song = { bpm: s.bpm, beats: 2 * beats, bar: beats, parts: arrange(s, [{ chord: s.home, energy: 1, role: 'end', src: 0 }, { chord: s.home, energy: 1, role: 'last', src: 0 }], []) };

  // Live effects at the end of a part, except the very first one and where a build is running.
  const wide = Math.max(2, beats === 3 ? 3 : 2);
  const holds: Hold[] = ends.slice(1).filter((to) => !builds.some((x) => to > x.from && to <= x.to)).map((to) => ({ from: to - wide, to, held: 0, done: false }));
  // Stage cues where the tune leaves both hands free.
  const cues: Cue[] = [];
  const bands = main.parts.find((x) => x.id === 'answer')?.notes.map((x) => x.t / 96) ?? [];
  /** Half a second to the nearest note leaves a hand free. */
  const free = 0.42 / (60 / s.bpm);
  ends.forEach((to, i) => {
    const from = i % parts ? ends[i - 1] : to - (s.sections[i % parts].to - s.sections[i % parts].from + 1) * beats;
    let got = 0;
    for (let beat = from; beat < to && got < 2; beat++) {
      if (holds.some((h) => beat >= h.from - 1 && beat < h.to) || (cues.length && beat - cues[cues.length - 1].beat < 4)) continue;
      if (notes.some((n) => Math.abs(n.beat - beat) < Math.min(0.95, free)) || (s.replies && !bands.includes(beat))) continue;
      cues.push({ beat, pad: STAGE_PADS[cues.length % 4], done: false, missed: false }); got++;
    }
    // No gap at all: both hands together on the last long note.
    const last = got ? undefined : [...notes].reverse().find((n) => n.beat >= from && n.beat < to && Number.isInteger(n.beat) && n.len >= 0.7 && !holds.some((h) => n.beat >= h.from - 1 && n.beat < h.to));
    if (last) cues.push({ beat: last.beat, pad: STAGE_PADS[cues.length % 4], done: false, missed: false });
  });
  const claps: Cue[] = Array.from({ length: air * beats }, (_, i) => ({ beat: noise + i, pad: -1, done: false, missed: false }));
  return { main, encore, bye, notes: mine, encoreNotes: mineEncore, cues, holds, builds, claps, marks, introTo: air * beats, noise, build, decide: mainTo - beats - 1.5, mainTo, encoreTo, finale: encoreTo + beats, byeAt: mainTo + beats, bar: beats };
}

/* ---------- the crowd and the score ---------- */
export type ShowEvent =
  | { type: 'miss'; note: TourNote } | { type: 'cue-missed'; cue: Cue } | { type: 'hold-end'; hold: Hold } | { type: 'drop'; build: Build }
  | { type: 'warning' } | { type: 'encore'; earned: boolean } | { type: 'stopped' } | { type: 'over' };
export const multiplier = (combo: number): number => Math.min(4, 1 + Math.floor(combo / 10) * 0.5);

export class Show {
  readonly judge: Judge;
  score = 0; combo = 0; best = 0; strays = 0; misses = 0;
  /** 0..1, how much the crowd is with you. */
  hype = 0.42;
  encore: boolean | null = null;
  over = false; stopped = false; finaleHit: Verdict | null = null;
  feverTo = -1; missRow = 0;
  private emptySince: number | null = null;
  private gain: number;
  constructor(readonly plan: Plan, readonly difficulty: Difficulty) {
    const r = RULES[difficulty];
    this.judge = new Judge([...plan.notes], r.perfect, r.good);
    this.gain = 1.25 / plan.notes.length;
  }
  private cheer(v: number): void { this.hype = Math.min(1, Math.max(RULES[this.difficulty].floor, this.hype + v)); if (this.hype > 0.02) this.emptySince = null; }
  /** Beat at which the last hit of the show is due. */
  get finale(): number { return this.encore ? this.plan.finale : this.plan.byeAt; }
  get phase(): 'intro' | 'tune' | 'noise' | 'build' | 'encore' | 'end' { return this.phaseAt(this.beat); }
  beat = 0;
  private phaseAt(b: number) {
    const p = this.plan;
    return b < p.introTo ? 'intro' : b < p.noise ? 'tune' : b < p.build ? 'noise' : b < p.mainTo ? 'build' : this.encore && b < p.encoreTo ? 'encore' : 'end';
  }
  private pay(points: number, beat: number): number { const v = Math.round(points * multiplier(this.combo) * (beat < this.feverTo ? 2 : 1)); this.score += v; return v; }

  hit(pad: number, err: Err): { kind: Verdict | 'cue' | 'clap' | 'finale' | 'fx' | 'free'; note?: TourNote; cue?: Cue; off: number; points: number } {
    const { good, perfect } = RULES[this.difficulty], stage = pad >= 12;
    if (this.over) return { kind: 'free', off: 0, points: 0 };
    const phase = this.phase;
    if (phase === 'end') {
      const off = err(this.finale);
      if (!this.finaleHit && Math.abs(off) <= Math.max(good, 0.15)) { this.finaleHit = Math.abs(off) <= perfect * 1.5 ? 'perfect' : 'good'; this.cheer(0.1); return { kind: 'finale', off, points: this.pay(500, this.finale) }; }
      const last = stage ? null : this.judge.hit(pad, err);
      if (last?.note) { this.combo++; this.best = Math.max(this.best, this.combo); return { kind: last.kind, note: last.note, off: last.off, points: this.pay(last.kind === 'perfect' ? 100 : 60, last.note.beat) }; }
      return { kind: 'free', off, points: 0 };
    }
    if (stage || phase === 'noise') {
      const list = phase === 'noise' ? this.plan.claps : this.plan.cues;
      const cue = list.find((c) => !c.done && !c.missed && (c.pad < 0 || c.pad === pad) && Math.abs(err(c.beat)) <= Math.max(good, 0.14));
      if (cue) { cue.done = true; const clap = cue.pad < 0; this.cheer(clap ? 0.03 : 0.045); return { kind: clap ? 'clap' : 'cue', cue, off: err(cue.beat), points: this.pay(clap ? 60 : 250, cue.beat) }; }
      if (phase === 'noise') { const wait = this.judge.hit(pad, err); if (wait.note) return { ...wait, note: wait.note, points: 0 }; }
      return { kind: 'fx', off: 0, points: 0 };
    }
    const r = this.judge.hit(pad, err);
    if (r.note) {
      const points = this.pay(r.kind === 'perfect' ? 100 : 60, r.note.beat);
      this.combo++; this.best = Math.max(this.best, this.combo); this.missRow = 0;
      this.cheer(this.gain * (r.kind === 'perfect' ? 1 : 0.6));
      return { kind: r.kind, note: r.note, off: r.off, points };
    }
    // Hits a hair before or after the clapping part still count as claps.
    const near = this.plan.claps.find((c) => !c.done && !c.missed && Math.abs(err(c.beat)) <= Math.max(good, 0.14));
    if (near) { near.done = true; this.cheer(0.03); return { kind: 'clap', cue: near, off: err(near.beat), points: this.pay(60, near.beat) }; }
    // Between phrases you may noodle; a wrong pad while a note is due costs the combo.
    const due = this.judge.next(1)[0];
    if (!due || Math.abs(err(due.beat)) > 0.45) return { kind: 'free', off: 0, points: 0 };
    this.strays++; this.combo = 0; this.cheer(-this.gain * RULES[this.difficulty].loss * 0.35);
    return { kind: r.kind, off: r.off, points: 0 };
  }
  /** K1 moved during a build. Any turning counts, wherever the knob stands. */
  turn(delta: number): void { const b = this.activeBuild(); if (b) b.fill = Math.min(1, b.fill + Math.abs(delta) / 0.85); }
  activeBuild(): Build | undefined { return this.plan.builds.find((b) => !b.done && this.beat >= b.from && this.beat < b.to); }
  activeHold(): Hold | undefined { return this.plan.holds.find((h) => !h.done && this.beat >= h.from - 0.35 && this.beat < h.to); }

  /** Once per frame. held = the effect button is down. */
  update(beat: number, err: Err, held: boolean): ShowEvent[] {
    const out: ShowEvent[] = [], p = this.plan, passed = Math.max(0, beat - this.beat), rule = RULES[this.difficulty];
    if (this.over) return out;
    this.beat = beat;
    for (const note of this.judge.sweep(err)) { this.misses++; this.missRow++; this.combo = 0; this.cheer(-this.gain * rule.loss); out.push({ type: 'miss', note }); }
    for (const c of [...p.cues, ...p.claps]) if (!c.done && !c.missed && err(c.beat) > 0.16) { c.missed = true; out.push({ type: 'cue-missed', cue: c }); }
    for (const h of p.holds) {
      if (h.done) continue;
      if (held && beat >= h.from && beat - passed < h.to) h.held = Math.min(1, h.held + Math.min(passed, beat - h.from) / (h.to - h.from));
      if (beat >= h.to) { h.done = true; if (h.held > 0.2) { this.cheer(0.05 * h.held); this.pay(400 * h.held, h.to); } out.push({ type: 'hold-end', hold: h }); }
    }
    for (const b of p.builds) if (!b.done && beat >= b.to) { b.done = true; if (b.fill > 0.3) { this.cheer(0.07 * b.fill); this.pay(800 * b.fill, b.to); if (b.fill > 0.9) this.feverTo = b.to + 4 * Math.max(2, p.bar); } out.push({ type: 'drop', build: b }); }
    if (this.encore === null && beat >= p.decide) {
      this.encore = this.difficulty === 'chill' || this.hype >= ENCORE_AT;
      if (this.encore) this.judge.notes.push(...p.encoreNotes);
      out.push({ type: 'encore', earned: this.encore });
    }
    if (this.hype <= 0.001 && rule.floor === 0) {
      if (this.emptySince === null) { this.emptySince = beat; out.push({ type: 'warning' }); }
      else if (beat - this.emptySince > 8 && beat < p.noise) { this.stopped = this.over = true; out.push({ type: 'stopped' }); return out; }
    }
    if (this.encore !== null && err(this.finale) > 0.3) { this.over = true; out.push({ type: 'over' }); }
    return out;
  }
  /** Notes the player really was asked to play. */
  accuracy(): number { return Math.max(0, this.judge.accuracy() - (this.strays * 0.15) / Math.max(1, this.judge.notes.length)); }
  result(): { win: boolean; stars: Stars; accuracy: number } {
    const a = this.accuracy(), win = !this.stopped && a >= RULES[this.difficulty].win;
    return { win, accuracy: a, stars: !win ? 0 : a >= 0.86 && this.encore ? 3 : a >= 0.66 ? 2 : 1 };
  }
}

/* ---------- rehearsal ---------- */
export type RehearseMode = 'wait' | 'time';
export interface Part4 { name: string; from: number; to: number; /** Beats in the written tune, pickup included. */ start: number; end: number; notes: TourNote[] }
export function rehearsalParts(s: Song8): Part4[] {
  const bar = barTicks(s), { notes } = melodyOf(s), pads = padsOf(s).notes, p = pickup(s);
  let id = 0;
  return s.sections.map((sec) => {
    const start = (sec.from * bar - p) / 96, end = ((sec.to + 1) * bar - p) / 96;
    return { ...sec, start, end, notes: notes.flatMap((n, i) => (n.t / 96 >= start - 1e-6 && n.t / 96 < end - 1e-6 ? [{ id: id++, beat: n.t / 96, len: n.d / 96, pad: pads[i].pad, n: n.n, state: 'wait' as const }] : [])) };
  });
}
/** The band for the whole tune once, as in the first time through, with the pickup bar in front. */
export function rehearsalSong(s: Song8): Song {
  const bar = barTicks(s), { notes, bars } = melodyOf(s), chords = s.chords.split('|');
  const form: FormBar[] = [{ chord: s.turn, energy: 0, role: 'tune', src: 0 }, ...Array.from({ length: bars }, (_, i): FormBar => ({ chord: chords[i], energy: Math.min(2, Number(s.passes[0][i])), role: 'tune', src: i + 1 }))];
  return { bpm: s.bpm, beats: ((bars + 1) * bar) / 96, bar: s.beats, parts: [...arrange(s, form, notes), { id: 'guide', instrumentId: s.lead, volume: 0.6, reverb: 0.15, notes: notes.map((n) => note(n.t, n.d * 0.94, n.n, 0.8)) }] };
}
/** Cut beats from..to out of a song. */
export function slice(song: Song, from: number, to: number): Song {
  return { ...song, beats: to - from, parts: song.parts.map((p) => ({ ...p, notes: p.notes.filter((n) => n.t >= from * 96 - 0.5 && n.t < to * 96 - 0.5).map((n) => ({ ...n, t: n.t - from * 96, d: Math.min(n.d, to * 96 - n.t) })) })).filter((p) => p.notes.length) };
}
/** A four-bar groove for the choice before the show. */
export function vamp(s: Song8): Song {
  const form: FormBar[] = Array.from({ length: 4 }, (_, i) => ({ chord: i % 4 === 3 ? s.turn : s.home, energy: 1, role: 'intro', src: 0 }));
  return { bpm: s.bpm, beats: 4 * s.beats, bar: s.beats, parts: [...arrange(s, form, []), { id: 'count', instrumentId: s.band.kit, volume: 0, notes: [note(0, 24, DRUM.rim, 0.1)] }] };
}

/** Practice where the music waits: the position runs on, and stops in front of every note until the right pad is hit. */
export class WaitRun {
  pos: number; wrong = 0; waiting = false;
  private i = 0;
  constructor(readonly part: Part4, lead = 1) { this.pos = part.start - lead; for (const n of part.notes) n.state = 'wait'; }
  get next(): TourNote | null { return this.part.notes[this.i] ?? null; }
  get done(): boolean { return !this.next && this.pos >= this.part.end; }
  /** Moves on and returns the stretch that was passed, for the band to play. */
  advance(beats: number): [number, number] {
    const from = this.pos, gate = this.next?.beat ?? Infinity;
    this.pos = Math.min(this.pos + beats, gate, this.part.end);
    this.waiting = this.pos >= gate;
    return [from, this.pos];
  }
  hit(pad: number): 'right' | 'wrong' | 'early' {
    const n = this.next;
    if (!n) return 'early';
    if (pad !== n.pad) { if (n.beat - this.pos < 0.6) this.wrong++; return 'wrong'; }
    if (n.beat - this.pos > 0.5) return 'early';
    n.state = 'perfect'; this.i++; this.waiting = false;
    return 'right';
  }
}
