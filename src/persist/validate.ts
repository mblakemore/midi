/** Turns untrusted data (files, links, old saves) into a Project. Builds new objects field by field, so unknown keys never get through. */
import { createProject, defaultControls, makePad, makePattern, makeTrack, uid } from '../defaults';
import { CHORDS, SCALES } from '../music/theory';
import {
  PAD_COUNT, SCHEMA_VERSION, TICKS_PER_BAR, type CommandId, type ControlId, type ControlTarget, type FxId, type MasterSettings, type NoteEvent,
  type PadAction, type PadConfig, type PadMode, type ParamId, type Pattern, type Project, type RepeatRate, type SampleMeta, type SongSlot, type Track,
} from '../types';

export const LIMITS = { tracks: 64, patterns: 256, slots: 512, notesPerProject: 100_000, samples: 128, bars: 8, repeats: 99 } as const;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const obj = (v: unknown): Obj => (isObj(v) ? v : {});
/** Own properties only, so a key such as "constructor" can never resolve to something inherited. */
const own = (o: Obj, k: string): unknown => (Object.hasOwn(o, k) ? o[k] : undefined);

const num = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const int = (v: unknown, min: number, max: number, fallback: number): number => Math.round(num(v, min, max, fallback));
const bool = (v: unknown): boolean => v === true;
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);

/** Plain single-line text without control or direction-override characters. */
export const cleanText = (v: unknown, max: number, fallback: string): string => {
  if (typeof v !== 'string') return fallback;
  const s = [...v.slice(0, max * 4).replace(/[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/gu, ' ').trim()].slice(0, max).join('');
  return s || fallback;
};
export const cleanEmoji = (v: unknown, fallback: string): string => cleanText(v, 12, fallback);
/** Hex only: colours end up in style attributes. */
export const cleanColor = (v: unknown, fallback: string): string => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback);

const RESERVED = new Set(['__proto__', 'prototype', 'constructor']);
const isId = (v: unknown): v is string => typeof v === 'string' && /^[\w.:-]{1,64}$/.test(v) && !RESERVED.has(v);
export const isInstrumentId = (v: unknown): v is string => typeof v === 'string' && /^(synth|kit|fx|sample):[\w-]{1,64}$/.test(v);
const instrument = (v: unknown, fallback: string): string => (isInstrumentId(v) ? v : fallback);

const RATES: readonly RepeatRate[] = ['1/4', '1/8', '1/8T', '1/16', '1/16T', '1/32'];
const MODES: readonly PadMode[] = ['oneshot', 'gate', 'toggle', 'repeat'];
// Records rather than arrays, so the compiler reports any id added to types.ts but missing here.
const keys = <T extends string>(r: Record<T, 1>): readonly T[] => Object.keys(r) as T[];
const FX = keys<FxId>({ stutter: 1, tapestop: 1, filterdown: 1, filterup: 1, echoout: 1, reverbwash: 1, crush: 1, gate: 1, wobble: 1 });
const PARAMS = keys<ParamId>({
  'master.volume': 1, 'master.filter': 1, 'master.reverb': 1, 'master.delay': 1, 'master.drive': 1, 'master.crush': 1,
  'track.volume': 1, 'track.pan': 1, 'track.reverb': 1, 'track.delay': 1, 'pads.volume': 1, 'backing.volume': 1, 'metronome.volume': 1,
  'synth.cutoff': 1, 'synth.resonance': 1, bpm: 1, swing: 1,
});
const COMMANDS = keys<CommandId>({
  play: 1, stop: 1, record: 1, tap: 1, metronome: 1, undo: 1, redo: 1, panic: 1, catch: 1, nextPattern: 1, prevPattern: 1, nextTrack: 1, prevTrack: 1,
  muteTrack: 1, soloTrack: 1, bankA: 1, bankB: 1, bankC: 1, nextBank: 1, octaveUp: 1, octaveDown: 1, fullLevel: 1, noteRepeat: 1, surprise: 1,
  nextTheme: 1, nextVisual: 1, cheatSheet: 1, captureStart: 1, restartLesson: 1,
});
const QUALITIES = Object.keys(CHORDS) as (keyof typeof CHORDS)[];
const SCALE_IDS = Object.keys(SCALES) as (keyof typeof SCALES)[];

