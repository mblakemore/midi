/** Music generators. Pure and seedable. All return notes in ticks for one pattern. */
import { DEFAULT_PALETTE, makePattern, makeTrack, uid } from '../defaults';
import { TICKS_PER_BAR, TICKS_PER_STEP, type NoteEvent, type Pattern, type Project, type ScaleId } from '../types';
import { degreeChord, harmonyAt, pc, readHarmony, type Harmony } from './harmony';
import { arpeggio, bassLine, comp, DRUM, drumHit, note, type DrumRows } from './notation';
import { retunePads } from './pads';
import { makeRng, type Rng } from './rng';
import { STYLES, type Genre } from './styles';
import { inScale, parentScale, scaleNotes, SCALES, snapToScale } from './theory';

export type { Genre } from './styles';
export const GENRES: { id: Genre; name: string; emoji: string; bpm: number; swing: number; kitId: string }[] = [
  { id: 'hiphop', name: 'Hip-Hop', emoji: '🎤', bpm: 90, swing: 0.35, kitId: 'kit:808' },
  { id: 'house', name: 'House', emoji: '🏠', bpm: 124, swing: 0.15, kitId: 'kit:909' },
  { id: 'techno', name: 'Techno', emoji: '⚙️', bpm: 132, swing: 0, kitId: 'kit:industrial' },
  { id: 'trap', name: 'Trap', emoji: '🔥', bpm: 142, swing: 0, kitId: 'kit:trap' },
  { id: 'lofi', name: 'Lo-Fi', emoji: '📼', bpm: 78, swing: 0.5, kitId: 'kit:lofi' },
  { id: 'rock', name: 'Rock', emoji: '🤘', bpm: 122, swing: 0, kitId: 'kit:acoustic' },
  { id: 'funk', name: 'Funk', emoji: '🕺', bpm: 104, swing: 0.2, kitId: 'kit:acoustic' },
  { id: 'dnb', name: 'Drum & Bass', emoji: '🥁', bpm: 174, swing: 0, kitId: 'kit:909' },
  { id: 'reggaeton', name: 'Reggaeton', emoji: '🌴', bpm: 95, swing: 0, kitId: 'kit:808' },
  { id: 'synthwave', name: 'Synthwave', emoji: '🌆', bpm: 108, swing: 0, kitId: 'kit:synthwave' },
  { id: 'chiptune', name: 'Chiptune', emoji: '👾', bpm: 140, swing: 0, kitId: 'kit:chip' },
  { id: 'bossa', name: 'Bossa Nova', emoji: '🏖️', bpm: 132, swing: 0, kitId: 'kit:acoustic' },
];
/** density and complexity are 0..1, bars 1..8. */
export interface GenOptions { genre: Genre; bars: number; key: number; scale: ScaleId; density: number; complexity: number; seed: number }

const S = TICKS_PER_STEP;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const barCount = (o: GenOptions) => Math.min(8, Math.max(1, Math.round(o.bars)));
/** Lists run from sparse to busy: aim by density, with a little luck. */
const byDensity = <T>(items: readonly T[], density: number, rng: Rng): T =>
  items[Math.min(items.length - 1, Math.max(0, Math.round(clamp01(density) * (items.length - 1) + rng.range(-0.45, 0.45))))];

/* ---------- drums ---------- */

