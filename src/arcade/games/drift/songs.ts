/** Original music for the five roads. One table per song: which part plays what in which section. */
import { arpeggio, bassLine, beat, comp, parseChord, progression, tune, type DrumRows } from '../../../music/notation';
import type { NoteEvent } from '../../../types';
import type { Song } from '../../types';
import type { SectionKind } from './logic';
import { TRACKS } from './tracks';

const BAR = 384;
/** What the band consists of in every song. The race raises and lowers these parts. */
export type PartId = 'drums' | 'bass' | 'chords' | 'arp' | 'lead' | 'extra' | 'fx';
type Play = (bars: number) => NoteEvent[];
interface Part { id: PartId; sound: string; volume: number; pan?: number; reverb?: number; delay?: number; by: Partial<Record<SectionKind, Play>> }
interface Score { chords: Partial<Record<SectionKind, string>>; parts: (chord: (k: SectionKind, bars: number) => ReturnType<typeof progression>) => Part[] }

const drums = (rows: DrumRows, fill?: DrumRows): Play => (bars) => beat(bars, rows, fill ? Object.fromEntries(Array.from({ length: Math.floor(bars / 4) }, (_, i) => [i * 4 + 3, fill])) : {});
const melody = (text: string, vel = 0.8): Play => (bars) => tune(text, bars, vel);
/** A snare that doubles its pace into the drop. */
const roll: Play = (bars) => beat(bars, { kick: 'X...X...X...X...', snare: 'x...x...x...x...' }, { [bars - 2]: { snare: 'x.x.x.x.x.x.x.x.' }, [bars - 1]: { '*': '................', snare: 'xxxxxxxxrrrr....' } });
const shots = (id: string, at: (bars: number) => number): Play => (bars) => { const b = at(bars); return b < 0 ? [] : [{ id: 'fx' + id + b, t: b * 96, d: 96, n: 60, v: 0.8, i: id }]; };
const both = (...plays: Play[]): Play => (bars) => plays.flatMap((p) => p(bars));

