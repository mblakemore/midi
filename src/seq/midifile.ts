/** Standard MIDI File, type 1. Drums on channel 10, with pieces moved to their General MIDI notes. Swing is written into the timing. */
import { describeInstrument } from '../instruments';
import { getBacking } from '../music/backing';
import { SCALES } from '../music/theory';
import { DRUM_PIECES } from '../sounds/catalog';
import { PPQ, type Project } from '../types';
import { flattenTicks, warpTick, type FlattenOptions, type TickNote } from './flatten';

const DRUM_CHANNEL = 9;
/** Our kit order puts toms and percussion where the pads are; other software expects these notes. */
const GM_DRUM: Record<string, number> = { tomlow: 45, tommid: 47, shaker: 82, tomhigh: 50, perc1: 75, perc2: 76, cowbell: 56 };
const drumNote = new Map(DRUM_PIECES.map((p) => [p.note, GM_DRUM[p.key] ?? p.note]));

/** Closest General MIDI program, 0-based. */
const PROGRAMS: Record<string, number> = {
  'grand-piano': 0, 'electric-piano': 4, organ: 18, harpsichord: 6, clavinet: 7, accordion: 21, 'music-box': 10, glockenspiel: 9, 'tubular-bells': 14, marimba: 12,
  vibraphone: 11, 'steel-drum': 114, kalimba: 108, 'sub-bass': 38, 'acid-bass': 87, 'finger-bass': 33, 'wobble-bass': 39, 'reese-bass': 39, 'super-saw': 81, 'square-lead': 80,
  whistle: 78, theremin: 82, talkbox: 85, strings: 48, pizzicato: 45, choir: 91, 'warm-pad': 89, 'glass-pad': 92, 'nylon-guitar': 24, 'power-guitar': 30, banjo: 105, sitar: 104,
  koto: 107, brass: 61, flute: 73, sax: 65, kazoo: 111, 'cat-piano': 54,
};
const SOUND_EFFECT = 121;

const varint = (n: number): number[] => {
  const out = [n & 0x7f];
  for (let v = n >>> 7; v > 0; v >>>= 7) out.unshift((v & 0x7f) | 0x80);
  return out;
};
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const text = (type: number, s: string) => { const bytes = [...new TextEncoder().encode(s)]; return [0xff, type, ...varint(bytes.length), ...bytes]; };

interface Message { tick: number; order: number; bytes: number[] }
function chunk(messages: Message[], end: number): number[] {
  const body: number[] = [];
  let at = 0;
  for (const m of [...messages].sort((a, b) => a.tick - b.tick || a.order - b.order)) { body.push(...varint(m.tick - at), ...m.bytes); at = m.tick; }
  body.push(...varint(Math.max(0, end - at)), 0xff, 0x2f, 0);
  return [...[...'MTrk'].map((c) => c.charCodeAt(0)), ...u32(body.length), ...body];
}

const byte = (n: number) => Math.min(127, Math.max(0, Math.round(n)));

export function projectToMidi(p: Project, o: FlattenOptions): Uint8Array {
  const { notes, length } = flattenTicks(p, o), time = (tick: number) => Math.round(warpTick(tick, p.swing));

  // One MIDI track per mixer track and sound; backing notes are grouped by part sound.
  const lanes = new Map<string, { name: string; instrumentId: string; drum: boolean; notes: TickNote[] }>();
  for (const n of notes) {
    const key = n.trackId + '/' + n.instrumentId;
    let lane = lanes.get(key);
    if (!lane) {
      const track = p.tracks.find((t) => t.id === n.trackId), meta = describeInstrument(n.instrumentId, p);
      const part = track ? undefined : getBacking(p.backing.id)?.parts.find((x) => x.instrumentId === n.instrumentId);
      const name = !track ? 'Backing: ' + (part?.name ?? meta.name) : track.kind === 'pads' ? track.name + ': ' + meta.name : track.name;
      lanes.set(key, (lane = { name, instrumentId: n.instrumentId, drum: meta.kind === 'drumkit', notes: [] }));
    }
    lane.notes.push(n);
  }

  const major = SCALES[p.scale].steps.includes(4);
  // Sharps (positive) or flats (negative) of the key signature.
  const fifths = (((p.key + (major ? 0 : 3)) * 7 + 5) % 12) - 5;
  const tempo = Math.round(60_000_000 / p.bpm);
  const chunks = [chunk([
    { tick: 0, order: 0, bytes: text(3, p.name) },
    { tick: 0, order: 1, bytes: [0xff, 0x51, 3, (tempo >>> 16) & 255, (tempo >>> 8) & 255, tempo & 255] },
    { tick: 0, order: 2, bytes: [0xff, 0x58, 4, 4, 2, 24, 8] },
    { tick: 0, order: 3, bytes: [0xff, 0x59, 2, fifths & 255, major ? 0 : 1] },
  ], time(length))];

  let melodic = 0;
  for (const lane of lanes.values()) {
    let channel = DRUM_CHANNEL;
    if (!lane.drum) { channel = melodic % 15; if (channel >= DRUM_CHANNEL) channel++; melodic++; }
    const messages: Message[] = [{ tick: 0, order: 0, bytes: text(3, lane.name) }];
    if (!lane.drum) messages.push({ tick: 0, order: 1, bytes: [0xc0 | channel, PROGRAMS[lane.instrumentId.replace('synth:', '')] ?? SOUND_EFFECT] });
    const byPitch = new Map<number, { on: number; off: number; v: number }[]>();
    for (const n of lane.notes) {
      const pitch = byte(lane.drum ? drumNote.get(n.note) ?? n.note : n.note + (n.pitch ?? 0)), on = time(n.tick), off = Math.max(on + 1, time(n.tick + n.ticks));
      const line = byPitch.get(pitch) ?? [], prev = line[line.length - 1];
      byPitch.set(pitch, line);
      const v = Math.max(1, byte(n.velocity * 127 * Math.min(1, n.gain ?? 1)));
      // A key cannot be pressed twice at once: a repeat ends the earlier note.
      if (prev && prev.on === on) { prev.off = Math.max(prev.off, off); prev.v = Math.max(prev.v, v); continue; }
      if (prev && prev.off > on) prev.off = on;
      line.push({ on, off, v });
    }
    for (const [pitch, line] of byPitch) for (const n of line) {
      messages.push({ tick: n.off, order: 2, bytes: [0x80 | channel, pitch, 0] }, { tick: n.on, order: 3, bytes: [0x90 | channel, pitch, n.v] });
    }
    chunks.push(chunk(messages, time(length)));
  }
  const header = [...[...'MThd'].map((c) => c.charCodeAt(0)), 0, 0, 0, 6, 0, 1, 0, chunks.length, (PPQ >> 8) & 255, PPQ & 255];
  return new Uint8Array(header.concat(...chunks));
}
