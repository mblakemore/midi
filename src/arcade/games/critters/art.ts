/** The critters, drawn by hand with wobbly ink lines. Used by the game and by its cabinet poster, so it needs nothing but a 2D context. */
import { alpha, clamp, ease, glow, lerp } from '../../kit/draw';

export type Kind = 'gus' | 'betty' | 'pig' | 'frog' | 'duck' | 'baby' | 'chick';
export type Mood = 'rude' | 'hit' | 'laugh' | 'sulk' | 'sleep' | 'cry' | 'smug' | 'proud';
export interface Pose {
  /** 0 hidden in the burrow, 1 all the way up. A spring may go past 1. */
  up: number;
  /** Above 0 flattened, below 0 stretched. */
  squash?: number;
  mood?: Mood; look?: number; lean?: number;
  /** Seconds, for breathing and tongues. */
  t: number;
  /** Betty still wears the bucket. */
  bucket?: boolean;
  calm?: boolean;
}
export const INK = '#1d1233';
export const CAST: Record<Kind, { name: string; color: string; emoji: string; size: number }> = {
  gus: { name: 'Gus', color: '#ff9a3d', emoji: '🐹', size: 1 }, betty: { name: 'Betty', color: '#9d7bff', emoji: '🪣', size: 1 },
  pig: { name: 'Puddles', color: '#ff8fc3', emoji: '🐷', size: 1.05 }, frog: { name: 'Figaro', color: '#4fdc6a', emoji: '🐸', size: 1.05 },
  duck: { name: 'Quackers', color: '#ffd93b', emoji: '🦆', size: 1 }, baby: { name: 'Baby', color: '#a9d8ff', emoji: '👶', size: 0.86 }, chick: { name: 'Goldie', color: '#ffe45c', emoji: '🐥', size: 0.7 },
};

type G = CanvasRenderingContext2D;
/** Steady noise: the same numbers always give the same wobble. */
const hash = (n: number): number => { const s = Math.sin(n * 127.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
/** Lines are redrawn a little differently a few times a second, like pencil animation. */
let boil = 0;
export const setBoil = (t: number, calm = false): void => { boil = calm ? 0 : Math.floor(t * 7) % 4; };

/** A closed, slightly uneven round shape. */
export function blob(g: G, x: number, y: number, rx: number, ry: number, seed = 1, wobble = 0.035, n = 9): void {
  const px: number[] = [], py: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2, k = 1.05 + wobble * hash(seed * 13 + i * 7 + boil * 31);
    px.push(x + Math.cos(a) * rx * k); py.push(y + Math.sin(a) * ry * k);
  }
  g.beginPath();
  g.moveTo((px[n - 1] + px[0]) / 2, (py[n - 1] + py[0]) / 2);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; g.quadraticCurveTo(px[i], py[i], (px[i] + px[j]) / 2, (py[i] + py[j]) / 2); }
  g.closePath();
}
/** Fill, then ink the outline. */
export function ink(g: G, fill: string | null, width = 0.055, line = INK): void { if (fill) { g.fillStyle = fill; g.fill(); } if (width) { g.lineWidth = width; g.strokeStyle = line; g.lineJoin = g.lineCap = 'round'; g.stroke(); } }
function line(g: G, pts: number[], width = 0.055, color = INK): void {
  g.beginPath(); g.moveTo(pts[0], pts[1]);
  if (pts.length === 6) g.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); else for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.lineWidth = width; g.strokeStyle = color; g.lineCap = g.lineJoin = 'round'; g.stroke();
}
const poly = (g: G, pts: number[]): void => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); };