export function genBeat(o: GenOptions): NoteEvent[] {
  const style = STYLES[o.genre], bars = barCount(o), rng = makeRng(o.seed, 'beat' + o.genre);
  const density = clamp01(o.density), complexity = clamp01(o.complexity);
  const hits = new Map<string, NoteEvent[]>();
  const put = (bar: number, step: number, piece: number, char: string, level = 1) => {
    const key = bar + ':' + step + ':' + piece, had = hits.get(key);
    const next = drumHit(char, bar * TICKS_PER_BAR + step * S, piece, level);
    if (next.length && (!had || had[0].v < next[0].v)) hits.set(key, next);
  };
  const addRows = (rows: DrumRows, thin: boolean) => {
    for (const [name, text] of Object.entries(rows)) {
      const source = text.split('|'), hat = name === 'hatclosed' || name === 'ride' || name === 'shaker';
      for (let bar = 0; bar < bars; bar++) {
        [...source[bar % source.length]].forEach((c, step) => {
          if (c === '.' || (c === 'g' && !hat && !rng.chance(0.3 + complexity * 0.7))) return;
          if (thin && hat && ((density < 0.3 && step % 2) || (density < 0.12 && step % 4))) return;
          put(bar, step, DRUM[name], c);
        });
      }
    }
  };
  addRows(rng.pick(style.grooves), true);
  for (const layer of style.layers) if (density + rng.range(-0.08, 0.08) >= layer.from) addRows(layer.rows, false);

  // Small surprises: extra kicks in the later bars and hat rolls.
  for (let bar = 0; bar < bars; bar++) {
    if (style.pushes.length && bar % 2 === 1 && rng.chance(complexity * 0.7)) put(bar, rng.pick(style.pushes), DRUM.kick, 'o', 1.2);
    for (let step = 0; step < 16; step += 2) {
      const key = bar + ':' + step + ':' + DRUM.hatclosed;
      if (hits.has(key) && rng.chance(style.rolls * complexity)) hits.set(key, drumHit(rng.chance(0.5) ? 'r' : 't', bar * TICKS_PER_BAR + step * S, DRUM.hatclosed));
    }
  }
  if (bars > 1 || complexity > 0.6) {
    const fill = rng.pick(style.fills), bar = bars - 1, from = Math.min(...Object.values(fill).map((r) => r.search(/[^.]/)));
    for (const [key] of hits) { const [b, step] = key.split(':').map(Number); if (b === bar && step >= from) hits.delete(key); }
    for (const [name, row] of Object.entries(fill)) [...row].forEach((c, step) => { if (step >= from) put(bar, step, DRUM[name], c); });
  }
  if (style.crash && bars >= 4) put(0, 0, DRUM.crash, 'x');
  return [...hits.values()].flat().map((e) => ({ ...e, v: Math.round(Math.min(1, Math.max(0.1, e.v + rng.range(-0.06, 0.06))) * 100) / 100 })).sort((a, b) => a.t - b.t || a.n - b.n);
}

/* ---------- harmony ---------- */

function chordPlan(o: GenOptions): Harmony[] {
  const style = STYLES[o.genre], bars = barCount(o), rng = makeRng(o.seed, 'harmony' + o.genre);
  const scale = parentScale(o.scale), minor = SCALES[scale].steps.includes(3), plan = rng.pick(minor ? style.minor : style.major);
  const size = style.chordSize === 'power' ? 3 : style.chordSize, out: Harmony[] = [];
  const add = (t: number, d: number, degree: number) => {
    const { root, tones } = degreeChord(o.key, scale, degree, size);
    // Chords on a diminished degree make weak power chords, so those keep only root and octave.
    out.push({ t, d, root, tones: style.chordSize === 'power' ? (pc(tones[2] - root) === 7 ? [root, tones[2]] : [root]) : tones });
  };
  const split = (bars === 1 && o.complexity > 0.4) || (bars === 2 && o.complexity > 0.6);
  for (let bar = 0; bar < bars; bar++) {
    const t = bar * TICKS_PER_BAR, half = TICKS_PER_BAR / 2;
    if (split) { add(t, half, plan[(bar * 2) % 4]); add(t + half, half, plan[(bar * 2 + 1) % 4]); }
    else if (bars === 8 && bar === 7 && o.complexity > 0.3 && plan[3] !== 4) { add(t, half, plan[3]); add(t + half, half, 4); }
    else add(t, TICKS_PER_BAR, plan[bar % 4]);
  }
  return out;
}

