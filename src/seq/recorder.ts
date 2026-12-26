/** Writes performed notes into the project, and remembers the last minute of playing for "Catch that!". */
import { DEFAULT_PALETTE, makePattern, makeTrack, uid } from '../defaults';
import { getState } from '../store';
import { TICKS_PER_BAR, TICKS_PER_STEP, type NoteEvent, type Project, type RepeatRate, type TriggerOptions } from '../types';
import { secondsPerTick } from './flatten';

export const RATE_TICKS: Record<RepeatRate, number> = { '1/4': 96, '1/8': 48, '1/8T': 32, '1/16': 24, '1/16T': 16, '1/32': 12 };

const MIN_TICKS = 6;
const BUFFER_SECONDS = 90;
const BUFFER_NOTES = 1500;
/** A pause this long (in bars) separates "what I just played" from earlier noodling. */
const PHRASE_GAP_BARS = 2;

interface Timing {
  isRunning(): boolean;
  now(): number;
  /** The moment the player is hearing right now. */
  heardNow(): number;
  tickAt(time: number): number;
  locate(tick: number): { patternId: string; tick: number; length: number } | null;
}
interface Performed { options: TriggerOptions; time: number; end: number | null; tick: number | null; endTick: number | null; run: number }
interface OpenNote { id: string; patternId: string; trackId: string; startTick: number; length: number }

const gridTicks = () => { const q = getState().settings.quantize; return q === 'off' ? 0 : RATE_TICKS[q]; };
const quantise = (tick: number, grid: number) => (grid ? Math.round(tick / grid) * grid : Math.round(tick));

/** The selected track when it plays this very instrument, otherwise the catch-all pads lane. */
function targetTrack(p: Project, o: TriggerOptions): string | null {
  const armed = p.tracks.find((t) => t.id === getState().trackId);
  if (armed && armed.kind !== 'pads' && armed.instrumentId === o.instrumentId) return armed.id;
  return p.tracks.find((t) => t.kind === 'pads')?.id ?? null;
}
function ensurePadsTrack(draft: Project, instrumentId: string): string {
  const track = makeTrack({ name: 'Pad Jam', kind: 'pads', instrumentId, emoji: '🎛️', color: '#9b5cff' });
  draft.tracks.push(track);
  return track.id;
}

function toNote(o: TriggerOptions, t: number, d: number, inPadsLane: boolean): NoteEvent {
  const x: NonNullable<NoteEvent['x']> = {};
  if (o.pitch) x.pitch = o.pitch;
  if (o.reverse) x.reverse = true;
  if (o.gain !== undefined && o.gain !== 1) x.gain = o.gain;
  if (o.pan) x.pan = o.pan;
  if (o.reverb) x.reverb = o.reverb;
  if (o.delay) x.delay = o.delay;
  if (o.choke) x.choke = o.choke;
  return {
    id: uid('n'), t, d, n: o.note, v: Math.min(1, Math.max(0.01, o.velocity)),
    ...(inPadsLane ? { i: o.instrumentId } : {}), ...(Object.keys(x).length ? { x } : {}),
  };
}
const sameHit = (a: NoteEvent, b: NoteEvent) => a.t === b.t && a.n === b.n && a.i === b.i;