/** Two eyes with a mood. */
function eyes(g: G, x: number, y: number, r: number, gap: number, p: Pose, seed: number): void {
  const mood = p.mood ?? 'rude', look = p.look ?? 0;
  for (const s of [-1, 1]) {
    const ex = x + s * gap, blink = !p.calm && Math.sin(p.t * 1.7 + seed) > 0.985;
    if (mood === 'hit') {
      const spin = p.calm ? 0.8 : p.t * 9 * s;
      g.beginPath(); for (let a = 0; a < 12; a++) { const q = a * 0.75 + spin, k = (r * 1.05 * a) / 12; g.lineTo(ex + Math.cos(q) * k, y + Math.sin(q) * k); }
      g.lineWidth = 0.05; g.strokeStyle = INK; g.stroke(); continue;
    }
    if (mood === 'laugh' || mood === 'proud') { line(g, [ex - r * 0.8, y + r * 0.35, ex, y - r * 0.9, ex + r * 0.8, y + r * 0.35], 0.065); continue; }
    if (mood === 'sleep' || blink) { line(g, [ex - r * 0.8, y, ex, y + r * 0.7, ex + r * 0.8, y], 0.055); continue; }
    if (mood === 'cry') { line(g, [ex - r * s * 0.8, y - r * 0.5, ex + r * s * 0.7, y, ex - r * s * 0.8, y + r * 0.5].filter((_v, i, a) => a.length === 6 || i < 4), 0.06); continue; }
    blob(g, ex, y, r, r * 1.12, seed + s, 0.03); ink(g, '#ffffff', 0.045);
    g.beginPath(); g.arc(ex + look * r * 0.42, y + r * 0.12, r * 0.48, 0, 7); g.fillStyle = INK; g.fill();
    g.beginPath(); g.arc(ex + look * r * 0.42 - r * 0.16, y - r * 0.08, r * 0.16, 0, 7); g.fillStyle = '#fff'; g.fill();
    if (mood === 'smug') { g.save(); g.beginPath(); g.rect(ex - r * 1.2, y - r * 1.4, r * 2.4, r * 1.25); g.clip(); blob(g, ex, y, r, r * 1.12, seed + s, 0.03); ink(g, CAST.duck.color, 0.045); g.restore(); line(g, [ex - r, y - r * 0.15, ex + r, y - r * 0.15], 0.05); }
  }
}
const brows = (g: G, x: number, y: number, gap: number, tilt: number): void => { for (const s of [-1, 1]) line(g, [x + s * (gap - 0.13), y + tilt, x + s * (gap + 0.13), y - tilt], 0.085); };
const cheeks = (g: G, y: number, gap: number, color: string): void => { g.fillStyle = color; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * gap, y, 0.12, 0.075, 0, 0, 7); g.fill(); } };
function paws(g: G, color: string, wide = 0.5, wave = 0): void { for (const s of [-1, 1]) { blob(g, s * wide, -0.1 - (s > 0 ? wave : 0), 0.13, 0.11, 40 + s); ink(g, color); line(g, [s * wide - 0.03, -0.1, s * wide - 0.03, -0.03], 0.03); line(g, [s * wide + 0.04, -0.1, s * wide + 0.04, -0.03], 0.03); } }
function tongue(g: G, x: number, y: number, p: Pose, size = 1): void {
  const flap = p.calm ? 0 : Math.sin(p.t * 26) * 0.05;
  g.beginPath(); g.moveTo(x - 0.11 * size, y); g.quadraticCurveTo(x - 0.14 * size, y + 0.34 * size + flap, x + 0.02, y + 0.36 * size + flap); g.quadraticCurveTo(x + 0.17 * size, y + 0.33 * size + flap, x + 0.11 * size, y); g.closePath();
  ink(g, '#ff5d86', 0.045); line(g, [x, y + 0.04, x + 0.01, y + 0.22 * size + flap], 0.03, '#c22e5c');
}
function openMouth(g: G, x: number, y: number, w: number, h: number): void {
  g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x, y + h * 0.18, x + w, y); g.quadraticCurveTo(x + w * 0.8, y + h * 1.25, x, y + h * 1.25); g.quadraticCurveTo(x - w * 0.8, y + h * 1.25, x - w, y); g.closePath();
  ink(g, '#6d1238', 0.05);
  g.save(); g.clip(); g.beginPath(); g.ellipse(x, y + h * 1.2, w * 0.7, h * 0.5, 0, 0, 7); g.fillStyle = '#ff5d86'; g.fill(); g.restore();
}
/** Fur: body, belly, and a highlight from the moon. */
function body(g: G, color: string, belly: string, rx: number, ry: number, seed: number): void {
  blob(g, 0, -ry + 0.06, rx, ry, seed); g.fillStyle = color; g.fill();
  g.save(); g.clip();
  g.fillStyle = 'rgb(29 18 51 / 0.2)'; g.beginPath(); g.ellipse(rx * 0.55, -ry * 0.75, rx * 0.9, ry * 1.25, 0.2, 0, 7); g.rect(-9, -9, 18, 18); g.fill('evenodd');
  g.fillStyle = belly; g.beginPath(); g.ellipse(0, -0.2, rx * 0.66, ry * 0.5, 0, 0, 7); g.fill();
  g.fillStyle = 'rgb(255 255 255 / 0.3)'; g.beginPath(); g.ellipse(-rx * 0.5, -ry * 1.62, rx * 0.26, ry * 0.12, -0.6, 0, 7); g.fill();
  g.restore();
  blob(g, 0, -ry + 0.06, rx, ry, seed); ink(g, null, 0.065);
}