export function genChords(o: GenOptions): NoteEvent[] {
  const style = STYLES[o.genre], bars = barCount(o), rng = makeRng(o.seed, 'chords' + o.genre), plan = chordPlan(o), [lo, hi] = style.chordRange;
  if (style.arp) return arpeggio(plan, byDensity(style.arp, o.complexity, rng), o.density < 0.3 ? S * 2 : S, bars, { lo, hi: hi - 6, vel: 0.5 });
  const rhythm = byDensity(style.comps, o.density, rng);
  if (style.chordSize === 'power') {
    // Low root, fifth and octave, moving in parallel like a hand on the neck.
    const single = plan.map((h) => ({ ...h, tones: [h.root] }));
    return bassLine(single, rhythm.replace(/x/g, 'R'), bars, { lo, vel: 0.8 }).flatMap((e) => {
      const h = harmonyAt(plan, e.t);
      return [0, ...(h.tones.length > 1 ? [7] : []), 12].map((up) => note(e.t, e.d, e.n + up, e.v));
    });
  }
  return comp(plan, rhythm, bars, { lo, hi, vel: 0.68, strum: o.genre === 'bossa' || o.genre === 'lofi' ? 2 : 0 })
    .map((e) => ({ ...e, v: Math.round(clamp01(e.v + rng.range(-0.04, 0.04)) * 100) / 100 }));
}

export function genBass(o: GenOptions, chords?: NoteEvent[]): NoteEvent[] {
  const style = STYLES[o.genre], bars = barCount(o), rng = makeRng(o.seed, 'bass' + o.genre), scale = parentScale(o.scale);
  const plan = chords?.length ? readHarmony(chords, bars, o.key, o.scale) : chordPlan(o);
  const main = byDensity(style.basses, o.density, rng);
  // Every fourth bar may answer with a busier line.
  const answer = rng.chance(o.complexity) ? byDensity(style.basses, o.density + 0.35, rng) : main;
  const line = bassLine(plan, bars >= 4 ? [main, main, main, answer].join('|') : main, bars, { lo: 31 });
  // Passing notes stay in the scale; notes of the chord itself are always right.
  return line.map((e) => (harmonyAt(plan, e.t).tones.includes(pc(e.n)) ? e : { ...e, n: snapToScale(e.n, o.key, scale) }));
}

/* ---------- melody ---------- */

interface MotifNote { step: number; len: number; move: number }

function makeMotif(cells: string[], density: number, complexity: number, rng: Rng): MotifNote[] {
  const count = (c: string) => [...c].filter((x) => x === 'x').length;
  const text = Array.from({ length: 4 }, (_, beat) => {
    // A cell is likelier the closer its note count is to what density asks for.
    const want = 0.4 + density * 3, options = cells.map((c) => ({ c, w: 1 / (0.35 + Math.abs(count(c) - want)) }));
    let r = rng() * options.reduce((s, x) => s + x.w, 0);
    const cell = options.find((x) => (r -= x.w) <= 0)?.c ?? cells[0];
    return beat === 0 && !count(cell) ? 'x---' : cell;
  }).join('');
  const motif: MotifNote[] = [];
  [...text].forEach((c, step) => { if (c === 'x') motif.push({ step, len: 1, move: 0 }); else if (c === '-' && motif.length) motif[motif.length - 1].len = step - motif[motif.length - 1].step + 1; });
  if (motif.length < 2) motif.push({ step: 8, len: 4, move: 0 });
  // Mostly steps, now and then a leap that is then filled in the other way.
  let direction = rng.chance(0.5) ? 1 : -1, leapt = false;
  motif.forEach((m, i) => {
    if (!i) return;
    if (leapt) { m.move = -direction; leapt = false; direction = -direction; return; }
    if (rng.chance(0.15 + complexity * 0.2)) { m.move = direction * rng.int(2, 3); leapt = true; } else m.move = rng.chance(0.18) ? 0 : direction;
    if (rng.chance(0.3)) direction = -direction;
  });
  return motif;
}