const SCORES: Record<string, Score> = {
  harbor: {
    chords: { intro: 'Am', verse: 'Am | F | C | G', build: 'F | F | G | G', drop: 'F | G | Am | Em | F | G | Am | C', outro: 'F | G | Am | Am' },
    parts: (h) => {
      const bass = (p: string) => (k: SectionKind): Play => (n) => bassLine(h(k, n), p, n, { lo: 33 });
      const lead = 'A4:3 C5:3 E5:2 D5:4 C5:4 | D5:6 B4:2 G4:8 | E5:3 D5:3 C5:2 A4:8 | B4:4 C5:2 B4:2 G4:4 E4:4 | A4:3 C5:3 E5:2 G5:4 E5:4 | D5:4 E5:2 D5:2 B4:4 D5:4 | C5:3 B4:3 A4:2 E5:8 | G5:4 E5:4 D5:4 C5:4';
      return [
        { id: 'drums', sound: 'kit:synthwave', volume: 0.62, by: { intro: drums({ kick: 'X...X...X...X...' }), verse: drums({ kick: 'X...X...X...X...', snare: '....X.......X...', hatclosed: '..x...x...x...x.' }, { snare: '....X.......X.xx', tomhigh: '..........x.....' }), build: roll, drop: drums({ kick: 'X...X...X...X...', snare: '....X.......X...', hatclosed: 'x.xxx.xxx.xxx.xx', hatopen: '..x...x...x...x.' }, { snare: '....X.......xxXX', tomhigh: '........x.x.....', tomlow: '...........x....' }), outro: drums({ kick: 'X.......X.......', hatclosed: '..x...x...x...x.' }) } },
        { id: 'bass', sound: 'synth:reese-bass', volume: 0.5, by: { intro: bass('R.R.R.R.R.R.R.R.')('intro'), verse: bass('R.RRR.RRR.RRR.R8')('verse'), build: bass('RRRRRRRRRRRRRRRR')('build'), drop: bass('R.RRR.R8R.RRR.57')('drop'), outro: bass('R-------R-------')('outro') } },
        { id: 'chords', sound: 'synth:super-saw', volume: 0.3, reverb: 0.35, by: { intro: (n) => comp(h('intro', n), 'x---------------', n), verse: (n) => comp(h('verse', n), 'x---------------', n, { vel: 0.5 }), build: (n) => comp(h('build', n), 'x-.x-.x-x-.x-.x-', n), drop: (n) => comp(h('drop', n), 'x--x--x-..x--x--', n), outro: (n) => comp(h('outro', n), 'x---------------', n) } },
        { id: 'arp', sound: 'synth:square-lead', volume: 0.2, delay: 0.35, pan: -0.25, by: { verse: (n) => arpeggio(h('verse', n), '0 1 2 3 2 1 2 4', 24, n, { lo: 64, hi: 80 }), build: (n) => arpeggio(h('build', n), '0 1 2 3 4 5 4 3', 24, n, { lo: 64, hi: 80 }), drop: (n) => arpeggio(h('drop', n), '0 2 1 3 2 4 3 5', 24, n, { lo: 64, hi: 80 }), outro: (n) => arpeggio(h('outro', n), '0 1 2 3', 48, n, { lo: 64, hi: 80 }) } },
        { id: 'lead', sound: 'synth:brass', volume: 0.42, delay: 0.25, reverb: 0.25, by: { drop: melody(lead), outro: melody('A4:16 | B4:16 | C5:8 E5:8 | A5:16', 0.6) } },
        { id: 'extra', sound: 'synth:glockenspiel', volume: 0.3, reverb: 0.4, pan: 0.3, by: { verse: melody('E5:2 .:14 | .:8 A5:2 .:6 | G5:2 .:14 | .:8 D5:2 .:2 B5:2 .:2', 0.6), drop: melody('A5:2 .:2 E5:2 .:10 | .:4 G5:2 .:2 B5:2 .:6 | C6:2 .:2 A5:2 .:10 | .:4 B5:2 .:2 E6:2 .:6', 0.7) } },
      ];
    },
  },
  market: {
    chords: { intro: 'Dm9', verse: 'Dm9 | G7 | Cmaj7 | Am7', build: 'Bbmaj7 | Bbmaj7 | C | C', drop: 'Dm9 | Am7 | Bbmaj7 | C', break: 'Bbmaj7 | C | Dm9 | Am7', outro: 'Dm9 | Bbmaj7' },
    parts: (h) => {
      const line = (k: SectionKind, p: string): Play => (n) => bassLine(h(k, n), p, n, { lo: 33 });
      const four = { kick: 'X...X...X...X...', clap: '....X.......X...', hatopen: '..x...x...x...x.' };
      return [
        { id: 'drums', sound: 'kit:909', volume: 0.6, by: { intro: drums({ kick: 'X...X...X...X...', shaker: 'oggooggooggooggo' }), verse: drums({ ...four, shaker: 'oggooggooggooggo' }, { clap: '....X.......X.xx' }), build: roll, drop: drums({ ...four, hatclosed: 'o.go.ogoo.go.ogo', rim: '...x..x..x..x...' }, { clap: '....X.....x.x.xx', tomlow: '............x.x.' }), break: drums({ shaker: 'oggooggooggooggo', rim: '...x..x....x..x.', kick: 'X...............' }), outro: drums({ kick: 'X...X...X...X...', shaker: 'oggooggooggooggo' }) } },
        { id: 'bass', sound: 'synth:finger-bass', volume: 0.62, by: { intro: line('intro', '..R...R...R...R.'), verse: line('verse', '..R-..R-..R-..8-'), build: line('build', 'R.R.R.R.R.R.R.R.'), drop: line('drop', 'R..r..8.R..r..5a'), break: line('break', 'R---------5-----'), outro: line('outro', 'R-------........') } },
        { id: 'chords', sound: 'synth:organ', volume: 0.32, reverb: 0.2, by: { verse: (n) => comp(h('verse', n), '..x...x...x...x.', n), build: (n) => comp(h('build', n), 'x..x..x.x..x..x.', n), drop: (n) => comp(h('drop', n), 'x..x..x...x..x..', n), break: (n) => comp(h('break', n), 'x---------------', n, { vel: 0.5 }), outro: (n) => comp(h('outro', n), 'x---------------', n, { vel: 0.5 }) } },
        { id: 'arp', sound: 'synth:koto', volume: 0.36, delay: 0.35, pan: -0.3, by: { intro: (n) => arpeggio(h('intro', n), '0 . 2 . 1 3 . 2', 24, n, { lo: 62, hi: 79 }), verse: (n) => arpeggio(h('verse', n), '0 . 2 . 1 3 . 2 . 4 . 3 2 . 1 .', 24, n, { lo: 62, hi: 79 }), build: (n) => arpeggio(h('build', n), '0 1 2 3 4 5 6 7', 24, n, { lo: 62, hi: 79 }), drop: (n) => arpeggio(h('drop', n), '0 2 . 3 1 . 4 2', 24, n, { lo: 62, hi: 79 }), break: (n) => arpeggio(h('break', n), '0 . . 2 . . 3 .', 24, n, { lo: 62, hi: 79 }) } },
        { id: 'lead', sound: 'synth:flute', volume: 0.5, delay: 0.25, reverb: 0.3, by: { drop: melody('A5:3 F5:3 D5:2 F5:4 G5:4 | E5:6 C5:2 A4:8 | D5:3 F5:3 A5:2 G5:4 F5:4 | E5:4 G5:4 C6:4 G5:4 | A5:3 F5:3 D5:2 A5:4 C6:4 | E5:6 G5:2 E5:8 | F5:3 D5:3 F5:2 A5:4 D6:4 | C6:4 G5:4 E5:4 C5:4'), break: melody('D5:12 F5:4 | E5:12 G5:4 | F5:16 | C5:12 E5:4', 0.6) } },
        { id: 'extra', sound: 'synth:vibraphone', volume: 0.36, pan: 0.3, reverb: 0.3, by: { verse: melody('.:4 A5:2 .:2 F5:2 .:6 | .:8 B5:3 G5:3 .:2 | .:4 E5:2 .:2 G5:2 .:6 | .:8 C6:3 A5:3 .:2', 0.6), drop: melody('.:6 D6:2 .:8 | .:6 C6:2 .:8 | .:6 Bb5:2 .:4 D6:2 .:2 | .:6 C6:2 E6:2 .:6', 0.6) } },
      ];
    },
  },
  canyon: {
    chords: { intro: 'Em9', verse: 'Em9 | Cmaj7 | G | D', build: 'Am7 | Am7 | Bm7 | Bm7', drop: 'Em9 | Cmaj7 | G | D | Em9 | Cmaj7 | Am7 | Bm7', break: 'Cmaj7 | D | Em9 | G', outro: 'Cmaj7 | Em9' },
    parts: (h) => {
      const line = (k: SectionKind, p: string): Play => (n) => bassLine(h(k, n), p, n, { lo: 28 });
      return [
        { id: 'drums', sound: 'kit:acoustic', volume: 0.62, by: { intro: drums({ hatclosed: 'x.x.x.x.x.x.x.x.', shaker: 'gogogogogogogogo' }), verse: drums({ kick: 'X....x..X.......', snare: '..X...X...X...X.', hatclosed: 'xoxoxoxoxoxoxoxo' }, { snare: '..X...X...X.xxrr' }), build: roll, drop: drums({ kick: 'X....x..X....x..|X..x.x..X....x..', snare: '..X..gX...Xg..X.', hatclosed: 'xoxoxoxoxoxoxoxo', ride: 'x.x.x.x.x.x.x.x.' }, { snare: '..X.xrX.xrX.xrrr' }), break: drums({ kick: 'X...............', rim: '....x.......x...', shaker: 'gogogogogogogogo' }), outro: drums({ shaker: 'gogogogogogogogo' }) } },
        { id: 'bass', sound: 'synth:reese-bass', volume: 0.56, by: { verse: line('verse', 'R-----..R---5---'), build: line('build', 'R---R---R---R---'), drop: line('drop', 'R-----R-..R-8-5-'), break: line('break', 'R---------------'), outro: line('outro', 'R---------------') } },
        { id: 'chords', sound: 'synth:glass-pad', volume: 0.42, reverb: 0.5, by: { intro: (n) => comp(h('intro', n), 'x---------------', n), verse: (n) => comp(h('verse', n), 'x---------------', n), build: (n) => comp(h('build', n), 'x-------x-------', n), drop: (n) => comp(h('drop', n), 'x-------x---x---', n), break: (n) => comp(h('break', n), 'x---------------', n), outro: (n) => comp(h('outro', n), 'x---------------', n) } },
        { id: 'arp', sound: 'synth:kalimba', volume: 0.4, delay: 0.35, pan: -0.25, by: { verse: (n) => arpeggio(h('verse', n), '0 2 1 3 2 4 3 5', 24, n, { lo: 64, hi: 82 }), build: (n) => arpeggio(h('build', n), '0 1 2 3 4 3 2 1', 24, n, { lo: 64, hi: 82 }), drop: (n) => arpeggio(h('drop', n), '0 3 1 4 2 5 3 6', 12, n, { lo: 64, hi: 82, vel: 0.5 }), break: (n) => arpeggio(h('break', n), '0 . 2 . 4 . 3 .', 24, n, { lo: 64, hi: 82 }) } },
        { id: 'lead', sound: 'synth:choir', volume: 0.5, reverb: 0.45, by: { drop: melody('B4:8 G4:4 A4:4 | G4:12 E4:4 | B4:8 D5:8 | A4:12 F#4:4 | B4:8 E5:8 | D5:8 B4:8 | C5:8 A4:8 | B4:8 F#5:8'), break: melody('E5:16 | F#5:16 | G5:12 F#5:4 | D5:16', 0.6) } },
        { id: 'extra', sound: 'synth:glockenspiel', volume: 0.3, pan: 0.3, reverb: 0.45, by: { verse: melody('.:8 B5:2 .:6 | .:8 G5:2 E5:2 .:4 | .:8 D6:2 .:6 | .:8 A5:2 F#5:2 .:4', 0.55), drop: melody('E6:2 .:6 B5:2 .:6 | .:4 G5:2 .:2 E6:2 .:6 | D6:2 .:6 B5:2 .:6 | .:4 A5:2 .:2 F#6:2 .:6', 0.6) } },
      ];
    },
  },
  sky: {
    chords: { intro: 'Fm', verse: 'Fm | Db | Ab | Eb', build: 'Bbm | Db | Eb | C', drop: 'Fm | Db | Ab | Eb', break: 'Db | Eb | Fm | Ab', outro: 'Db | Eb | Fm | Fm' },
    parts: (h) => {
      const line = (k: SectionKind, p: string): Play => (n) => bassLine(h(k, n), p, n, { lo: 29 });
      const four = { kick: 'X...X...X...X...', clap: '....X.......X...', hatopen: '..x...x...x...x.' };
      return [
        { id: 'drums', sound: 'kit:909', volume: 0.6, by: { intro: drums({ kick: 'X...X...X...X...' }), verse: drums({ ...four }, { snare: '............x.xx' }), build: roll, drop: drums({ ...four, hatclosed: 'xoxoxoxoxoxoxoxo', ride: '..x...x...x...x.' }, { snare: '........x.x.xxxx' }), break: drums({ hatclosed: '..o...o...o...o.' }), outro: drums({ kick: 'X...X...X...X...', hatopen: '..x...x...x...x.' }) } },
        { id: 'bass', sound: 'synth:acid-bass', volume: 0.52, by: { intro: line('intro', '.RRR.RRR.RRR.RRR'), verse: line('verse', '.RRR.RRR.RRR.RR8'), build: line('build', '.RRR.RRR.RRR.RRR'), drop: line('drop', '.RR8.RR8.RR8.R57'), break: line('break', 'R---------------'), outro: line('outro', '.RRR.RRR.RRR.RRR') } },
        { id: 'chords', sound: 'synth:super-saw', volume: 0.32, reverb: 0.4, by: { verse: (n) => comp(h('verse', n), 'x---------------', n, { vel: 0.5 }), build: (n) => comp(h('build', n), 'x-x-x-x-x-x-x-x-', n), drop: (n) => comp(h('drop', n), 'x--x--x--x--x-x-', n), break: (n) => comp(h('break', n), 'x---------------', n, { vel: 0.6 }), outro: (n) => comp(h('outro', n), 'x---------------', n, { vel: 0.5 }) } },
        { id: 'arp', sound: 'synth:glockenspiel', volume: 0.28, delay: 0.4, pan: -0.25, by: { verse: (n) => arpeggio(h('verse', n), '0 2 4 2 1 3 5 3', 24, n, { lo: 65, hi: 82 }), build: (n) => arpeggio(h('build', n), '0 1 2 3 4 5 6 7', 24, n, { lo: 65, hi: 82 }), drop: (n) => arpeggio(h('drop', n), '0 3 2 4 1 5 3 6', 24, n, { lo: 65, hi: 82 }), break: (n) => arpeggio(h('break', n), '0 1 2 3 4 3 2 1', 24, n, { lo: 65, hi: 82, vel: 0.45 }), outro: (n) => arpeggio(h('outro', n), '0 2 4 2', 24, n, { lo: 65, hi: 82 }) } },
        { id: 'lead', sound: 'synth:super-saw', volume: 0.4, delay: 0.3, reverb: 0.35, by: { drop: melody('C5:6 F5:6 G5:4 | Ab5:6 F5:6 Db5:4 | Eb5:6 Ab5:6 C6:4 | Bb5:8 G5:8 | C6:6 Ab5:6 F5:4 | Ab5:6 F5:6 Ab5:4 | C6:6 Bb5:6 Ab5:4 | G5:8 Bb5:8'), break: melody('F5:12 Ab5:4 | G5:12 Bb5:4 | Ab5:12 C6:4 | Eb5:16', 0.6) } },
        { id: 'extra', sound: 'synth:choir', volume: 0.4, reverb: 0.5, by: { break: (n) => comp(h('break', n), 'x---------------', n, { lo: 60, hi: 80 }), drop: (n) => comp(h('drop', n), 'x---------------', n, { lo: 60, hi: 80, vel: 0.6 }) } },
      ];
    },
  },
  endless: {
    chords: { intro: 'Gm7', verse: 'Gm7 | Ebmaj7 | Bb | F', drop: 'Ebmaj7 | F | Gm7 | Dm7', outro: 'Ebmaj7 | F | Gm7 | Gm7' },
    parts: (h) => {
      const line = (k: SectionKind, p: string): Play => (n) => bassLine(h(k, n), p, n, { lo: 31 });
      return [
        { id: 'drums', sound: 'kit:808', volume: 0.62, by: { intro: drums({ kick: 'X...X...X...X...' }), verse: drums({ kick: 'X.....x.X.....x.', snare: '....X.......X...', hatclosed: 'x.xox.x.x.xox.x.' }, { snare: '....X.......X.xx' }), drop: drums({ kick: 'X...X...X...X...', clap: '....X.......X...', hatclosed: 'x.xxx.xxx.xxx.xx', hatopen: '..x...x...x...x.' }, { snare: '........x.x.xxxx' }), outro: drums({ kick: 'X.......X.......' }) } },
        { id: 'bass', sound: 'synth:finger-bass', volume: 0.62, by: { intro: line('intro', 'R.....r.R.....r.'), verse: line('verse', 'R-.r..R-R-.r..5a'), drop: line('drop', 'R.8.R.8.R.8.R.57'), outro: line('outro', 'R---------------') } },
        { id: 'chords', sound: 'synth:electric-piano', volume: 0.45, reverb: 0.25, by: { intro: (n) => comp(h('intro', n), 'x---------------', n), verse: (n) => comp(h('verse', n), 'x-----x---x-----', n), drop: (n) => comp(h('drop', n), 'x--x--x-..x--x--', n), outro: (n) => comp(h('outro', n), 'x---------------', n) } },
        { id: 'arp', sound: 'synth:square-lead', volume: 0.18, delay: 0.4, pan: -0.3, by: { verse: (n) => arpeggio(h('verse', n), '0 . 2 . 4 . 3 1', 24, n, { lo: 62, hi: 79 }), drop: (n) => arpeggio(h('drop', n), '0 1 2 3 4 3 2 1', 24, n, { lo: 62, hi: 79 }) } },
        { id: 'lead', sound: 'synth:talkbox', volume: 0.4, delay: 0.3, reverb: 0.3, by: { drop: melody('G5:3 Bb5:3 G5:2 F5:4 D5:4 | C5:6 F5:2 A5:8 | Bb5:3 A5:3 G5:2 D5:8 | F5:4 E5:4 D5:4 A4:4 | G5:3 Bb5:3 D6:2 C6:4 Bb5:4 | A5:6 F5:2 C5:8 | D5:3 G5:3 Bb5:2 A5:4 G5:4 | F5:8 D5:8') } },
        { id: 'extra', sound: 'synth:music-box', volume: 0.34, pan: 0.3, reverb: 0.4, by: { verse: melody('.:4 D6:2 .:2 Bb5:2 .:6 | .:8 G5:2 .:6 | .:4 F6:2 .:2 D6:2 .:6 | .:8 C6:2 A5:2 .:4', 0.6), drop: melody('Eb6:2 .:14 | C6:2 .:14 | D6:2 .:6 G6:2 .:6 | A5:2 .:14', 0.6) } },
      ];
    },
  },
};
const base = (k: SectionKind): SectionKind => (k === 'drop2' ? 'drop' : k === 'build2' ? 'build' : k);
const chordsOf = (id: string, k: SectionKind): string => SCORES[id].chords[k] ?? SCORES[id].chords[base(k)] ?? SCORES[id].chords.verse ?? 'Am';
const FX: Partial<Record<SectionKind, Play>> = { build: both(shots('fx:riser', (n) => n * 4 - 8)), build2: shots('fx:riser', (n) => n * 4 - 8), drop: both(shots('fx:impact', () => 0), shots('fx:reverse-cymbal', (n) => n * 4 - 3)), drop2: shots('fx:impact', () => 0), break: shots('fx:downlifter', () => 0) };