export function createRecorder(timing: Timing) {
  let played: Performed[] = [];
  let open: OpenNote[] = [];
  let run = 0;
  /** Notes the player has just made by hand, and the tick up to which the scheduler must not repeat them. */
  const heard = new Map<string, number>();
  /** The history entry this take undoes to; later notes of the take add no further steps. */
  let undoPoint: Project | null = null;
  let replaced = new Set<string>();

  function edit(recipe: (p: Project) => void) {
    const s = getState(), continuing = undoPoint !== null && s.past.includes(undoPoint);
    s.edit(recipe, continuing ? { undo: false } : {});
    if (!continuing) undoPoint = getState().past.at(-1) ?? null;
  }

  function write(o: TriggerOptions, tick: number, ticks: number | null): OpenNote | null {
    const grid = gridTicks();
    let at = quantise(tick, grid);
    // Eager first notes at the end of the count-in belong on the downbeat; earlier ones are just warming up.
    if (at < 0) { if (tick < -TICKS_PER_STEP * 2) return null; at = 0; }
    const spot = timing.locate(at);
    if (!spot) return null;
    const length = Math.min(spot.length, Math.max(MIN_TICKS, Math.round(ticks ?? TICKS_PER_STEP)));
    const known = targetTrack(getState().project, o);
    const inPadsLane = !known || getState().project.tracks.some((t) => t.id === known && t.kind === 'pads');
    const note = toNote(o, spot.tick, length, inPadsLane);
    let trackId = known ?? '';
    heard.set(note.id, at);
    edit((p) => {
      trackId = known ?? ensurePadsTrack(p, o.instrumentId);
      const pattern = p.patterns.find((x) => x.id === spot.patternId);
      if (!pattern) return;
      const lane = spot.patternId + '/' + trackId, fresh = !getState().settings.overdub && !replaced.has(lane);
      replaced.add(lane);
      pattern.notes[trackId] = [...(fresh ? [] : (pattern.notes[trackId] ?? []).filter((e) => !sameHit(e, note))), note].sort((a, b) => a.t - b.t);
    });
    return { id: note.id, patternId: spot.patternId, trackId, startTick: tick, length: spot.length };
  }

  function close(n: OpenNote, endTick: number) {
    open = open.filter((x) => x !== n);
    const d = Math.min(n.length, Math.max(MIN_TICKS, Math.round(endTick - n.startTick)));
    edit((p) => {
      const e = p.patterns.find((x) => x.id === n.patternId)?.notes[n.trackId]?.find((x) => x.id === n.id);
      if (e) e.d = d;
    });
  }

  return {
    /** A new take: its notes undo together. */
    begin() { undoPoint = null; replaced = new Set(); },
    /** Playback is stopping: give held notes their final length. */
    finish() {
      const end = timing.tickAt(timing.now());
      for (const n of [...open]) close(n, end);
      for (const e of played) if (e.tick !== null && e.end === null) { e.end = timing.now(); e.endTick = end; }
      heard.clear();
      run++;
    },
    clear() { played = []; open = []; heard.clear(); undoPoint = null; },
    alreadyHeard: (id: string, tick: number) => tick <= (heard.get(id) ?? -Infinity),
    /** Guards well behind the scheduler have done their job. */
    forget(tick: number) { for (const [id, at] of heard) if (at < tick - TICKS_PER_BAR) heard.delete(id); },

    noteOn(o: TriggerOptions): () => void {
      if (o.trackId === 'preview') return () => {};
      const now = timing.now();
      // Players follow what they hear, which is a little behind the audio clock. Notes placed in time (note repeat, strums) are exact.
      const time = o.time === undefined || o.time === now ? timing.heardNow() : o.time;
      const live = timing.isRunning(), tick = live ? timing.tickAt(time) : null;
      const fixedEnd = o.duration !== undefined ? time + o.duration : null;
      const entry: Performed = { options: o, time, end: fixedEnd, tick, endTick: live && fixedEnd !== null ? timing.tickAt(fixedEnd) : null, run };
      played = [...played.filter((e) => e.time > time - BUFFER_SECONDS).slice(-BUFFER_NOTES + 1), entry];

      let note: OpenNote | null = null;
      if (tick !== null && getState().recording) {
        note = write(o, tick, entry.endTick === null ? null : entry.endTick - tick);
        if (note && fixedEnd === null) open.push(note);
      }
      return () => {
        if (entry.end !== null) return;
        entry.end = Math.max(time + 0.02, timing.heardNow());
        if (tick === null || !timing.isRunning() || entry.run !== run) return;
        entry.endTick = timing.tickAt(entry.end);
        if (note && open.includes(note)) close(note, entry.endTick);
      };
    },

    catchThat(): string | null {
      const last = played.at(-1);
      if (!last) return null;
      const { bpm } = getState().project, spt = secondsPerTick(bpm), grid = gridTicks();
      // Against a running beat the bar lines are known. Otherwise the first note is taken as the downbeat.
      const same = played.filter((e) => e.run === last.run && (e.tick === null) === (last.tick === null));
      const start = (e: Performed) => e.tick ?? e.time / spt;
      const end = (e: Performed) => e.endTick ?? (e.tick === null && e.end !== null ? e.end / spt : start(e) + TICKS_PER_STEP);
      const inOrder = [...same].sort((a, b) => start(a) - start(b));
      let first = inOrder.length - 1;
      while (first > 0 && start(inOrder[first]) - start(inOrder[first - 1]) < PHRASE_GAP_BARS * TICKS_PER_BAR) first--;
      const phrase = inOrder.slice(first);
      const origin = last.tick === null ? start(phrase[0]) : Math.floor((quantise(start(phrase[0]), grid)) / TICKS_PER_BAR) * TICKS_PER_BAR;
      let events = phrase.map((e) => ({ e, t: Math.max(0, quantise(start(e) - origin, grid)), d: Math.max(MIN_TICKS, Math.round(end(e) - start(e))) }));

      // Landing on the next downbeat is how people end a loop: that hit is the first beat again, not another bar.
      const final = events[events.length - 1].t;
      const closing = final > 0 && final % TICKS_PER_BAR === 0 && events.filter((x) => x.t === final).every((x) => events.some((y) => y.t % TICKS_PER_BAR === 0 && y.t < final && y.e.options.note === x.e.options.note && y.e.options.instrumentId === x.e.options.instrumentId));
      if (closing) events = events.filter((x) => x.t < final);
      const span = Math.floor(events[events.length - 1].t / TICKS_PER_BAR) + 1;
      const bars = [1, 2, 4, 8].find((n) => n >= span) ?? 8;
      const skip = Math.max(0, span - 8) * TICKS_PER_BAR, length = bars * TICKS_PER_BAR;

      const s = getState(), pattern = makePattern('', bars, DEFAULT_PALETTE[s.project.patterns.length % DEFAULT_PALETTE.length]);
      const names = new Set(s.project.patterns.map((p) => p.name));
      let number = 1;
      while (names.has('Caught ' + number)) number++;
      pattern.name = 'Caught ' + number;
      s.edit((p) => {
        for (const { e, t, d } of events) {
          if (t < skip) continue;
          const trackId = targetTrack(p, e.options) ?? ensurePadsTrack(p, e.options.instrumentId);
          const note = toNote(e.options, t - skip, Math.min(length, d), p.tracks.some((x) => x.id === trackId && x.kind === 'pads'));
          const lane = (pattern.notes[trackId] ??= []);
          if (!lane.some((x) => sameHit(x, note))) lane.push(note);
        }
        p.patterns.push(pattern);
      });
      played = [];
      return pattern.id;
    },
  };
}