const DRAW: Record<Kind, (g: G, p: Pose) => void> = {
  /** Gopher. Two teeth, one plan. */
  gus(g, p) {
    const c = CAST.gus.color, mood = p.mood ?? 'rude';
    for (const s of [-1, 1]) { blob(g, s * 0.42, -1.28, 0.17, 0.19, 5 + s); ink(g, c); blob(g, s * 0.42, -1.27, 0.08, 0.09, 7); ink(g, '#ffd2a1', 0); }
    body(g, c, '#ffe0b5', 0.62, 0.72, 3);
    for (const [x, h] of [[-0.09, 0.2], [0.02, 0.28], [0.12, 0.18]]) line(g, [x * 0.6, -1.4, x, -1.45 - h * 0.6, x * 1.9, -1.42 - h], 0.07);
    eyes(g, 0, -0.98, 0.17, 0.19, p, 11);
    if (mood === 'rude') brows(g, 0, -1.25, 0.2, 0.07);
    blob(g, 0, -0.74, 0.085, 0.065, 9); ink(g, '#5b2333', 0.03);
    if (mood === 'laugh') openMouth(g, 0, -0.62, 0.24, 0.24);
    else if (mood === 'hit') { blob(g, 0, -0.52, 0.11, 0.1, 12); ink(g, '#6d1238', 0.045); }
    else { line(g, [-0.24, -0.63, 0, -0.52, 0.24, -0.63]); if (mood === 'rude') tongue(g, 0.09, -0.57, p); }
    for (const s of [-1, 1]) { g.beginPath(); g.roundRect(s < 0 ? -0.125 : 0.005, -0.59, 0.12, 0.17, 0.03); ink(g, '#fffbe8', 0.04); }
    paws(g, c, 0.52, mood === 'rude' && !p.calm ? 0.1 + 0.08 * Math.sin(p.t * 14) : 0);
  },
  /** Granny mole. The bucket is load-bearing. */
  betty(g, p) {
    const c = CAST.betty.color, mood = p.mood ?? 'sulk';
    body(g, c, '#d9ccff', 0.62, 0.7, 21);
    if (!p.bucket) {
      for (const [x, y] of [[-0.34, -1.3], [0, -1.42], [0.34, -1.3]]) { g.beginPath(); g.roundRect(x - 0.15, y - 0.1, 0.3, 0.2, 0.1); ink(g, '#ff8fc3', 0.05); line(g, [x - 0.05, y - 0.09, x - 0.05, y + 0.09], 0.03); line(g, [x + 0.06, y - 0.09, x + 0.06, y + 0.09], 0.03); }
      eyes(g, 0, -0.98, 0.12, 0.23, p, 23);
      if (mood !== 'hit') { for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 0.23, -0.97, 0.2, 0, 7); g.fillStyle = 'rgb(190 240 255 / 0.25)'; g.fill(); g.lineWidth = 0.055; g.strokeStyle = '#ffd23f'; g.stroke(); } line(g, [-0.04, -0.98, 0.04, -0.98], 0.05, '#ffd23f'); brows(g, 0, -1.22, 0.24, 0.06); }
    } else {
      g.save(); g.translate(0, -1.02); g.rotate(p.calm ? -0.06 : -0.06 + 0.03 * Math.sin(p.t * 5));
      poly(g, [-0.62, 0.12, -0.46, -0.62, 0.46, -0.62, 0.62, 0.12]); g.fillStyle = '#9fb2c8'; g.fill(); g.save(); g.clip();
      g.fillStyle = '#d5e2ef'; g.fillRect(-0.42, -0.7, 0.16, 0.9); g.fillStyle = 'rgb(29 18 51 / 0.22)'; g.fillRect(0.2, -0.7, 0.6, 0.9); g.restore(); poly(g, [-0.62, 0.12, -0.46, -0.62, 0.46, -0.62, 0.62, 0.12]); ink(g, null, 0.065);
      line(g, [-0.65, 0.12, 0.65, 0.12], 0.13); line(g, [-0.62, 0.12, 0.62, 0.12], 0.06, '#d5e2ef'); line(g, [-0.55, -0.24, 0.55, -0.24], 0.04, '#6d7f99');
      g.beginPath(); g.ellipse(0, -0.6, 0.45, 0.3, 0, Math.PI, 0); g.lineWidth = 0.05; g.strokeStyle = '#6d7f99'; g.stroke(); g.restore();
    }
    blob(g, 0, -0.7, 0.17, 0.12, 25); ink(g, '#ff6f9d', 0.05); g.fillStyle = 'rgb(255 255 255 / 0.7)'; g.beginPath(); g.ellipse(-0.05, -0.74, 0.045, 0.028, -0.4, 0, 7); g.fill();
    if (mood === 'hit') openMouth(g, 0, -0.52, 0.14, 0.14); else if (mood === 'laugh') openMouth(g, 0, -0.54, 0.22, 0.18); else line(g, [-0.17, -0.42, 0, -0.52, 0.17, -0.42]);
    paws(g, '#ffb3cf', 0.54);
  },
  /** Pig. Needs a hug, will not say so. */
  pig(g, p) {
    const c = CAST.pig.color, mood = p.mood ?? 'sulk', wag = p.calm ? 0 : Math.sin(p.t * (mood === 'laugh' ? 22 : 3)) * 0.05;
    for (const s of [-1, 1]) { g.save(); g.translate(s * 0.4, -1.3); g.rotate(s * (0.35 + wag)); poly(g, [-0.17, 0.08, 0.02 * s, -0.26, 0.2, 0.1]); ink(g, c, 0.06); poly(g, [-0.07, 0.03, 0.02 * s, -0.13, 0.1, 0.04]); ink(g, '#d9568f', 0); g.restore(); }
    body(g, c, '#ffc7e2', 0.68, 0.72, 31);
    eyes(g, 0, -1.02, 0.13, 0.27, p, 33);
    if (mood === 'sulk') { brows(g, 0, -1.24, 0.27, -0.07); g.beginPath(); g.ellipse(0.42, -0.82, 0.05, 0.08, 0, 0, 7); ink(g, '#8fe3ff', 0.03); }
    cheeks(g, -0.76, 0.42, '#ff5c97');
    blob(g, 0, -0.76, 0.23, 0.16, 35); ink(g, '#ffb3d6'); g.fillStyle = '#8f2c5c'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 0.085, -0.76, 0.035, 0.055, 0, 0, 7); g.fill(); }
    if (mood === 'laugh') openMouth(g, 0, -0.56, 0.3, 0.3); else if (mood === 'hit') openMouth(g, 0, -0.54, 0.12, 0.13); else line(g, [-0.17, -0.42, 0, -0.55, 0.17, -0.42]);
    paws(g, c, 0.56);
  },
  /** Frog. Only comes out for the music. */
  frog(g, p) {
    const c = CAST.frog.color, mood = p.mood ?? 'smug';
    body(g, c, '#d9ffb0', 0.72, 0.6, 41);
    for (const s of [-1, 1]) { blob(g, s * 0.33, -1.15, 0.24, 0.24, 43 + s); ink(g, c); }
    if (mood === 'hit') eyes(g, 0, -1.16, 0.17, 0.33, p, 45);
    else {
      for (const s of [-1, 1]) { g.save(); g.translate(s * 0.31, -1.13); g.rotate(s * 0.1); g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.16 : 0.31; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); ink(g, '#ff2e93', 0.05); g.fillStyle = 'rgb(255 255 255 / 0.75)'; g.beginPath(); g.ellipse(-0.06, -0.08, 0.06, 0.03, -0.7, 0, 7); g.fill(); g.restore(); }
      line(g, [-0.08, -1.13, 0.08, -1.13], 0.06);
    }
    if (mood === 'laugh' || mood === 'hit') openMouth(g, 0, -0.76, 0.32, 0.2); else { line(g, [-0.46, -0.82, 0, -0.56, 0.46, -0.82], 0.06); line(g, [-0.5, -0.88, -0.44, -0.79], 0.05); line(g, [0.5, -0.88, 0.44, -0.79], 0.05); }
    line(g, [-0.4, -0.5, 0, -0.2, 0.4, -0.5], 0.09); line(g, [-0.4, -0.5, 0, -0.2, 0.4, -0.5], 0.05, '#ffd23f'); blob(g, 0, -0.3, 0.12, 0.12, 47); ink(g, '#ffd23f', 0.045); line(g, [-0.03, -0.24, 0.03, -0.27, 0.03, -0.36, 0.07, -0.34], 0.03);
    paws(g, c, 0.6);
  },
  /** Duck in a hard hat. Digs, badly, everywhere. */
  duck(g, p) {
    const c = CAST.duck.color, mood = p.mood ?? 'smug';
    body(g, c, '#fff6bf', 0.58, 0.72, 51);
    eyes(g, 0, -0.98, 0.15, 0.2, { ...p, mood }, 53);
    if (mood === 'laugh' || mood === 'hit') { openMouth(g, 0, -0.76, 0.26, 0.26); }
    g.beginPath(); g.moveTo(-0.34, -0.72); g.quadraticCurveTo(-0.2, -0.88, 0, -0.84); g.quadraticCurveTo(0.2, -0.88, 0.34, -0.72); g.quadraticCurveTo(0, -0.6, -0.34, -0.72); g.closePath(); ink(g, '#ff8a1f');
    if (mood === 'smug') { g.beginPath(); g.moveTo(-0.27, -0.69); g.quadraticCurveTo(0, -0.42, 0.27, -0.69); g.quadraticCurveTo(0, -0.6, -0.27, -0.69); g.closePath(); ink(g, '#e56a0c', 0.045); }
    g.beginPath(); g.moveTo(-0.52, -1.14); g.quadraticCurveTo(-0.46, -1.62, 0, -1.62); g.quadraticCurveTo(0.46, -1.62, 0.52, -1.14); g.closePath(); ink(g, '#ff5a4d', 0.065);
    line(g, [-0.62, -1.13, 0, -1.22, 0.62, -1.13], 0.13); line(g, [-0.6, -1.13, 0, -1.22, 0.6, -1.13], 0.06, '#ff8b7f'); line(g, [0, -1.6, 0, -1.3], 0.05);
    glow(g, 0, -1.34, 0.6, '#fff3a6', 0.55); blob(g, 0, -1.34, 0.12, 0.12, 55); ink(g, '#fffbd6');
    for (const s of [-1, 1]) { g.save(); g.translate(s * 0.56, -0.42); g.rotate(s * (-0.5 + (p.calm ? 0 : 0.12 * Math.sin(p.t * 9)))); blob(g, 0, 0, 0.13, 0.28, 57 + s); ink(g, c); g.restore(); }
  },
  /** The baby. Asleep. Please. */
  baby(g, p) {
    const c = CAST.baby.color, mood = p.mood ?? 'sleep', breathe = p.calm ? 0 : Math.sin(p.t * 2.4) * 0.025;
    for (const s of [-1, 1]) { g.save(); g.translate(s * 0.55, -0.98); g.rotate(s * 1.15); blob(g, 0, -0.12, 0.13, 0.34, 61 + s); ink(g, c); blob(g, 0, -0.12, 0.05, 0.2, 63); ink(g, '#ffb8d2', 0); g.restore(); }
    g.save(); g.scale(1 + breathe, 1 - breathe); body(g, c, '#eef8ff', 0.62, 0.66, 65); g.restore();
    cheeks(g, -0.66, 0.4, '#ff9dbd');
    eyes(g, 0, -0.84, 0.15, 0.25, { ...p, mood }, 67);
    if (mood === 'cry') { openMouth(g, 0, -0.62, 0.3, 0.32); g.fillStyle = '#7fdcff'; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const q = ((p.calm ? 0.4 : p.t * 2.2) + i / 3) % 1; g.beginPath(); g.ellipse(s * (0.36 + q * 0.45), -0.84 - q * 0.35 + q * q * 0.9, 0.05, 0.08, s * 0.5, 0, 7); g.fill(); } }
    else { blob(g, 0, -0.56, 0.14, 0.1, 69); ink(g, '#fb7185', 0.045); g.beginPath(); g.arc(0, -0.52, 0.09, 0.2, Math.PI - 0.2); g.lineWidth = 0.04; g.strokeStyle = '#ffd23f'; g.stroke(); }
    const flop = p.calm ? 0 : Math.sin(p.t * 1.6) * 0.06;
    g.beginPath(); g.moveTo(-0.47, -1.02); g.quadraticCurveTo(-0.3, -1.62, 0.22, -1.52); g.quadraticCurveTo(0.7, -1.44 + flop, 0.76, -1.0 + flop); g.quadraticCurveTo(0.5, -1.22, 0.42, -1.04); g.closePath(); g.fillStyle = '#fb7185'; g.fill();
    g.save(); g.clip(); for (let i = 0; i < 4; i++) line(g, [-0.5 + i * 0.32, -0.8, -0.2 + i * 0.32, -1.75], 0.1, '#ffd3da'); g.restore();
    g.beginPath(); g.moveTo(-0.47, -1.02); g.quadraticCurveTo(-0.3, -1.62, 0.22, -1.52); g.quadraticCurveTo(0.7, -1.44 + flop, 0.76, -1.0 + flop); g.quadraticCurveTo(0.5, -1.22, 0.42, -1.04); ink(g, null, 0.06);
    line(g, [-0.48, -1.0, 0, -1.13, 0.46, -1.0], 0.19); line(g, [-0.48, -1.0, 0, -1.13, 0.46, -1.0], 0.11, '#ffffff'); blob(g, 0.77, -0.94 + flop, 0.12, 0.12, 71); ink(g, '#ffffff', 0.05);
    paws(g, c, 0.46);
  },
  chick(g, p) {
    const c = CAST.chick.color;
    glow(g, 0, -0.7, 1.5, '#ffd23f', 0.55);
    body(g, c, '#fffbd0', 0.6, 0.6, 81);
    eyes(g, 0, -0.78, 0.12, 0.22, { ...p, mood: p.mood === 'hit' ? 'laugh' : p.mood ?? 'proud' }, 83);
    poly(g, [-0.12, -0.66, 0.12, -0.66, 0, -0.5]); ink(g, '#ff8a1f', 0.05);
    cheeks(g, -0.6, 0.38, '#ffae42');
    poly(g, [-0.32, -1.08, -0.4, -1.46, -0.16, -1.26, 0, -1.54, 0.16, -1.26, 0.4, -1.46, 0.32, -1.08]); ink(g, '#ff5c97', 0.06); g.fillStyle = '#fff'; for (const x of [-0.4, 0, 0.4]) { g.beginPath(); g.arc(x, x ? -1.47 : -1.55, 0.06, 0, 7); g.fill(); }
    for (const s of [-1, 1]) { g.save(); g.translate(s * 0.58, -0.5); g.rotate(s * (-0.7 + (p.calm ? 0 : 0.4 * Math.sin(p.t * 20)))); blob(g, 0, 0, 0.12, 0.24, 85 + s); ink(g, c); g.restore(); }
  },
};