/** The whole race as one song; its sections match the road. */
export function songFor(id: string): Song {
  const t = TRACKS[id], score = SCORES[id], total = t.sections.reduce((n, s) => n + s.bars, 0);
  const parts = score.parts((k, bars) => progression(chordsOf(id, k), bars));
  const laid = (by: Partial<Record<SectionKind, Play>>): NoteEvent[] => {
    let from = 0; const out: NoteEvent[] = [];
    for (const s of t.sections) { const play = by[s.kind] ?? by[base(s.kind)]; if (play) for (const n of play(s.bars)) if (n.t < s.bars * BAR) out.push({ ...n, t: n.t + from * BAR }); from += s.bars; }
    return out.sort((a, b) => a.t - b.t);
  };
  return { bpm: t.bpm, beats: total * 4, parts: [...parts.map((p) => ({ id: p.id, instrumentId: p.sound, volume: p.volume, pan: p.pan, reverb: p.reverb, delay: p.delay, notes: laid(p.by) })), { id: 'fx', instrumentId: 'fx:impact', volume: 0.45, notes: laid(FX) }] };
}
/** The last bars again and again, for behind the result card. */
export function coda(id: string): Song {
  const song = songFor(id), out = TRACKS[id].sections.at(-1)!.bars, from = (song.beats - out * 4) * 96;
  return { ...song, beats: out * 4, parts: song.parts.map((p) => ({ ...p, notes: p.notes.filter((n) => n.t >= from).map((n) => ({ ...n, t: n.t - from })) })) };
}
/** The chord at every bar as pitch classes, root first: effects and the engine are tuned to it. */
export function harmonyFor(id: string): number[][] {
  return TRACKS[id].sections.flatMap((s) => { const list = chordsOf(id, s.kind).split('|').map((x) => parseChord(x.trim()).tones); return Array.from({ length: s.bars }, (_, i) => list[i % list.length]); });
}
export const soundsOf = (song: Song): string[] => [...new Set(song.parts.flatMap((p) => [p.instrumentId, ...p.notes.flatMap((n) => (n.i ? [n.i] : []))]))];
