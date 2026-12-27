import { describe, expect, it } from 'vitest';
import { getLesson } from '../lessons';
import { tune } from '../dsl';
import { CAMPFIRE, CLASSICS, HOLIDAY, SONGBOOK } from './songbook';

/**
 * The tunes as their sources print them, in the source's own key: LilyPond relative notation or ABC.
 * from is the LilyPond starting pitch as a staff step (c' is 28), shift moves the key in semitones,
 * scale stretches the note lengths and lead is the rest before a pickup, both in quarters.
 */
interface Source { ly?: string; abc?: string; from?: number; sharps?: string; shift: number; scale: number; lead: number }
const SOURCES: Record<keyof typeof SONGBOOK, Source> = {
  // Wikipedia, Row, Row, Row Your Boat
  row: { ly: "c4. c4. | c4 d8 e4. | e4 d8 e4 f8 | g2. | c8 c c g8 g g | e8 e e c8 c c | g'4 f8 e4 d8 | c2.", from: 28, shift: 0, scale: 1, lead: 0 },
  // Wikipedia, London Bridge Is Falling Down
  london: { ly: "c8. d16 c8 bes8 | a8 bes8 c4 | g8 a8 bes4 | a8 bes8 c4 | c8. d16 c8 bes8 | a8 bes8 c4 | g4 c4 | a8 f4.", from: 35, shift: -5, scale: 2, lead: 0 },
  // Wikipedia, Happy Birthday to You
  birthday: { ly: "d8. d16 | e4 d g | fis2 d8. d16 | e4 d a' | g2 d8. d16 | d'4 b g | fis e c'8. c16 | b4 g a | g2", from: 28, shift: -2, scale: 1, lead: 2 },
  // thesession.org 10574
  yankee: { abc: "GGAB|GBAD|GGAB|G2F2|GGAB|cBAG|FDEF|G2G2|E3/2F/ED|EFG2|D3/2E/DC|B,2D2|E3/2F/ED|EFGE|DGFA|G2G2", sharps: 'F', shift: 0, scale: 1, lead: 0 },
  // Wikipedia, My Bonnie Lies over the Ocean
  bonnie: { ly: "d4 | b' a g | a g e | d b2~ | b2 d4 | b' a g | g fis g | a2.~ | a2 d,4 | b' a g | a g e | d b2~ | b2 d4 | e a g | fis e fis | g2.~ | g2 r4 | d2. | g | e | a | fis4 fis fis | fis e fis | g2 a4 | b2. | d,2. | g | e | a | fis4 fis fis | fis e fis | g2.~ | g2.", from: 32, shift: 0, scale: 1, lead: 2 },
  // Wikipedia, Amazing Grace
  amazing: { ly: "d,4 | g2 b8 g | b2 a4 | g2 e4 | d2 d4 | g2 b8 g | b2 a4 | d2 b4 | d4. b8 d b | g2 d4 | e4. g8 g e | d2 d4 | g2 b8 g | b2 a4 | g2.", from: 35, shift: -2, scale: 1, lead: 2 },
  // thesession.org 15961
  sailor: { abc: "B2BB B2BB|B2E2 G2B2|A2AA A2AA|A2D2 F2A2|B2BB B2BB|B2c2 d2e2|d2B2 A2F2|E4 E4", sharps: 'FC', shift: -2, scale: 0.5, lead: 0 },
  // Wikipedia, Londonderry Air
  danny: { ly: "d8 es f | g4. f8 g c bes g | f es c4 r8 es g as | bes4. c8 bes g es g | f2 r8 d es f | g4. f8 g c bes g | f es c b c d es f | g4. as8 g f es f | es2 r8 bes' c d | es4. d8 d c bes g | bes g es4 r8 bes' c d | es4. d8 d c bes g | f2 r8 bes bes bes | g'4. f8 f es c es | bes g es4 r8 d es f | g c bes g f es c d | es2~ es8 r4.", from: 29, shift: -3, scale: 1, lead: 2.5 },
  // Wikipedia, Symphony No. 94 (Haydn)
  surprise: { ly: "c8 c e e | g g e4 | f8 f d d | b b g4 | c8 c e e | g g e4 | c'8 c fis, fis | g4 g,8 r | c c e e | g g e4 | f8 f d d | b b g4 | c8 c e e | g g e4 | c'8 c fis, fis | g r g'4", from: 28, shift: 0, scale: 1, lead: 0 },
  // flutetree.org, Going Home
  largo: { abc: "c3ee4|c3BA4|B3ce3c|B8|c3ee4|c3BA4|B2c2B3A|A8|f3aa4|g2e2f4|f2a2g2e2|f8|f3aa4|g2e2f4|f2a2g2e2|f8|c3ee4|c3BA4|B3ce3c|B8|c3ee4|A3Bc4|B2A2B3F|A8", sharps: 'FCGD', shift: -9, scale: 0.5, lead: 0 },
  // Wikipedia, Wiegenlied (Brahms)
  brahms: { ly: "g8 g | bes4. g8 g4 | bes r g8 bes | es4 d4. c8 | c4 bes f8 g | as4 f f8 g | as4 r f8 as | d c bes4 d | es r es,8 es | es'2 c8 as | bes2 g8 es | as4 bes c | bes2 es,8 es | es'2 c8 as | bes2 g8 es | as4 g f | es2.", from: 32, shift: -3, scale: 1, lead: 2 },
  // Mutopia, BWV Anh. 114
  minuet: { ly: "d'4 g,8 a b c | d4 g, g | e'4 c8 d e fis | g4 g, g | c4 d8 c b a | b4 c8 b a g | fis4 g8 a b g | b4 a2 | d4 g,8 a b c | d4 g, g | e'4 c8 d e fis | g4 g, g | c4 d8 c b a | b4 c8 b a g | a4 b8 a g fis | g2.", from: 28, shift: 0, scale: 1, lead: 0 },
  // Wikipedia, Pachelbel's Canon, first violin
  canon: { ly: "fis4 e | d cis | b a | b cis | d cis | b a | g fis | g e | d8 fis a g | fis d fis e | d b d a' | g b a g | fis d e cis' | d fis a a, | b g a fis | d d' d8. cis16 | d2", from: 35, shift: -2, scale: 2, lead: 0 },
  // Mutopia, Carmen prelude, ornaments left out
  toreador: { ly: "c4 d8. c16 | a4 a | a8. g16 a8. bes16 | a4~ a8 r | bes4 g8. c16 | a4~ a8 r | f4 d8. g16 | c,4~ c8 r | g'2 | g8 d' c bes | a g a bes | a4~ a8 r | e4 a | a gis8. b16 | e2~ | e2 | e8 d c d | g,8 a bes4~ | bes8 a f d' | c2", from: 35, shift: 0, scale: 1, lead: 0 },
  // Mutopia, Vivaldi Op. 8 No. 1, first violin
  spring: { ly: "e8 | gis gis gis fis16 e b'4. b16 a | gis8 gis gis fis16 e b'4. b16 a | gis8 a16 b a8 gis fis dis b e | gis gis gis fis16 e b'4. b16 a | gis8 gis gis fis16 e b'4. b16 a | gis8 a16 b a8 gis fis4 r8 e | b'8 a16 gis a8 b cis b4 e,8 | b' a16 gis a8 b cis b4 e,8 | cis' b4 a8 gis fis16 e fis4 | e4 r8 e b' a16 gis a8 b | cis b4 e,8 b' a16 gis a8 b | cis b4 e,8 cis' b4 a8 | gis fis16 e fis4 e4 r4", from: 37, shift: -16, scale: 1, lead: 3.5 },
  // Wikipedia, Piano Sonata No. 11 (Mozart), grace notes written out or left out
  turkish: { ly: "b16 a gis a | c8 r d16 c b c | e8 r f16 e dis e | b' a gis a b a gis a | c4 a8 c | b a g a | b a g a | b a g fis | e4 b16 a gis a | c8 r d16 c b c | e8 r f16 e dis e | b' a gis a b a gis a | c4 a8 c | b a g a | b a g a | b a g fis | e4 r4", from: 35, shift: -12, scale: 1, lead: 1 },
  // Wikipedia, O Tannenbaum
  tree: { ly: "d8 | g8. g16 g4 a | b8. b16 b4. b8 | a b c4 fis, | a g r8 d'8 | d b e4. d8 | d c c4. c8 | c a d4. c8 | c b b4 r8 d,8 | g8. g16 g4 a | b8. b16 b4. b8 | a b c4 fis, | a g r4", from: 28, shift: -2, scale: 1, lead: 2.5 },
  // thesession.org 8086, setting 19300, with the four sung eighths near the end
  deck: { abc: "d3/2c/BA|GABG|A/B/c/A/B3/2A/|GFG2|d3/2c/BA|GABG|A/B/c/A/B3/2A/|GFG2|A3/2B/cA|B3/2c/dA|B/c/de/f/g|fed2|d3/2c/BA|GABG|e/e/e/e/d3/2c/|BAG2", sharps: 'F', shift: -7, scale: 1, lead: 0 },
  // Wikipedia, Joy to the World
  joy: { ly: "d4 cis8. b16 | a4. g8 | fis4 e | d4. a'8 | b4. b8 | cis4. cis8 | d2~ | d4. d8 | d cis b a | a8. g16 fis8 d' | d cis b a | a8. g16 fis8 fis | fis fis fis fis16 g | a4. g16 fis | e8 e e e16 fis | g4. fis16 e | fis8 d'4 b8 | a8. g16 fis8 g | fis4 e | d2", from: 35, shift: -2, scale: 1, lead: 0 },
  // Wikipedia, Silent Night, contemporary version
  silent: { ly: "g8. a16 g8 e4. | g8. a16 g8 e4. | d'4 d8 b4. | c4 c8 g4. | a4 a8 c8. b16 a8 | g8. a16 g8 e4. | a4 a8 c8. b16 a8 | g8. a16 g8 e4. | d'4 d8 f8. d16 b8 | c4. e4 r8 | c8. g16 e8 g8. f16 d8 | c4.~ c4 r8", from: 35, shift: 0, scale: 1, lead: 0 },
  // Wikipedia, We Three Kings
  kings: { ly: "b4 a8 g4 e8 | fis g fis e4 r8 | b'4 a8 g4 e8 | fis g fis e4 r8 | g4 g8 a4 a8 | b4 b8 d c b | a b a g4 fis8 | e4 r8 fis4 a8 | g4 g8 g4 d8 | g4 e8 g4 r8 | g4 g8 g4 d8 | g4 e8 g4 r8 | g4 g8 a4 b8 | c4 b8 a4 b8 | g4 g8 g4 d8 | g4 e8 g4.", from: 35, shift: 0, scale: 1, lead: 0 },
  // Wikipedia, Angels We Have Heard on High
  angels: { ly: "a4 a a c | c4. bes8 a2 | a4 g a c | a4. g8 f2 | a4 a a c | c4. bes8 a2 | a4 g a c | a4. g8 f2 | c'2 d8 c bes a | bes2 c8 bes a g | a2 bes8 a g f | g4. c,8 c2 | f4 g a bes | a2 g | c2 d8 c bes a | bes2 c8 bes a g | a2 bes8 a g f | g4. c,8 c2 | f4 g a bes | a2 g | f1", from: 35, shift: 0, scale: 1, lead: 0 },
  // Wikipedia, God Rest Ye Merry, Gentlemen
  rest: { ly: "e4 | e b' b a | g fis e d | e fis g a | b2. e,4 | e b' b a | g fis e d | e fis g a | b2. b4 | c a b c | d e b a | g e fis g | a2 g4 a | b2 c4 b | b a g fis | e2 g8 fis e4 | a2 g4 a | b c d e | b a g fis | e2.  r4", from: 28, shift: 0, scale: 1, lead: 3 },
  // Wikipedia, Shchedryk, soprano, with half the opening bars
  carol: { ly: "bes4 a8 bes g4 | bes4 a8 bes g4 | bes4 a8 bes g4 | bes4 a8 bes g4 | bes4 a8 bes g4 | bes4 a8 bes g4 | bes4 a8 bes g4 | bes4 a8 bes g4 | d'4 c8 d bes4 | d4 c8 d bes4 | d4 c8 d bes4 | d4 c8 d bes4 | g'4 g8 g f es | d4 d8 d c bes | c4 c8 c d c | g4 g8 g g4 | d8 e fis g a bes | c d c4 bes | d,8 e fis g a bes | c d c4 bes | bes4 a8 bes g4 | bes4 a8 bes g4 | bes4 a8 bes g4 | bes4 a8 bes g4 | g2.", from: 35, shift: 2, scale: 1, lead: 0 },
};
/** Songs the lesson plays through twice. */
const TWICE = ['row', 'london', 'birthday', 'sailor'];