/** One critter in its burrow. (x, y) is the middle of the hole, s the size of a body in pixels. */
export function critter(g: G, kind: Kind, x: number, y: number, s: number, p: Pose): void {
  if (p.up <= 0.01) return;
  const q = clamp(p.squash ?? 0, -0.6, 0.85), k = s * 0.72 * CAST[kind].size;
  g.save();
  // The front lip of the hole hides what is still below ground.
  g.beginPath(); g.moveTo(x - s * 1.5, y - s * 3); g.lineTo(x + s * 1.5, y - s * 3); g.lineTo(x + s * 1.5, y); g.lineTo(x + s * 0.56, y); g.ellipse(x, y, s * 0.56, s * 0.17, 0, 0, Math.PI); g.lineTo(x - s * 1.5, y); g.closePath(); g.clip();
  g.translate(x, y + s * 0.1 + (1 - Math.min(p.up, 1)) * k * 1.8 - Math.max(0, p.up - 1) * k * 0.5);
  g.rotate((p.lean ?? 0) * 0.25); g.scale(k * (1 + q * 0.55), k * (1 - q * 0.62));
  DRAW[kind](g, p);
  g.restore();
}
/** The burrow itself. rim is the colour of its glow. */
export function hole(g: G, x: number, y: number, s: number, rim: string, lit = 0, soil = '#3b2350'): void {
  glow(g, x, y, s * (0.95 + lit * 0.35), rim, 0.16 + lit * 0.6);
  g.beginPath(); g.ellipse(x, y + s * 0.045, s * 0.67, s * 0.245, 0, 0, 7); g.fillStyle = soil; g.fill(); g.lineWidth = Math.max(1.5, s * 0.03); g.strokeStyle = INK; g.stroke();
  g.beginPath(); g.ellipse(x, y, s * 0.56, s * 0.17, 0, 0, 7); g.fillStyle = '#0d0719'; g.fill();
  g.lineWidth = Math.max(1.5, s * (0.022 + lit * 0.03)); g.strokeStyle = alpha(rim, 0.55 + lit * 0.45); g.stroke();
}
/** Squeaky hammer. (x, y) is where the head lands; swing 0 = landed, 1 = lifted away. */
export function mallet(g: G, x: number, y: number, s: number, swing: number, color = '#ff4d6d'): void {
  g.save(); g.translate(x + s * 0.95, y + s * 0.15); g.rotate(ease.out(swing) * 0.95 - 0.12); g.scale(s, s); g.translate(-0.95, -0.15);
  line(g, [0, -0.12, 1.02, 0.24], 0.19); line(g, [0, -0.12, 1.02, 0.24], 0.1, '#ffd23f');
  g.rotate(0.33); g.beginPath(); g.roundRect(-0.27, -0.42, 0.54, 0.56, 0.1); ink(g, color, 0.06);
  for (const v of [-0.44, 0.1]) { g.beginPath(); g.roundRect(-0.34, v, 0.68, 0.13, 0.06); ink(g, '#ffd23f', 0.055); }
  line(g, [-0.16, -0.24, -0.16, -0.02], 0.05, 'rgb(255 255 255 / 0.7)'); g.restore();
}
/** Comic lettering for a noise. t 0..1 over its life. */
export function shout(g: G, text: string, x: number, y: number, size: number, t: number, color: string, font: string): void {
  if (t >= 1) return;
  const k = ease.back(clamp(t * 5)) * (1 - 0.25 * clamp(t * 3 - 2));
  g.save(); g.translate(x, y - t * size * 0.7); g.rotate((hash(text.length + Math.round(x)) * 0.16)); g.scale(k, k); g.globalAlpha = clamp((1 - t) * 3.5);
  g.font = '900 ' + size + 'px ' + font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = size * 0.3; g.strokeStyle = INK; g.strokeText(text, 0, size * 0.05); g.fillStyle = color; g.fillText(text, 0, 0); g.restore();
}
export function carrot(g: G, x: number, y: number, s: number, lean = 0): void {
  g.save(); g.translate(x, y); g.rotate(lean); g.scale(s, s);
  for (const a of [-0.5, 0, 0.5]) line(g, [0, -0.3, a * 0.45, -0.62, a * 0.9, -0.85], 0.12, '#59d86b');
  g.beginPath(); g.moveTo(-0.27, -0.28); g.quadraticCurveTo(0, -0.42, 0.27, -0.28); g.quadraticCurveTo(0.2, 0.3, 0, 0.62); g.quadraticCurveTo(-0.2, 0.3, -0.27, -0.28); g.closePath(); ink(g, '#ff8a2a', 0.08);
  line(g, [-0.18, -0.08, -0.02, -0.06], 0.05); line(g, [0.13, 0.12, 0.02, 0.13], 0.05); g.restore();
}

