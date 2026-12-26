/** One-click pad layouts. Each builds sixteen pads, pad 1 first. */
import { BANK_COLORS, makePad } from '../../defaults';
import { FX_IDS, FX_INFO } from '../../input/fx';
import { chordNotes, diatonicChords, inScale, scaleNotes, SCALES } from '../../music/theory';
import { DRUM_PIECES, getMeta, ONESHOTS } from '../../sounds/catalog';
import type { ChordQuality, CommandId, PadAction, PadConfig, Project } from '../../types';

export interface LayoutOptions { kitId: string; instrumentId: string; sfx: string; palette: string[] }
export type LayoutId = 'kit' | 'scale' | 'chords' | 'sfx' | 'fx' | 'mixed';

const BEST_OF = ['boing', 'fart', 'quack', 'airhorn', 'slide-up', 'slide-down', 'meow', 'laser', 'bike-bell', 'train-whistle', 'record-scratch', 'magic-wand', 'rimshot-joke', 'sad-trombone', 'ta-da', 'crowd-cheer'].map((x) => 'fx:' + x);
export const SFX_SETS = ['Best of', ...new Set(ONESHOTS.map((o) => o.category))];
const at = <T,>(list: T[], i: number): T => list[i % list.length];
const note = (instrumentId: string, n: number, color: string) => makePad({ type: 'note', instrumentId, note: n }, color, { mode: 'gate' });
const chord = (instrumentId: string, root: number, quality: ChordQuality, color: string) => makePad({ type: 'chord', instrumentId, root, quality, strumMs: 0 }, color, { mode: 'gate' });
const command = (c: CommandId, color: string) => makePad({ type: 'command', command: c }, color);
const drum = (kitId: string, n: number, color: string) => makePad({ type: 'sound', instrumentId: kitId, note: n }, color, { chokeGroup: DRUM_PIECES.find((d) => d.note === n)?.choke ?? 0 });

/** Chords that belong to the project's key. Works for scales that have no seven degrees, too. */
export function keyChords(p: Pick<Project, 'key' | 'scale'>, octaveRoot = 48, sevenths = false): { root: number; quality: ChordQuality; roman: string }[] {
  const found = diatonicChords(p.key, p.scale, octaveRoot, sevenths);
  if (found.length) return found;
  // Any triad whose notes all lie in the scale; failing that, major or minor by its third.
  const order: ChordQuality[] = sevenths ? ['maj7', 'min7', '7', 'maj', 'min', 'sus4', 'sus2', '5'] : ['maj', 'min', 'dim', 'sus4', 'sus2', '5'];
  return scaleNotes(p.key, p.scale, octaveRoot + p.key, SCALES[p.scale].steps.length).map((root) => ({
    root, roman: '', quality: order.find((q) => chordNotes(root, q).every((n) => inScale(n, p.key, p.scale))) ?? ('5' as const),
  }));
}

export function buildLayout(id: LayoutId, p: Project, o: LayoutOptions): PadConfig[] {
  const c = o.palette;
  switch (id) {
    case 'kit': return DRUM_PIECES.map((d, i) => drum(o.kitId, d.note, at(c, Math.floor(i / 2))));
    case 'scale': {
      const low = getMeta(o.instrumentId)?.category === 'Bass' ? 36 : 48;
      const size = SCALES[p.scale].steps.length;
      // One colour per octave run, with every home note standing out.
      return scaleNotes(p.key, p.scale, low + p.key, 16).map((n, i) => note(o.instrumentId, n, (n - p.key) % 12 === 0 ? at(c, 0) : at(c, 3 + Math.floor(i / size))));
    }
    case 'chords': {
      const triads = keyChords(p), rich = keyChords(p, 48, true);
      const pick = (list: typeof triads, i: number) => { const d = list[i % list.length]; return { root: d.root + 12 * Math.floor(i / list.length), quality: d.quality }; };
      return Array.from({ length: 16 }, (_, i) => { const d = i < 8 ? pick(triads, i) : pick(rich, i - 8); return chord(o.instrumentId, d.root, d.quality, at(c, i % 8)); });
    }
    case 'sfx': {
      const ids = o.sfx === 'Best of' ? BEST_OF : ONESHOTS.filter((x) => x.category === o.sfx).map((x) => x.id);
      return Array.from({ length: 16 }, (_, i) => (ids[i] ? makePad({ type: 'sound', instrumentId: ids[i], note: 60 }, at(c, i * 3)) : makePad()));
    }
    case 'fx': {
      const rest: CommandId[] = ['play', 'tap', 'noteRepeat', 'catch', 'prevPattern', 'nextPattern', 'panic'];
      return [...rest.map((x, i) => command(x, at(c, i))), ...FX_IDS.map((fx) => makePad({ type: 'fx', fx }, FX_INFO[fx].color, { mode: 'gate' }))];
    }
    case 'mixed': {
      const bass = scaleNotes(p.key, p.scale, 36 + p.key, 4), chords = keyChords(p);
      const four = [0, 3, 4, 5].map((i) => chords[i % chords.length]);
      const fun: PadAction[] = [{ type: 'sound', instrumentId: 'fx:airhorn', note: 60 }, { type: 'sound', instrumentId: 'fx:record-scratch', note: 60 }, { type: 'fx', fx: 'stutter' }, { type: 'fx', fx: 'filterdown' }];
      return [
        ...[36, 38, 42, 46].map((n) => drum(o.kitId, n, at(c, 0))),
        ...bass.map((n) => note('synth:sub-bass', n, at(c, 1))),
        ...four.map((d) => chord(o.instrumentId, d.root, d.quality, at(c, 3))),
        ...fun.map((a) => makePad(a, at(c, 5), a.type === 'fx' ? { mode: 'gate' } : {})),
      ];
    }
  }
}