/** One entry per old schema version: takes data at that version and returns it at the next. Version 1 is the first release. */
const MIGRATIONS: Record<number, (raw: Obj) => Obj> = {};

const list = (v: unknown, what: string, max: number): unknown[] => {
  if (!Array.isArray(v)) throw new Error('This project is damaged: its ' + what + ' are missing.');
  if (v.length > max) throw new Error('This project has too many ' + what + ' to open (limit ' + max + ').');
  return v;
};

/** Hands out safe, unique ids and remembers what each original became. */
class Ids {
  private map = new Map<unknown, string>();
  private used = new Set<string>();
  constructor(private prefix: string) {}
  take(raw: unknown): string {
    const id = isId(raw) && !this.used.has(raw) ? raw : uid(this.prefix);
    this.used.add(id);
    if (typeof raw === 'string' && !this.map.has(raw)) this.map.set(raw, id);
    return id;
  }
  find(raw: unknown): string | undefined { return this.map.get(raw); }
}

function action(raw: unknown, patterns: Ids): PadAction {
  const a = obj(raw);
  const none: PadAction = { type: 'none' };
  switch (a.type) {
    case 'sound': return isInstrumentId(a.instrumentId) ? { type: 'sound', instrumentId: a.instrumentId, note: int(a.note, 0, 127, a.instrumentId.startsWith('kit:') ? 36 : 60) } : none;
    case 'note': return isInstrumentId(a.instrumentId) ? { type: 'note', instrumentId: a.instrumentId, note: int(a.note, 0, 127, 60) } : none;
    case 'chord': return isInstrumentId(a.instrumentId) ? {
      type: 'chord', instrumentId: a.instrumentId, root: int(a.root, 0, 127, 60), quality: oneOf(a.quality, QUALITIES, 'maj'),
      ...(a.inversion !== undefined && { inversion: int(a.inversion, 0, 4, 0) }), ...(a.strumMs !== undefined && { strumMs: num(a.strumMs, 0, 500, 0) }),
    } : none;
    case 'pattern': { const id = patterns.find(a.patternId); return id ? { type: 'pattern', patternId: id } : none; }
    case 'fx': return FX.includes(a.fx as FxId) ? { type: 'fx', fx: a.fx as FxId } : none;
    case 'command': return COMMANDS.includes(a.command as CommandId) ? { type: 'command', command: a.command as CommandId } : none;
    default: return none;
  }
}

function pad(raw: unknown, patterns: Ids): PadConfig {
  const p = obj(raw), base = makePad();
  const label = cleanText(p.label, 24, ''), emoji = cleanEmoji(p.emoji, '');
  return {
    action: action(p.action, patterns), color: cleanColor(p.color, base.color), ...(label && { label }), ...(emoji && { emoji }),
    mode: oneOf(p.mode, MODES, 'oneshot'), repeatRate: oneOf(p.repeatRate, RATES, '1/16'), volume: num(p.volume, 0, 1.5, 1), pan: num(p.pan, -1, 1, 0),
    pitch: num(p.pitch, -48, 48, 0), reverse: bool(p.reverse), chokeGroup: int(p.chokeGroup, 0, 16, 0), fixedVelocity: bool(p.fixedVelocity),
    reverb: num(p.reverb, 0, 1, 0), delay: num(p.delay, 0, 1, 0),
  };
}