/** Baron von Toot, far too large for any burrow. (x, y) is the middle of his feet, s his width. puff 0..1 blows him up, hurt 0..1 shakes him. */
export function baron(g: G, x: number, y: number, s: number, o: { t: number; puff: number; hurt: number; mood: 'proud' | 'play' | 'shock' | 'beaten'; buttons: number; calm?: boolean; look?: number }): void {
  const k = s / 2, breathe = o.calm ? 0 : Math.sin(o.t * 3) * 0.015, fat = 1 + o.puff * 0.2 + breathe;
  g.save(); g.translate(x + (o.calm ? 0 : Math.sin(o.t * 55) * o.hurt * s * 0.02), y); g.scale(k, k);
  const fur = '#4a2c7a', dark = '#33205c';
  // Tail like a question nobody asked.
  g.save(); g.translate(0.72 * fat, -0.35); g.rotate(o.calm ? 0.1 : 0.1 + Math.sin(o.t * 2) * 0.08);
  g.beginPath(); g.moveTo(0, 0.2); g.bezierCurveTo(0.7, 0.2, 0.95, -0.6, 0.55, -1.2); g.bezierCurveTo(0.45, -1.62, -0.1, -1.55, 0.02, -1.15); g.bezierCurveTo(0.3, -0.9, 0.2, -0.4, -0.1, -0.15); g.closePath(); ink(g, dark, 0.05);
  g.beginPath(); g.moveTo(0.18, 0.06); g.bezierCurveTo(0.62, -0.1, 0.66, -0.7, 0.36, -1.24); g.lineWidth = 0.13; g.strokeStyle = '#f6f0ff'; g.lineCap = 'round'; g.stroke(); g.restore();
  for (const f of [-1, 1]) { blob(g, f * 0.4, -0.04, 0.3, 0.12, 90 + f); ink(g, '#1d1233', 0.04); }
  // Waistcoat.
  g.save(); g.scale(fat, 1 + o.puff * 0.08);
  blob(g, 0, -0.72, 0.9, 0.7, 92, 0.02, 11); ink(g, fur, 0.05);
  g.save(); g.clip(); g.fillStyle = '#d7263d'; g.beginPath(); g.moveTo(-1, -1.3); g.lineTo(-0.16, -1.36); g.lineTo(0.02, -0.95); g.lineTo(0.2, -1.36); g.lineTo(1, -1.3); g.lineTo(1, 0.2); g.lineTo(-1, 0.2); g.closePath(); g.fill();
  g.fillStyle = 'rgb(29 18 51 / 0.24)'; g.beginPath(); g.ellipse(0.75, -0.5, 0.4, 0.9, 0.1, 0, 7); g.fill(); line(g, [0.02, -0.95, 0.02, 0.1], 0.04); g.restore();
  g.fillStyle = '#fffaf0'; poly(g, [-0.17, -1.36, 0.2, -1.36, 0.02, -0.96]); ink(g, '#fffaf0', 0.04);
  for (let i = 0; i < 4; i++) { if (i < o.buttons) { blob(g, 0.1, -0.82 + i * 0.2, 0.055, 0.055, 95 + i); ink(g, '#ffd23f', 0.035); } else line(g, [0.08, -0.84 + i * 0.2, 0.14, -0.78 + i * 0.2], 0.025, '#fffaf0'); }
  blob(g, 0, -0.72, 0.9, 0.7, 92, 0.02, 11); ink(g, null, 0.055); g.restore();
  // Head.
  g.save(); g.translate(0, -1.62 - o.puff * 0.07); g.rotate(o.mood === 'beaten' ? 0.16 : o.calm ? 0 : Math.sin(o.t * 1.6) * 0.03);
  for (const f of [-1, 1]) { blob(g, f * 0.42, -0.24, 0.15, 0.16, 99 + f); ink(g, fur, 0.045); blob(g, f * 0.42, -0.23, 0.07, 0.08, 98); ink(g, '#ff8fc3', 0); }
  const cheek = o.mood === 'play' ? 0.13 : 0; blob(g, 0, 0, 0.56 + cheek, 0.44, 97, 0.02, 11); ink(g, fur, 0.05);
  g.beginPath(); g.moveTo(-0.09, -0.44); g.quadraticCurveTo(-0.06, -0.2, 0, -0.1); g.quadraticCurveTo(0.06, -0.2, 0.09, -0.44); g.closePath(); g.fillStyle = '#f6f0ff'; g.fill();
  const beaten = o.mood === 'beaten' || o.mood === 'shock';
  for (const f of [-1, 1]) {
    if (o.mood === 'beaten') { line(g, [f * 0.22 - 0.08, -0.16, f * 0.22 + 0.08, 0], 0.05, '#fff'); line(g, [f * 0.22 + 0.08, -0.16, f * 0.22 - 0.08, 0], 0.05, '#fff'); continue; }
    blob(g, f * 0.22, -0.08, 0.115, beaten ? 0.15 : 0.1, 100 + f); ink(g, '#ffffff', 0.035); g.beginPath(); g.arc(f * 0.22 + (o.look ?? 0) * 0.05, -0.06, beaten ? 0.03 : 0.052, 0, 7); g.fillStyle = INK; g.fill();
    line(g, [f * 0.1, beaten ? -0.3 : -0.17, f * 0.36, beaten ? -0.33 : -0.25], 0.06, '#1d1233');
  }
  g.beginPath(); g.arc(0.22, -0.08, 0.17, 0, 7); g.lineWidth = 0.035; g.strokeStyle = '#ffd23f'; g.stroke(); line(g, [0.36, 0.02, 0.5, 0.3, 0.42, 0.5], 0.02, '#ffd23f');
  if (o.mood === 'play') { blob(g, 0, 0.24, 0.07, 0.07, 104); ink(g, '#6d1238', 0.035); } else if (beaten) openMouth(g, 0, 0.18, 0.13, 0.13); else openMouth(g, 0, 0.17, 0.2, 0.1);
  blob(g, 0, 0.05, 0.11, 0.075, 103); ink(g, '#ff6f9d', 0.035);
  const curl = o.calm ? 0 : Math.sin(o.t * 4) * 0.03;
  for (const f of [-1, 1]) { g.beginPath(); g.moveTo(0, 0.13); g.bezierCurveTo(f * 0.2, 0.05, f * 0.4, 0.22, f * 0.56, 0.08 + curl); g.bezierCurveTo(f * 0.68, -0.06 + curl, f * 0.5, -0.12 + curl, f * 0.5, 0.0 + curl); g.lineWidth = 0.075; g.strokeStyle = '#1d1233'; g.lineCap = 'round'; g.stroke(); }
  g.save(); g.translate(0.03, -0.38); g.rotate(-0.1 - (beaten ? 0.22 : 0)); g.translate(0, o.mood === 'shock' ? -0.16 : 0);
  poly(g, [-0.3, 0, -0.34, -0.58, 0.34, -0.58, 0.3, 0]); ink(g, '#241640', 0.045); g.fillStyle = '#d7263d'; g.fillRect(-0.3, -0.17, 0.6, 0.12); line(g, [-0.5, 0, 0.5, 0], 0.1, '#1d1233'); line(g, [-0.46, -0.015, 0.46, -0.015], 0.035, '#5b3f94'); g.restore(); g.restore();
  // Arms and the horn he is so proud of.
  if (o.mood !== 'beaten') {
    const blow = o.mood === 'play' ? 1 : 0;
    g.save(); g.translate(-0.62 * fat, -0.95); g.rotate(-0.25 + blow * -0.2 + (o.calm ? 0 : blow * Math.sin(o.t * 20) * 0.03));
    line(g, [0.5, -0.32, 0.2, 0.05, -0.2, 0.05], 0.16); line(g, [0.5, -0.32, 0.2, 0.05, -0.2, 0.05], 0.09, '#ffc93f');
    g.beginPath(); g.ellipse(0.12, 0.02, 0.24, 0.19, 0, 0, 7); g.lineWidth = 0.15; g.strokeStyle = INK; g.stroke(); g.lineWidth = 0.08; g.strokeStyle = '#ffc93f'; g.stroke();
    g.beginPath(); g.moveTo(-0.16, 0.06); g.quadraticCurveTo(-0.42, 0.02, -0.62, -0.32); g.lineTo(-0.72, 0.36); g.quadraticCurveTo(-0.42, 0.16, -0.16, 0.12); g.closePath(); ink(g, '#ffc93f', 0.045); g.save(); g.translate(-0.68, 0.02); g.rotate(0.13); g.beginPath(); g.ellipse(0, 0, 0.12, 0.36, 0, 0, 7); ink(g, '#7a4a00', 0.05); g.restore(); g.restore();
    blob(g, -0.52 * fat, -0.86, 0.14, 0.12, 108); ink(g, '#f6f0ff', 0.045); blob(g, 0.8 * fat, -0.66, 0.14, 0.13, 109); ink(g, '#f6f0ff', 0.045);
  } else for (const f of [-1, 1]) { blob(g, f * 0.86, -0.3, 0.14, 0.13, 109 + f); ink(g, '#f6f0ff', 0.045); }
  g.restore();
}