export function genMelody(o: GenOptions, chords?: NoteEvent[]): NoteEvent[] {
  const style = STYLES[o.genre], bars = barCount(o), rng = makeRng(o.seed, 'melody' + o.genre);
  const plan = chords?.length ? readHarmony(chords, bars, o.key, o.scale) : chordPlan(o);
  const ladder = scaleNotes(o.key, o.scale === 'chromatic' ? 'majorPentatonic' : o.scale, 60, 40).filter((n) => n <= 84);
  const a = makeMotif(style.cells, clamp01(o.density), clamp01(o.complexity), rng), b = makeMotif(style.cells, clamp01(o.density + 0.1), clamp01(o.complexity), rng);
  const home = rng.int(Math.floor(ladder.length * 0.3), Math.floor(ladder.length * 0.55)), out: NoteEvent[] = [];
  const nearestChordTone = (index: number, t: number): number => {
    const { tones } = harmonyAt(plan, t);
    for (let d = 0; d < ladder.length; d++) for (const i of [index - d, index + d]) if (ladder[i] !== undefined && tones.includes(pc(ladder[i]))) return i;
    return index;
  };
  const form = bars === 1 ? 'A' : bars === 2 ? 'AC' : 'ABAC'.repeat(2);
  let index = home;
  for (let bar = 0; bar < bars; bar++) {
    const part = form[bar % form.length], last = bar === bars - 1, start = bar * TICKS_PER_BAR;
    // C is the opening idea answered by a long note, which gives the phrase its ending.
    const motif = part === 'B' ? b : part === 'C' ? [...a.filter((m) => m.step < 8), { step: 8, len: last && bars > 1 ? 6 : 8, move: rng.chance(0.5) ? -1 : 1 }] : a;
    index = home + (part === 'B' ? rng.pick([1, 2]) : 0);
    motif.forEach((m, i) => {
      const t = start + m.step * S;
      index += m.move;
      if (index < 0) index = -index;
      if (index >= ladder.length) index = 2 * (ladder.length - 1) - index;
      if (m.step % 8 === 0 || m.len >= 4) index = nearestChordTone(index, t);
      const room = (motif[i + 1]?.step ?? 16) - m.step, len = Math.min(m.len, room);
      out.push(note(t, len * S * (len === 1 ? 0.8 : 0.95), ladder[index], (m.step % 4 === 0 ? 0.82 : 0.68) + rng.range(-0.05, 0.05)));
    });
  }
  return out;
}

/* ---------- variation ---------- */

/** Drum parts live on 36..51 and strike several pieces at once, or use notes no scale would. */
function looksLikeDrums(notes: NoteEvent[], o: GenOptions): boolean {
  if (!notes.every((e) => e.n >= 36 && e.n <= 51)) return false;
  const starts = new Set<number>();
  return notes.some((e) => { const twice = starts.has(e.t); starts.add(e.t); return twice; }) || notes.some((e) => !inScale(e.n, o.key, parentScale(o.scale)));
}

/** Small musical variation that keeps the feel. kind may be given when the caller knows it. */
export function mutate(notes: NoteEvent[], amount: number, o: GenOptions, kind?: 'drum' | 'melodic'): NoteEvent[] {
  const rng = makeRng(o.seed, 'mutate'), k = clamp01(amount), end = barCount(o) * TICKS_PER_BAR;
  if (!notes.length || !k) return notes;
  const nudge = (e: NoteEvent): NoteEvent => ({ ...e, v: Math.round(Math.min(1, Math.max(0.15, e.v + rng.range(-0.15, 0.15) * k)) * 100) / 100 });
  const out: NoteEvent[] = [];
  if ((kind ?? (looksLikeDrums(notes, o) ? 'drum' : 'melodic')) === 'drum') {
    const taken = new Set(notes.map((e) => e.t + ':' + e.n));
    const free = (t: number, n: number) => t >= 0 && t < end && !taken.has(t + ':' + n);
    for (const e of notes) {
      const anchor = e.t % 96 === 0 && ([DRUM.kick, DRUM.snare, DRUM.snare2, DRUM.clap].includes(e.n));
      const r = rng();
      if (anchor || r > k * 0.6) { out.push(nudge(e)); continue; }
      if (r < k * 0.15) continue;
      const t = e.t + rng.pick([-S, S, S * 2]);
      if (r < k * 0.3 && free(t, e.n)) { taken.add(t + ':' + e.n); out.push({ ...nudge(e), t }); }
      else if (e.n === DRUM.hatclosed && e.t % 96 === 48) out.push({ ...nudge(e), n: DRUM.hatopen });
      else out.push(nudge(e));
    }
    const pool = [DRUM.snare, DRUM.hatclosed, DRUM.kick, DRUM.perc1];
    for (let i = 0; i < Math.round(k * 3 * barCount(o)); i++) {
      const t = rng.int(0, end / S - 1) * S, n = rng.pick(pool);
      if (t % 96 && free(t, n)) { taken.add(t + ':' + n); out.push(note(t, S, n, n === DRUM.snare ? 0.28 : 0.5)); }
    }
  } else {
    const groups = new Map<number, NoteEvent[]>(), scale = o.scale;
    for (const e of notes) groups.set(e.t, [...(groups.get(e.t) ?? []), e]);
    const ladder = scaleNotes(o.key, scale, 0, 128);
    for (const [t, group] of groups) {
      const r = rng(), strong = t % TICKS_PER_BAR === 0;
      if (group.length > 1) {
        // Chords keep their harmony: change the inversion or play them twice.
        const sorted = [...group].sort((x, y) => x.n - y.n), low = sorted[0], d = low.d;
        if (r < k * 0.35 && low.n + 12 <= 96 && !sorted.some((e) => e.n === low.n + 12)) out.push(...sorted.slice(1).map(nudge), { ...nudge(low), n: low.n + 12 });
        else if (r < k * 0.6 && d >= S * 4) for (const e of group) out.push({ ...nudge(e), d: d / 2 - 4 }, { ...nudge(e), id: uid('n'), t: t + d / 2, d: d / 2, v: e.v * 0.8 });
        else out.push(...group.map(nudge));
        continue;
      }
      const e = group[0];
      if (r < k * 0.12 && !strong && notes.length > 3) continue;
      if (r < k * 0.55 && !strong) {
        const at = ladder.findIndex((n) => n >= e.n), n = ladder[at + rng.pick([-1, 1])];
        out.push(n === undefined ? nudge(e) : { ...nudge(e), n });
      } else if (r < k * 0.75 && e.d >= S * 2) {
        const half = Math.floor(e.d / 2 / S) * S;
        out.push({ ...nudge(e), d: half - 2 }, { ...nudge(e), id: uid('n'), t: e.t + half, d: e.d - half, v: e.v * 0.8 });
      } else out.push(nudge(e));
    }
  }
  return out.sort((x, y) => x.t - y.t || x.n - y.n);
}

/** Spread hits as evenly as possible (Bjorklund), starting on a hit; rotate moves the pattern later by that many steps. */
export function euclid(hits: number, steps: number, rotate = 0): boolean[] {
  const n = Math.max(0, Math.round(steps)), k = Math.min(n, Math.max(0, Math.round(hits)));
  if (!k) return Array.from({ length: n }, () => false);
  let head = Array.from({ length: k }, () => [true]), tail = Array.from({ length: n - k }, () => [false]);
  while (tail.length > 1) {
    const pairs = Math.min(head.length, tail.length);
    const merged = head.slice(0, pairs).map((h, i) => [...h, ...tail[i]]);
    tail = head.length > pairs ? head.slice(pairs) : tail.slice(pairs);
    head = merged;
  }
  const flat = [...head, ...tail].flat();
  return flat.map((_, i) => flat[(((i - Math.round(rotate)) % n) + n) % n]);
}

/* ---------- surprise ---------- */

const pretty: Record<ScaleId, number> = { minor: 5, dorian: 3, major: 3, minorPentatonic: 3, majorPentatonic: 2, mixolydian: 2, harmonicMinor: 1, blues: 1, phrygian: 0, lydian: 1, hungarian: 0, hirajoshi: 0, chromatic: 0 };

/** Fill an entire project (tracks, sounds, patterns, arrangement) with a coherent jam. Mutates the draft; call inside store.edit. The pads keep their layout but follow the new kit and key. */
export function surpriseMe(draft: Project, seed: number, genre?: Genre): void {
  const rng = makeRng(seed, 'surprise'), info = genre ? GENRES.find((g) => g.id === genre) ?? GENRES[0] : rng.pick(GENRES), style = STYLES[info.id];
  const scales = (Object.keys(pretty) as ScaleId[]).flatMap((s) => Array<ScaleId>(pretty[s]).fill(s));
  const key = rng.int(0, 11), scale = rng.pick(scales);
  draft.bpm = Math.round(info.bpm * rng.range(0.96, 1.04));
  draft.swing = info.swing;
  draft.key = key;
  draft.scale = scale;
  draft.backing.id = null;

  const lead = rng.pick(style.sounds.lead), padsLane = draft.tracks.find((t) => t.kind === 'pads');
  const drums = makeTrack({ id: 'trk_drums', name: 'Drums', kind: 'drum', instrumentId: info.kitId, emoji: '🥁', color: '#ff4d6d', volume: 0.85, reverb: 0.05 });
  const bass = makeTrack({ id: 'trk_bass', name: 'Bass', kind: 'melodic', instrumentId: rng.pick(style.sounds.bass), emoji: '🎸', color: '#ff9f1c', reverb: 0 });
  const keys = makeTrack({ id: 'trk_keys', name: 'Chords', kind: 'melodic', instrumentId: rng.pick(style.sounds.keys), emoji: '🎹', color: '#3ddc97', volume: 0.65, reverb: 0.3 });
  const top = makeTrack({ id: 'trk_lead', name: 'Lead', kind: 'melodic', instrumentId: lead, emoji: '✨', color: '#4d8dff', volume: 0.7, reverb: 0.25, delay: 0.25, pan: 0.1 });
  const air = makeTrack({ id: 'trk_air', name: 'Atmosphere', kind: 'melodic', instrumentId: rng.pick(style.sounds.sparkle), emoji: '🌌', color: '#22d3ee', volume: 0.45, reverb: 0.5 });
  draft.tracks = [drums, bass, keys, top, air, ...(padsLane ? [{ ...padsLane, mute: false, solo: false }] : [makeTrack({ name: 'Pad Jam', kind: 'pads', instrumentId: info.kitId, emoji: '🎛️', color: '#9b5cff' })])];

  const base: GenOptions = { genre: info.id, bars: 4, key, scale, density: rng.range(0.4, 0.6), complexity: rng.range(0.35, 0.65), seed: rng.int(1, 1e9) };
  const at = (density: number, more: Partial<GenOptions> = {}): GenOptions => ({ ...base, density: clamp01(base.density + density), ...more });
  // One set of chords carries the whole piece; sections differ in energy and in who is playing.
  const chords = genChords(base), copy = (n: NoteEvent[]) => n.map((e) => ({ ...e, id: uid('n') }));
  const held = comp(readHarmony(chords, 4, key, scale), 'x---------------', 4, { lo: 60, hi: 82, vel: 0.5 });
  const melody = genMelody(at(0.05), chords), hookSeed = base.seed + 1;
  const section = (name: string, color: number, notes: Record<string, NoteEvent[]>): Pattern => ({ ...makePattern(name, 4, DEFAULT_PALETTE[color]), notes });
  const hats = (n: NoteEvent[]) => n.filter((e) => e.n !== DRUM.kick && e.n !== DRUM.snare && e.n !== DRUM.snare2 && e.n !== DRUM.crash);
  const intro = section('Intro', 4, { [drums.id]: hats(genBeat(at(-0.2))), [keys.id]: copy(chords), [air.id]: copy(held) });
  const groove = section('Groove', 0, { [drums.id]: genBeat(base), [bass.id]: genBass(base, chords), [keys.id]: copy(chords) });
  const verse = section('Verse', 1, { [drums.id]: genBeat(at(0.05)), [bass.id]: genBass(base, chords), [keys.id]: copy(chords), [top.id]: melody });
  const hook = section('Hook', 6, { [drums.id]: genBeat(at(0.3)), [bass.id]: genBass(at(0.25), chords), [keys.id]: genChords(at(0.25)), [top.id]: genMelody(at(0.2, { seed: hookSeed }), chords), [air.id]: copy(held) });
  const rest = section('Break', 5, { [keys.id]: copy(chords), [air.id]: copy(held), [top.id]: copy(melody).filter((e) => e.t % TICKS_PER_BAR < TICKS_PER_BAR / 2) });
  const outro = section('Outro', 3, { [drums.id]: genBeat(at(-0.2)), [bass.id]: genBass(at(-0.3), chords), [keys.id]: copy(chords) });
  draft.patterns = [groove, verse, hook, rest, intro, outro];
  draft.song = [[intro, 1], [groove, 1], [verse, 2], [hook, 2], [rest, 1], [verse, 1], [hook, 2], [outro, 1]].map(([p, repeats]) => ({ id: uid('slot'), patternId: (p as Pattern).id, repeats: repeats as number }));
  retunePads(draft, info.kitId, lead);
}