function note(raw: unknown): NoteEvent | null {
  const n = obj(raw), end = LIMITS.bars * TICKS_PER_BAR;
  if (![n.t, n.d, n.n].every((v) => typeof v === 'number' && Number.isFinite(v)) || (n.t as number) < 0 || (n.t as number) >= end) return null;
  const out: NoteEvent = { id: isId(n.id) ? n.id : uid('n'), t: n.t as number, d: num(n.d, 1, end, 24), n: int(n.n, 0, 127, 60), v: num(n.v, 0, 1, 0.8) };
  if (n.p !== undefined) out.p = num(n.p, 0, 1, 1);
  if (isInstrumentId(n.i)) out.i = n.i;
  if (isObj(n.x)) {
    const x = n.x, o: NonNullable<NoteEvent['x']> = {};
    if (x.pitch !== undefined) o.pitch = num(x.pitch, -48, 48, 0);
    if (x.reverse !== undefined) o.reverse = bool(x.reverse);
    if (x.gain !== undefined) o.gain = num(x.gain, 0, 2, 1);
    if (x.pan !== undefined) o.pan = num(x.pan, -1, 1, 0);
    if (x.reverb !== undefined) o.reverb = num(x.reverb, 0, 1, 0);
    if (x.delay !== undefined) o.delay = num(x.delay, 0, 1, 0);
    if (x.choke !== undefined) o.choke = int(x.choke, 0, 16, 0);
    out.x = o;
  }
  return out;
}

const TRACK_FALLBACK = { drum: 'kit:808', melodic: 'synth:grand-piano', pads: 'kit:808' } as const;
function track(raw: unknown, ids: Ids): Track {
  const t = obj(raw), kind = oneOf(t.kind, ['drum', 'melodic', 'pads'] as const, 'melodic');
  return makeTrack({
    id: ids.take(t.id), name: cleanText(t.name, 32, 'Track'), kind, instrumentId: instrument(t.instrumentId, TRACK_FALLBACK[kind]),
    color: cleanColor(t.color, '#9b5cff'), emoji: cleanEmoji(t.emoji, '🎵'), volume: num(t.volume, 0, 1.25, 0.8), pan: num(t.pan, -1, 1, 0),
    mute: bool(t.mute), solo: bool(t.solo), reverb: num(t.reverb, 0, 1, 0), delay: num(t.delay, 0, 1, 0),
  });
}

function control(raw: unknown, fallback: ControlTarget, tracks: Ids): ControlTarget {
  const c = obj(raw);
  if (c.type === 'none') return { type: 'none' };
  if (c.type === 'param' && PARAMS.includes(c.param as ParamId)) {
    const trackId = tracks.find(c.trackId);
    return { type: 'param', param: c.param as ParamId, ...(trackId && { trackId }) };
  }
  if (c.type === 'command' && COMMANDS.includes(c.command as CommandId)) return { type: 'command', command: c.command as CommandId };
  return fallback;
}