/** Cabinet art: Gus gets his, the pig giggles, and nobody wakes the baby. */
export function poster(g: G, w: number, h: number, t: number): void {
  const s = Math.min(w / 3.1, h / 2.1), ground = h * 0.86, cycle = t % 3.2;
  setBoil(t);
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#1a1145'); sky.addColorStop(0.55, '#5b2a72'); sky.addColorStop(1, '#c2456f'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  glow(g, w * 0.78, h * 0.2, h * 0.5, '#fff2b8', 0.65); g.fillStyle = '#fff6cf'; g.beginPath(); g.arc(w * 0.78, h * 0.2, h * 0.1, 0, 7); g.fill();
  g.fillStyle = '#fff'; for (let i = 0; i < 16; i++) { g.globalAlpha = 0.35 + 0.35 * Math.sin(t * 2 + i * 2.1); g.fillRect(((i * 73) % 97) / 97 * w, ((i * 41) % 53) / 53 * h * 0.45, 1.6, 1.6); } g.globalAlpha = 1;
  const hill = (y: number, a: number, c: string, f: number) => { g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w + 8; x += w / 14) g.lineTo(x, y + Math.sin(x / w * f + a) * h * 0.05); g.lineTo(w, h); g.fillStyle = c; g.fill(); };
  hill(h * 0.58, 1, '#2c6d53', 6); hill(h * 0.7, 3.2, '#4fa33d', 5); hill(h * 0.84, 5, '#a3e635', 4);
  const left = w * 0.17, mid = w * 0.5, right = w * 0.84, hit = cycle > 1.7;
  hole(g, left, ground - s * 0.1, s * 0.8, '#ff8fc3'); critter(g, 'pig', left, ground - s * 0.1, s * 0.8, { up: 0.95, mood: hit ? 'laugh' : 'sulk', t, look: 1, squash: hit ? Math.sin(t * 18) * 0.06 : 0 });
  hole(g, right, ground - s * 0.1, s * 0.8, '#a9d8ff'); critter(g, 'baby', right, ground - s * 0.1, s * 0.8, { up: 1, mood: 'sleep', t });
  g.fillStyle = '#fff'; g.font = '900 ' + s * 0.17 + 'px system-ui, sans-serif'; g.textAlign = 'center'; for (let i = 0; i < 2; i++) { const q = (t * 0.5 + i / 2) % 1; g.globalAlpha = Math.sin(q * Math.PI); g.fillText('z', right + s * (0.3 + q * 0.2), ground - s * (1.05 + q * 0.45)); } g.globalAlpha = 1;
  hole(g, mid, ground, s * 1.1, '#ffd23f', hit ? 0.8 : 0.2, '#3b2350');
  const since = cycle - 1.7, up = cycle < 0.3 ? 0 : cycle < 1.7 ? ease.back((cycle - 0.3) * 3.2) : since < 0.75 ? 0.92 : lerp(0.92, 0, clamp((since - 0.75) * 3));
  critter(g, 'gus', mid, ground, s * 1.1, { up, mood: hit ? 'hit' : 'rude', t, look: -0.4, squash: hit ? 0.62 * Math.exp(-since * 2.2) : cycle < 0.6 ? -0.25 : 0 });
  if (hit) { mallet(g, mid + s * 0.02, ground - s * (0.62 + clamp(since * 4) * 0.2), s * 0.85, clamp(since * 2.4 - 0.25)); shout(g, 'BONK!', mid, ground - s * 1.38, s * 0.34, clamp(since / 1.3), '#ffe45c', 'ui-rounded, system-ui, sans-serif'); }
  else mallet(g, mid + s * 0.35, ground - s * 1.25, s * 0.85, 0.75 + Math.sin(t * 5) * 0.05);
}