/* ---------- colour fills ---------- */
export type FillId = 'palette' | 'rows' | 'rainbow' | 'category' | 'hardware';
const hsl = (h: number) => {
  const f = (n: number) => { const k = (n + h * 12) % 12; return Math.round(255 * (0.62 - 0.38 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return '#' + f(0) + f(8) + f(4);
};
const TYPE_COLORS: Record<PadAction['type'], string> = { none: '#4b4b6b', sound: '#ff9f1c', note: '#3ddc97', chord: '#9b5cff', pattern: '#4d8dff', fx: '#22d3ee', command: '#ff5cc8' };

export function fillColor(id: FillId, pad: number, cfg: PadConfig, palette: string[], sampleColor?: (id: string) => string): string {
  const i = pad % 16, row = Math.floor(i / 4), col = i % 4;
  switch (id) {
    case 'palette': return at(palette, i);
    case 'rows': return at(palette, row);
    case 'rainbow': return hsl(((row + col) / 7) * 0.86);
    case 'hardware': return BANK_COLORS[Math.floor(pad / 16)];
    case 'category': {
      const a = cfg.action;
      if (a.type === 'fx') return FX_INFO[a.fx].color;
      if (a.type === 'sound' && getMeta(a.instrumentId)?.kind === 'drumkit') return at(['#ff4d6d', '#ff9f1c', '#ffe14d', '#3ddc97', '#22d3ee'], DRUM_FAMILY[(a.note ?? 36) - 36] ?? 0);
      if ('instrumentId' in a) return getMeta(a.instrumentId)?.color ?? sampleColor?.(a.instrumentId) ?? TYPE_COLORS[a.type];
      return TYPE_COLORS[a.type];
    }
  }
}
/** Kick, snare, hat, tom or percussion for each piece of a kit. */
const DRUM_FAMILY = [0, 1, 1, 1, 1, 3, 2, 3, 4, 3, 2, 4, 4, 2, 4, 2];

export const LAYOUTS: { id: LayoutId; name: string; emoji: string; text: string; option?: 'kit' | 'instrument' | 'sfx' }[] = [
  { id: 'kit', name: 'Drum kit', emoji: '🥁', text: 'All 16 drums, kick bottom left', option: 'kit' },
  { id: 'scale', name: 'Scale', emoji: '🎼', text: 'No wrong notes, low to high', option: 'instrument' },
  { id: 'chords', name: 'Chords in key', emoji: '🎹', text: 'Simple below, richer above', option: 'instrument' },
  { id: 'sfx', name: 'Sound board', emoji: '🤪', text: 'Silly sounds at your fingertips', option: 'sfx' },
  { id: 'fx', name: 'FX deck', emoji: '🌪️', text: 'Hold to mangle the whole mix' },
  { id: 'mixed', name: 'One-person band', emoji: '🎪', text: 'Drums, bass, chords, fun by row', option: 'kit' },
];