/** Validate untrusted data and upgrade old schemas. Throws with a readable message. */
export function migrate(raw: unknown): Project {
  if (!isObj(raw)) throw new Error('This is not a StarJam project.');
  let r = raw;
  let version = r.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) throw new Error('This is not a StarJam project.');
  if (version > SCHEMA_VERSION) throw new Error('This project was made with a newer StarJam. Reload the page to update, then try again.');
  for (; version < SCHEMA_VERSION; version++) {
    const step = MIGRATIONS[version];
    if (!step) throw new Error('This project is too old to open.');
    r = step(r);
  }

  const base = createProject(), now = Date.now();
  const trackIds = new Ids('trk'), patternIds = new Ids('pat'), slotIds = new Ids('slot');
  const tracks = list(r.tracks, 'tracks', LIMITS.tracks).map((t) => track(t, trackIds));
  if (!tracks.length) tracks.push(...base.tracks);

  let total = 0;
  const patterns: Pattern[] = list(r.patterns, 'patterns', LIMITS.patterns).map(obj).map((p, i) => {
    const notes: Pattern['notes'] = {};
    for (const [key, lane] of Object.entries(obj(p.notes))) {
      const id = trackIds.find(key);
      if (!id || !Array.isArray(lane)) continue;
      total += lane.length;
      if (total > LIMITS.notesPerProject) throw new Error('This project has too many notes to open.');
      const seen = new Set<string>();
      notes[id] = lane.map(note).filter((n): n is NoteEvent => n !== null).map((n) => {
        const u = seen.has(n.id) ? { ...n, id: uid('n') } : n;
        seen.add(u.id);
        return u;
      });
    }
    return { id: patternIds.take(p.id), name: cleanText(p.name, 32, 'Pattern ' + (i + 1)), color: cleanColor(p.color, '#9b5cff'), bars: int(p.bars, 1, LIMITS.bars, 1), notes };
  });
  if (!patterns.length) patterns.push(makePattern());

  const song = list(r.song ?? [], 'song sections', LIMITS.slots).map(obj).flatMap((s): SongSlot[] => {
    const patternId = patternIds.find(s.patternId);
    return patternId ? [{ id: slotIds.take(s.id), patternId, repeats: int(s.repeats, 1, LIMITS.repeats, 1) }] : [];
  });

  const rawPads = Array.isArray(r.pads) ? r.pads : [];
  const defaults = defaultControls(), rawControls = obj(r.controls);
  const controls = Object.fromEntries((Object.keys(defaults) as ControlId[]).map((id) => [id, control(own(rawControls, id), defaults[id], trackIds)])) as Project['controls'];

  const m = obj(r.master), dm = base.master;
  const master: MasterSettings = {
    volume: num(m.volume, 0, 1.25, dm.volume), filter: num(m.filter, 0, 1, dm.filter), reverb: num(m.reverb, 0, 1, dm.reverb), delay: num(m.delay, 0, 1, dm.delay),
    drive: num(m.drive, 0, 1, dm.drive), crush: num(m.crush, 0, 1, dm.crush), reverbSize: num(m.reverbSize, 0, 1, dm.reverbSize),
    delayTime: oneOf(m.delayTime, RATES, dm.delayTime), delayFeedback: num(m.delayFeedback, 0, 0.95, dm.delayFeedback),
  };

  const seenSamples = new Set<string>();
  const samples = list(r.samples ?? [], 'recordings', LIMITS.samples).map(obj).flatMap((s): SampleMeta[] => {
    if (!isInstrumentId(s.id) || !s.id.startsWith('sample:') || seenSamples.has(s.id)) return [];
    seenSamples.add(s.id);
    return [{ id: s.id, name: cleanText(s.name, 40, 'My sound'), emoji: cleanEmoji(s.emoji, '🎤'), color: cleanColor(s.color, '#ff5cc8'), duration: num(s.duration, 0, 60, 0), createdAt: num(s.createdAt, 0, now, now) }];
  });

  const b = obj(r.backing);
  return {
    schemaVersion: SCHEMA_VERSION, id: isId(r.id) ? r.id : uid('prj'), name: cleanText(r.name, 60, 'Untitled jam'), emoji: cleanEmoji(r.emoji, '🌟'),
    createdAt: num(r.createdAt, 0, now, now), updatedAt: num(r.updatedAt, 0, now, now),
    bpm: num(r.bpm, 20, 300, 110), swing: num(r.swing, 0, 1, 0), key: int(r.key, 0, 11, 0), scale: oneOf(r.scale, SCALE_IDS, 'minorPentatonic'),
    tracks, patterns, song, pads: Array.from({ length: PAD_COUNT }, (_, i) => pad(rawPads[i], patternIds)), controls, master,
    padsVolume: num(r.padsVolume, 0, 1.25, base.padsVolume),
    backing: { id: isId(b.id) ? b.id : null, volume: num(b.volume, 0, 1.25, 0.7), mutedParts: (Array.isArray(b.mutedParts) ? b.mutedParts : []).filter(isId).slice(0, 32) },
    samples,
    ...(typeof r.notesText === 'string' && r.notesText && { notesText: r.notesText.slice(0, 10_000) }),
  };
}
