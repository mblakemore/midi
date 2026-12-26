import { describe, expect, it } from 'vitest';
import { getMeta } from '../../../sounds/catalog';
import { getLesson } from '../../../learn/lessons';
import { meta } from './meta';
import { barTicks, getSong, melodyOf, padsOf, SONGS } from './songs';

/** Opening phrases written out again from the sources, as pitch names and lengths in eighths (London: eighths of 6/8; St. Louis: sixteenths). */
const NOTE: Record<string, number> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, Bb: 10, B: 11 };
const midi = (s: string) => { const m = /^([A-G][#b]?)(\d)$/.exec(s)!; return NOTE[m[1]] + 12 * (Number(m[2]) + 1); };
/** ABC as printed in the source, moved by semitones: letters, octave marks, accidentals, lengths. Rests advance time. */
function abc(text: string, o: { key?: Record<string, number>; shift?: number; unit: number; start?: number }) {
  const base: Record<string, number> = { C: 60, D: 62, E: 64, F: 65, G: 67, A: 69, B: 71, c: 72, d: 74, e: 76, f: 77, g: 79, a: 81, b: 83 };
  const out: { t: number; n: number }[] = [];
  let t = o.start ?? 0, tie = false, held: Record<string, number> = {};
  for (const m of text.replace(/"[^"]*"/g, '').matchAll(/([_=^]?)([A-Ga-gz|])([,']*)(\d*)(\/?)(\d*)(-?)/g)) {
    // An accidental counts until the bar line.
    if (m[2] === '|') { held = {}; continue; }
    const num = m[4] ? Number(m[4]) : 1, len = m[5] ? num / (m[6] ? Number(m[6]) : 2) : num;
    if (m[2] !== 'z') {
      if (m[1]) held[m[2]] = m[1] === '^' ? 1 : m[1] === '_' ? -1 : 0;
      const acc = held[m[2]] ?? o.key?.[m[2].toUpperCase()] ?? 0;
      const n = base[m[2]] + acc + 12 * (m[3].split("'").length - 1) - 12 * (m[3].split(',').length - 1) + (o.shift ?? 0);
      if (!tie) out.push({ t: Math.round(t * o.unit), n });
      tie = m[7] === '-';
    } else tie = false;
    t += len;
  }
  return out;
}
const played = (id: string) => melodyOf(getSong(id)).notes.map(({ t, n }) => ({ t, n }));
const starts = (id: string, want: { t: number; n: number }[]) => { const got = played(id), t0 = got[0].t - want[0].t; expect(got.slice(0, want.length)).toEqual(want.map((w) => ({ t: w.t + t0, n: w.n }))); };

describe('songs against their written sources', () => {
  it('Auld Lang Syne, all of it (thesession.org 12441, setting 28012, G to F)', () => {
    starts('edinburgh', abc('D2|G3 G G2 B2|A3 G A2', { key: { F: 1 }, shift: -2, unit: 48 }));
    // The complete tune as lyrics carry it in the Wikipedia score.
    expect(played('edinburgh').map((x) => x.n)).toEqual('C4 F4 F4 F4 A4 G4 F4 G4 A4 F4 F4 A4 C5 D5 D5 C5 A4 A4 F4 G4 F4 G4 A4 F4 D4 D4 C4 F4 D5 C5 A4 A4 F4 G4 F4 G4 D5 C5 A4 A4 C5 D5 D5 C5 A4 A4 F4 G4 F4 G4 A4 F4 D4 D4 C4 F4'.split(' ').map(midi));
  });
  it('Sakura, all of it (Chambers, Sakura_Am)', () => {
    const all = abc('A A B2|A A B2|A B c B|A B/A/ F2|E C E F|E E/C/ B,2|A B c B|A B/A/ F2|E C E F|E E/C/ B,2|A A B2|A A B2|E F B/A/F|E2 z2', { unit: 96 });
    starts('kyoto', all); expect(played('kyoto')).toHaveLength(all.length);
  });
  it('La Cucaracha, chorus and verse (Musica Viva, D to F)', () => {
    const D = { F: 1, C: 1 };
    starts('mexico', abc('A, A,A,|D3F zA, A,A,|D3F- F2 z2|z D2D CC B,B,|A,4 z A, A,A,|C3E z A, A,A,|C3E- E2 z2|z A2B AG FE|D4', { key: D, shift: 3, unit: 48 }));
    const verse = abc('z A,2A, DD FF|A3F- F2 z2|z A2B AG FA|G3E- E2 z2|z A,2A, CC EE|G3E- E2 z2|z A2B AG FE|D4', { key: D, shift: 3, unit: 48, start: 9 * 8 });
    expect(played('mexico').filter((x) => x.t >= 9 * 384)).toEqual(verse);
  });
  it('Greensleeves, all of it (thesession.org 1598, E minor to A minor)', () => {
    const all = abc('E|G2A B3/2c/B|A2F D3/2E/F|G2E E3/2^D/E|F2^D B,2E|G2A B3/2c/B|A2F D3/2E/F|G3/2F/E ^D3/2^C/D|E3 E2z|d3 d3/2^c/B|A2F D3/2E/F|G2E E3/2^D/E|F2^D B,3|d3 d3/2^c/B|A2F D3/2E/F|G3/2F/E ^D3/2^C/D|E3 E2z', { key: { F: 1 }, shift: 5, unit: 32 });
    starts('london', all); expect(played('london')).toHaveLength(all.length);
  });
  it('The Blue Danube, all of it without the answers (thesession.org 16274, G to C)', () => {
    // z stands where the source prints the reply of the violins.
    const all = abc('G2|G2 B2 d2|d4 z2|z6|z4 G2|G2 B2 d2|d4 z2|z6|z4 F2|F2 A2 e2|e4 z2|z6|z4 F2|F2 A2 e2|e4 z2|z6|z4 G2|G2 B2 d2|g4 z2|z6|z4 G2|G2 B2 d2|g4 z2|z6|z4 A2|A2 c2 e2|e6-|e2 ^c2 d2|b6-|b2 g2 B2|B4 A2|e4 d2|G2', { key: { F: 1 }, shift: -7, unit: 48 });
    starts('vienna', all); expect(played('vienna')).toHaveLength(all.length);
  });
  it('Korobeiniki, both halves (thesession.org 13747 E minor to A minor; Wikipedia score)', () => {
    starts('moscow', abc('B2 FG|A2 GF|E2 EG|B2 AG|F3 G|A2 B2|G2 E2|E4|A3 c|e2 dc|B3 G|B2 AG|F2 FG|A2 B2|G2 E2|E4', { key: { F: 1 }, shift: 5, unit: 48 }));
    const old = abc('E3 ^G B2 ^GE|A3 c e2 dc|B3 c d2 e2|c2 A2 A4|f3 g a2 gf|e3 f e2 dc|B3 c d2 e2|c2 A2 A4', { unit: 48, start: 9 * 8 });
    expect(played('moscow').filter((x) => x.t >= 9 * 384)).toEqual(old);
  });
  it('The Entertainer, first strain (Colin Hume, checked with the Mutopia edition)', () => {
    const all = abc('D^D|Ec-cE c2Ec-|c4- ccd^d|ecde- eBd2|c6 D^D|Ec-cE c2Ec-|c4- c2AG|^FAce- edcA|d6 D^D|Ec-cE c2Ec-|c4- ccd^d|ecde- eBd2|c6 cd|ecde- ecdc|ecde- ecdc|ecde- eBd2|c6', { unit: 24 });
    starts('stlouis', all); expect(played('stlouis')).toHaveLength(all.length);
  });
  it('The Can-Can, both themes (Chambers, D and G; one fifth down)', () => {
    const one = abc('AEEF EDDF|GBdB BAA2|BCCB ADDF|FEFE FEFE|AEEF EDDF|GBdB BAA2|BCCB ADDF|E2FE EDD2', { key: { F: 1, C: 1 }, shift: -7, unit: 48, start: 8 });
    const two = abc('G4 AcBA|d2d2 deBc|A2A2 AcBA|Ggfe dcBA|G4 AcBA|d2d2 deBc|A2A2 AcBA|GdAB G2', { key: { F: 1 }, shift: -7, unit: 48, start: 9 * 8 });
    expect(played('paris')).toEqual([...one, ...two]);
  });
});

describe('song data', () => {
  it('has a song for every level and a lesson for every song', () => {
    expect(SONGS.map((s) => s.id)).toEqual(meta.levels.map((l) => l.id));
    for (const s of SONGS) { const l = getLesson('world-' + s.id)!; expect(l.title).toBe(s.title); expect(l.notes).toEqual(padsOf(s).notes); expect(l.pads).toEqual(padsOf(s).pads); }
  });
  it.each(SONGS.map((s) => [s.id, s] as const))('%s fits twelve pads and its bars add up', (_i, s) => {
    const { bars, notes } = melodyOf(s), bar = barTicks(s);
    expect(s.layout.length).toBeLessThanOrEqual(12);
    expect(new Set(padsOf(s).notes.map((n) => n.pad)).size, 'no pad without a note').toBe(s.layout.length);
    const pitches = s.layout.map((x) => midi(x)); expect(pitches).toEqual([...pitches].sort((a, b) => a - b));
    expect(s.chords.split('|')).toHaveLength(bars);
    if (s.replies) expect(s.replies.split('|')).toHaveLength(bars + 1);
    for (const p of s.passes) expect(p).toHaveLength(bars);
    expect(s.sections[0].from).toBe(1); expect(s.sections.at(-1)!.to).toBe(bars);
    s.sections.slice(1).forEach((x, i) => expect(x.from).toBe(s.sections[i].to + 1));
    expect(notes.at(-1)!.t).toBeLessThan((bars + 1) * bar);
    for (const id of [s.lead, s.band.kit, s.band.bass.id, s.band.chords.id, s.band.pad.id, s.band.answer.id, s.band.riff.id, s.band.roll?.id ?? s.lead]) expect(getMeta(id), id).toBeDefined();
  });
});
