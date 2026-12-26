/** Ready-made colour designs for the real pads, plus the player's own. */
import { nearestLed, validLights, type Lights } from '../../midi/padLights';
import type { PadConfig, Theme } from '../../types';
import { hallColor } from '../arcade/cabinets';

const [OFF, RED, GREEN, BLUE, YELLOW, PURPLE, CYAN, WHITE] = [0, 1, 2, 3, 4, 5, 6, 7];
const RAINBOW = [RED, YELLOW, GREEN, CYAN, BLUE, PURPLE];
/** x from the left, y from the bottom, as the pads are numbered. */
const make = (fn: (x: number, y: number, bank: number, i: number) => [idle: number, hit: number]): Lights => {
  const all = Array.from({ length: 48 }, (_, i) => fn(i % 4, Math.floor((i % 16) / 4), Math.floor(i / 16), i));
  return { idle: all.map((p) => p[0]), hit: all.map((p) => p[1]) };
};
/** Rows from the top, one letter per pad. */
const art = (rows: string[], x: number, y: number) => '.rgbypcw'.indexOf(rows[3 - y][x]);
const HEART = ['r..r', 'rrrr', 'rrrr', '.rr.'], SMILE = ['c..c', '....', 'y..y', '.yy.'], GHOST = ['.pp.', 'pwwp', 'pppp', 'p.p.'];
const ring = (x: number, y: number) => (x === 0 || x === 3 || y === 0 || y === 3 ? 0 : 1);

/** Every bank gets its own arrangement of the theme's colours, so the banks are easy to tell apart. */
export function fromTheme(t: Theme): Lights {
  const found = [...new Set([...t.padPalette, ...t.viz, t.vars.accent].map(nearestLed))].filter((c) => c !== OFF);
  // A one-colour theme still needs something to alternate with.
  const c = found.length > 1 ? found : [...found, found[0] === WHITE ? CYAN : WHITE];
  return make((x, y, bank) => {
    const at = bank === 0 ? x + y : bank === 1 ? ring(x, y) + 1 : (x + y) % 2 + 2;
    const idle = c[at % c.length];
    return [idle, idle === WHITE ? c.find((v) => v !== WHITE)! : WHITE];
  });
}
/** The colours the pads have on screen. Empty pads stay dark. */
export const fromPads = (pads: PadConfig[]): Lights => make((_x, _y, _b, i) => {
  const p = pads[i], idle = !p || p.action.type === 'none' ? OFF : nearestLed(p.color);
  return [idle, idle === WHITE ? CYAN : idle === OFF ? OFF : WHITE];
});
export function shuffled(random: () => number = Math.random): Lights {
  const few = [...RAINBOW, WHITE].sort(() => random() - 0.5).slice(0, 3 + Math.floor(random() * 3)), style = Math.floor(random() * 4), pop = few[0];
  return make((x, y, bank) => {
    const at = style === 0 ? x + y : style === 1 ? Math.abs(x - 1.5) + Math.abs(y - 1.5) : style === 2 ? y : Math.floor(random() * 9);
    const idle = few[(Math.floor(at) + bank) % few.length];
    return [idle, idle === pop ? few[1] : pop];
  });
}

/** The arcade hall: every pad in the colour of its cabinet. The same in all banks, because the arcade does not look at the bank. */
const arcade = make((x, y) => { const color = hallColor(y * 4 + x), idle = color ? nearestLed(color) : OFF; return [idle, idle === WHITE ? YELLOW : idle === OFF ? CYAN : WHITE]; });

export const DESIGNS: { id: string; name: string; emoji: string; lights: Lights }[] = [
  { id: 'rainbow', name: 'Rainbow', emoji: '🌈', lights: make((x, y, b) => [RAINBOW[(x + 3 - y + b * 2) % 6], WHITE]) },
  { id: 'pixels', name: 'Heart, smile, ghost', emoji: '👾', lights: make((x, y, b) => { const c = art([HEART, SMILE, GHOST][b], x, y); return [c, c === WHITE ? RED : c ? WHITE : [PURPLE, RED, CYAN][b]]; }) },
  { id: 'fire', name: 'Flames', emoji: '🔥', lights: make((x, y, b) => [y === 0 ? (b === 1 ? WHITE : YELLOW) : y === 1 ? ((x + b) % 2 ? YELLOW : RED) : y === 2 || (x + b) % 2 ? RED : OFF, y > 1 ? YELLOW : y === 0 && b === 1 ? RED : WHITE]) },
  { id: 'ocean', name: 'Ocean', emoji: '🌊', lights: make((x, y, b) => [y === 3 ? ((x + b) % 2 ? WHITE : CYAN) : y === 2 ? CYAN : BLUE, y === 3 ? BLUE : WHITE]) },
  { id: 'arcade', name: 'Arcade', emoji: '🕹️', lights: arcade },
  { id: 'melon', name: 'Watermelon', emoji: '🍉', lights: make((x, y, b) => [y === 0 ? GREEN : y === 1 ? WHITE : (x * 2 + y + b) % 5 === 0 ? OFF : RED, y === 1 ? GREEN : YELLOW]) },
  { id: 'target', name: 'Rings', emoji: '🎯', lights: make((x, y, b) => (ring(x, y) ? [[YELLOW, WHITE, CYAN][b], RED] : [[RED, BLUE, PURPLE][b], WHITE])) },
  { id: 'stealth', name: 'Dark until hit', emoji: '🥷', lights: make((x, y, b) => [OFF, RAINBOW[(x + y + b * 2) % 6]]) },
  { id: 'factory', name: 'Factory', emoji: '🏭', lights: make((_x, _y, b) => [OFF, [RED, GREEN, BLUE][b]]) },
];

/* ---------- the player's own ---------- */
export interface SavedDesign { id: string; name: string; lights: Lights }
interface Stored { draft: Lights | null; saved: SavedDesign[] }
const KEY = 'starjam.lights.v1';
const parse = (v: unknown): Lights | null => {
  const l = v as Lights | null;
  return l && typeof l === 'object' && validLights(l) ? { idle: [...l.idle], hit: [...l.hit] } : null;
};
export function parseStored(raw: string | null): Stored {
  try {
    const d = JSON.parse(raw ?? '{}') as { draft?: unknown; saved?: unknown } | null;
    const saved = (Array.isArray(d?.saved) ? d.saved as Partial<SavedDesign>[] : []).slice(0, 60).flatMap((s): SavedDesign[] => {
      const lights = parse(s?.lights);
      return lights && typeof s.id === 'string' && typeof s.name === 'string' ? [{ id: s.id.slice(0, 40), name: s.name.slice(0, 24), lights }] : [];
    });
    return { draft: parse(d?.draft), saved };
  } catch { return { draft: null, saved: [] }; }
}
export const loadDesigns = (): Stored => { try { return parseStored(localStorage.getItem(KEY)); } catch { return { draft: null, saved: [] }; } };
export const storeDesigns = (s: Stored): boolean => { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } };
