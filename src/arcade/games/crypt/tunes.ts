/**
 * The spells: openings of real melodies, all traditional or long in the public domain. Written in A minor or C major and moved to the key of the floor.
 * One token is note:beats, r is a rest. 6/8 and 3/8 tunes are spread so that their eighth (or sixteenth) lasts half a beat: every note stays on the grid of the drums.
 */
import { parseNote } from '../../../music/notation';

export type SpellId = 'light' | 'heal' | 'troll' | 'frost' | 'ward' | 'storm';
export interface TuneNote { at: number; d: number; n: number; /** 0..7, place in the row of eight pads. */ deg: number }
export interface Spell {
  id: SpellId; name: string; tune: string; by: string; does: string; emoji: string; color: string; instrument: string;
  notes: TuneNote[];
  /** The eight notes on the pads, low to high. */
  scale: number[];
  /** Accompaniment: start beat, length, bass note, chord. */
  chords: { at: number; d: number; bass: number; notes: number[] }[];
  beats: number;
}
const parse = (text: string, scale: number[]): TuneNote[] => {
  const out: TuneNote[] = [];
  let at = 0;
  for (const token of text.split('|').join(' ').trim().split(/\s+/)) {
    const [name, len] = token.split(':'), d = Number(len);
    if (name !== 'r') { const n = parseNote(name), deg = scale.indexOf(n); if (deg < 0) throw new Error(name + ' is not on the pads'); out.push({ at, d, n, deg }); }
    at += d;
  }
  if (at !== 8) throw new Error('A spell lasts 8 beats, not ' + at + ': ' + text);
  return out;
};
const CHORD: Record<string, [number, number[]]> = {
  Am: [45, [57, 60, 64]], G: [43, [55, 59, 62]], C: [48, [55, 60, 64]], E: [40, [56, 59, 64]], F: [41, [57, 60, 65]], B7: [47, [57, 59, 63]], Bb: [46, [58, 62, 65]], Dm: [50, [57, 62, 65]],
  /** The floor of the Toccata: a bare octave, then the chord. */
  A8: [33, [45, 57, 69]],
};
const chords = (text: string): Spell['chords'] => {
  let at = 0;
  return text.trim().split(/\s+/).map((c) => { const [name, len] = c.split(':'), d = Number(len), [bass, notes] = CHORD[name], one = { at, d, bass, notes }; at += d; return one; });
};
const spell = (o: Omit<Spell, 'notes' | 'scale' | 'chords' | 'beats'> & { text: string; pads: string; harmony: string }): Spell => {
  const { text, pads, harmony, ...rest } = o, scale = pads.split(' ').map(parseNote);
  return { ...rest, scale, notes: parse(text, scale), chords: chords(harmony), beats: 8 };
};

export const SPELLS: Record<SpellId, Spell> = {
  /** 6/8, upbeat first: "A-las, my love, you do me wrong". */
  light: spell({
    id: 'light', name: 'Kindle', tune: 'Greensleeves', by: 'traditional, 16th century', does: 'Lights the lantern, strikes hit harder', emoji: '🏮', color: '#ffb84d', instrument: 'synth:kalimba',
    pads: 'G4 A4 B4 C5 D5 E5 F5 G5',
    text: 'r:.5 A4:.5 | C5:1 D5:.5 E5:.75 F5:.25 E5:.5 | D5:1 B4:.5 G4:.75 A4:.25 B4:.5 | C5:1',
    harmony: 'Am:4 G:3 Am:1',
  }),
  /** Beethoven, Ninth Symphony: first two bars. */
  heal: spell({
    id: 'heal', name: 'Mend', tune: 'Ode to Joy', by: 'Beethoven, 1824', does: 'Brings hearts back', emoji: '💚', color: '#4be39a', instrument: 'synth:music-box',
    pads: 'C4 D4 E4 F4 G4 A4 B4 C5',
    text: 'E4:1 E4:1 F4:1 G4:1 | G4:1 F4:1 E4:1 D4:1',
    harmony: 'C:4 G:4',
  }),
  /** Grieg, Peer Gynt: first two bars, a tone lower than written. */
  troll: spell({
    id: 'troll', name: 'Wake the Troll', tune: 'In the Hall of the Mountain King', by: 'Grieg, 1875', does: 'A troll drops in, fists first', emoji: '🧌', color: '#ff7a59', instrument: 'synth:pizzicato',
    pads: 'A3 A#3 B3 C4 D4 D#4 E4 A4',
    text: 'A3:.5 B3:.5 C4:.5 D4:.5 E4:.5 C4:.5 E4:1 | D#4:.5 B3:.5 D#4:1 D4:.5 A#3:.5 D4:1',
    harmony: 'Am:4 B7:2 Bb:2',
  }),
  /** Beethoven, WoO 59, 3/8: the first nine notes and the climb after them. */
  frost: spell({
    id: 'frost', name: 'Deep Frost', tune: 'Für Elise', by: 'Beethoven, 1810', does: 'Freezes the next attack', emoji: '❄️', color: '#7fd8ff', instrument: 'synth:grand-piano',
    pads: 'C4 E4 A4 B4 C5 D5 D#5 E5',
    text: 'E5:.5 D#5:.5 | E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5 | A4:1 r:.5 C4:.5 E4:.5 A4:.5 | B4:1',
    harmony: 'Am:4 Am:3 E:1',
  }),
  /** Medieval chant. */
  ward: spell({
    id: 'ward', name: 'Ward', tune: 'Dies Irae', by: 'chant, 13th century', does: 'A shield that takes blows for you', emoji: '🛡️', color: '#c79bff', instrument: 'synth:choir',
    pads: 'G4 A4 B4 C5 D5 E5 F5 G5',
    text: 'C5:1 B4:1 C5:1 A4:1 | B4:1 G4:1 A4:1 A4:1',
    harmony: 'Am:4 G:2 Am:2',
  }),
  /** Bach, BWV 565: the famous opening, in steady time. */
  storm: spell({
    id: 'storm', name: 'Thunderstorm', tune: 'Toccata in D minor', by: 'Bach, about 1705', does: 'Lightning, and lots of it', emoji: '⚡', color: '#ffe94d', instrument: 'synth:organ',
    pads: 'G#4 A4 B4 C5 D5 E5 F5 G5',
    text: 'E5:.5 D5:.5 E5:2 | D5:.5 C5:.5 B4:.5 A4:.5 G#4:1 A4:2',
    harmony: 'A8:3 A8:2 E:1 Am:2',
  }),
};
/** The row of eight for singing enemies: natural minor on A. */
export const SING_SCALE = ['A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4'].map(parseNote);
const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const noteName = (n: number): string => NAMES[((n % 12) + 12) % 12];