interface N { t: number; n: number }
const SEMI = [0, 2, 4, 5, 7, 9, 11];
function lily(text: string, from: number): { notes: N[]; end: number } {
  const notes: N[] = [];
  let pos = from, len = 1, t = 0, tied = false;
  for (const token of text.replace(/\|/g, ' ').trim().split(/\s+/)) {
    const m = /^([a-gr])(is|es|s)?([',]*)(\d*)(\.?)(~?)$/.exec(token);
    if (!m) throw new Error('Cannot read ' + token);
    if (m[4]) len = (4 / Number(m[4])) * (m[5] ? 1.5 : 1);
    if (m[1] !== 'r') {
      // Relative notation: the nearest pitch with that letter, then octave marks.
      const step = 'cdefgab'.indexOf(m[1]);
      pos = [-1, 0, 1].map((o) => (Math.floor(pos / 7) + o) * 7 + step).find((p) => Math.abs(p - pos) <= 3)!;
      for (const c of m[3]) pos += c === "'" ? 7 : -7;
      const n = 12 + Math.floor(pos / 7) * 12 + SEMI[pos % 7] + (m[2] === 'is' ? 1 : m[2] ? -1 : 0);
      if (!tied) notes.push({ t, n });
      tied = m[6] === '~';
    }
    t += len;
  }
  return { notes, end: t };
}
function abc(text: string, sharps: string): { notes: N[]; end: number } {
  const notes: N[] = [];
  let t = 0;
  for (const m of text.matchAll(/([A-Ga-g])(,*)(\d*)(\/?)(\d*)/g)) {
    const L = m[1].toUpperCase(), step = 'CDEFGAB'.indexOf(L);
    notes.push({ t, n: 60 + SEMI[step] + (m[1] === L ? 0 : 12) - 12 * m[2].length + (sharps.includes(L) ? 1 : 0) });
    t += Number(m[3] || 1) / (m[4] ? Number(m[5] || 2) : 1);
  }
  return { notes, end: t };
}

describe('songbook', () => {
  it.each(Object.keys(SOURCES) as (keyof typeof SONGBOOK)[])('%s matches its published notation', (key) => {
    const s = SOURCES[key], read = s.ly ? lily(s.ly, s.from!) : abc(s.abc!, s.sharps!);
    const once = read.notes.map((x) => ({ t: Math.round((x.t * s.scale + s.lead) * 96), n: x.n + s.shift }));
    // The pickup of the second time through fills the end of the first.
    const again = Math.round(read.end * s.scale * 96);
    const want = TWICE.includes(key) ? [...once, ...once.map((x) => ({ t: x.t + again, n: x.n }))] : once;
    const lesson = [...CAMPFIRE, ...CLASSICS, ...HOLIDAY].find((l) => l.id.endsWith('-' + key))!;
    expect(tune(SONGBOOK[key], { bar: lesson.barTicks }).notes.map(({ t, n }) => ({ t, n }))).toEqual(want);
  });
  it('has eight songs in each course, each with a band', () => {
    for (const course of [CAMPFIRE, CLASSICS, HOLIDAY]) {
      expect(course).toHaveLength(8);
      for (const l of course) { expect(l.backingParts!.length, l.id).toBeGreaterThanOrEqual(2); expect(getLesson(l.id)).toBe(l); }
    }
  });
  it('brings the followers of the canon in exactly four bars apart', () => {
    const l = getLesson('classics-canon')!, first = (id: string) => l.backingParts!.find((p) => p.id === id)!.notes[0];
    expect(first('second').t).toBe(4 * 384); expect(first('third').t).toBe(8 * 384);
  });
  it('saves the bang for the last note of the Surprise Symphony', () => {
    const l = getLesson('classics-surprise')!;
    expect(l.backingParts!.find((p) => p.id === 'bang')!.notes[0].t).toBe(l.notes.at(-1)!.t);
  });
});
