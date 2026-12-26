/** Everything that grows. Drawn by hand with curves; colours pass through the light of the hour. Feet at x, y; size is the width of a plot. */
import { alpha, clamp, ease, glow, lerp } from '../../kit/draw';

type G = CanvasRenderingContext2D;
export type Tint = (hex: string) => string;
export const PLAIN: Tint = (c) => c;
export type PlantKind = 'cap' | 'snap' | 'reed' | 'pod' | 'gourd' | 'fern' | 'bell' | 'star';
export interface PlantLook { t: number; grow: number; /** Closed bud 0 .. open 1. */ bloom: number; droop: number; /** Just sounded. */ pulse: number; level: number; levels: number; seed: number; c?: Tint; color?: string }
/** Colours of the five heights a flower can grow to. */
export const RISE = ['#7f8cff', '#4cc9f0', '#ffd166', '#ff8c61', '#ff5d8f'];

const leaf = (g: G, x: number, y: number, len: number, w: number, a: number, dark: string, light: string) => {
  g.save(); g.translate(x, y); g.rotate(a);
  g.fillStyle = dark; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.45, -w, len, 0); g.lineTo(0, 0); g.fill();
  g.fillStyle = light; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.45, w, len, 0); g.lineTo(0, 0); g.fill();
  g.restore();
};
/** A curved stem. Returns points along it. */
const stem = (g: G, x: number, y: number, h: number, bend: number, w: number, color: string) => {
  const tip = { x: x + bend, y: y - h }, mid = { x: x + bend * 0.15, y: y - h * 0.6 };
  g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y); g.stroke();
  return (k: number) => ({ x: (1 - k) ** 2 * x + 2 * (1 - k) * k * mid.x + k * k * tip.x, y: (1 - k) ** 2 * y + 2 * (1 - k) * k * mid.y + k * k * tip.y });
};
const shade = (g: G, x: number, y: number, r: number) => { g.fillStyle = 'rgb(10 12 30 / 0.28)'; g.beginPath(); g.ellipse(x, y, r, r * 0.34, 0, 0, 7); g.fill(); };

const DRAW: Record<PlantKind, (g: G, s: number, o: Required<PlantLook>, sway: number) => void> = {
  /** Kick: a fat mushroom that bounces. */
  cap(g, s, o, sway) {
    const c = o.c, sq = o.pulse * 0.2, h = s * 0.36 * (1 - sq), w = s * 0.31 * (1 + sq * 0.8), open = 0.62 + o.bloom * 0.38, dx = sway * s * 0.1;
    const f = g.createLinearGradient(-s * 0.09, 0, s * 0.09, 0); f.addColorStop(0, c('#fff3dc')); f.addColorStop(1, c('#d0a988')); g.fillStyle = f;
    g.beginPath(); g.moveTo(-s * 0.08, 0); g.quadraticCurveTo(-s * 0.05, -h * 0.5, -s * 0.05 + dx, -h * 0.9); g.lineTo(s * 0.05 + dx, -h * 0.9); g.quadraticCurveTo(s * 0.05, -h * 0.5, s * 0.09, 0); g.quadraticCurveTo(0, s * 0.03, -s * 0.08, 0); g.fill();
    g.save(); g.translate(dx, -h * 0.82); g.rotate(sway * 0.12);
    g.fillStyle = c('#c98f76'); g.beginPath(); g.ellipse(0, 0, w * open, s * 0.055, 0, 0, 7); g.fill();
    const k = g.createRadialGradient(-w * 0.35, -s * 0.2, 0, 0, -s * 0.06, w * 1.15); k.addColorStop(0, c('#ffb3a0')); k.addColorStop(0.4, c(o.color)); k.addColorStop(1, c('#8e1f45')); g.fillStyle = k;
    g.beginPath(); g.moveTo(-w * open, 0); g.bezierCurveTo(-w * open * 1.02, -s * 0.24 * (1 - sq), w * open * 1.02, -s * 0.24 * (1 - sq), w * open, 0); g.quadraticCurveTo(0, s * 0.06, -w * open, 0); g.fill();
    g.fillStyle = c('#fff6ea'); for (const [x, y, r] of [[-0.5, -0.38, 0.13], [0.06, -0.62, 0.17], [0.55, -0.32, 0.11], [-0.12, -0.18, 0.08]]) { g.beginPath(); g.ellipse(x * w * open, y * s * 0.2, r * w, r * w * 0.72, 0, 0, 7); g.fill(); }
    if (o.bloom > 0.5) { g.fillStyle = c('#3a1626'); for (const q of [-1, 1]) { g.beginPath(); g.arc(q * s * 0.027, h * 0.3, s * 0.0095, 0, 7); g.fill(); } g.strokeStyle = c('#3a1626'); g.lineWidth = s * 0.008; g.beginPath(); g.arc(0, h * 0.36, s * 0.016, 0.2, 2.9); g.stroke(); }
    g.restore();
  },
  /** Snare: a snapdragon with a mouth. */
  snap(g, s, o, sway) {
    const c = o.c, h = s * 0.46, top = stem(g, 0, 0, h, sway * s * 0.16, s * 0.032, c('#3f8f4f')), p = top(1), bite = 0.16 + o.bloom * 0.22 + o.pulse * 0.6;
    leaf(g, top(0.25).x, top(0.25).y, s * 0.24, s * 0.075, -0.5, c('#2f7a45'), c('#58b368')); leaf(g, top(0.35).x, top(0.35).y, s * 0.22, s * 0.07, Math.PI + 0.55, c('#2f7a45'), c('#58b368'));
    g.save(); g.translate(p.x, p.y); g.rotate(sway * 0.2 - 0.15); const r = s * (0.12 + o.bloom * 0.045);
    g.fillStyle = c('#5b1238'); g.beginPath(); g.ellipse(r * 0.15, 0, r * 0.85, r * 0.8, 0, 0, 7); g.fill();
    for (const q of [-1, 1]) { g.save(); g.rotate(q * bite); const f = g.createLinearGradient(0, q * r * 1.4, 0, 0); f.addColorStop(0, c(o.color)); f.addColorStop(1, c('#ffe3f1')); g.fillStyle = f; g.beginPath(); g.moveTo(-r * 0.9, 0); g.bezierCurveTo(-r * 0.9, q * r * 1.5, r * 0.9, q * r * 1.55, r * 1.45, q * r * 0.12); g.quadraticCurveTo(r * 0.4, q * r * 0.25, -r * 0.9, 0); g.fill(); g.fillStyle = c('#ffffff'); for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(r * (0.35 + i * 0.3), q * r * 0.18); g.lineTo(r * (0.48 + i * 0.3), -q * r * 0.03); g.lineTo(r * (0.6 + i * 0.3), q * r * 0.17); g.fill(); } g.restore(); }
    g.fillStyle = c('#fff'); g.beginPath(); g.arc(-r * 0.05, -r * 0.72, r * 0.24, 0, 7); g.fill(); g.fillStyle = c('#2a0d22'); g.beginPath(); g.arc(r * 0.03, -r * 0.7, r * 0.12, 0, 7); g.fill();
    g.restore();
  },
  /** Hat: a tuft of reeds, heads like brushes. */
  reed(g, s, o, sway) {
    const c = o.c; for (let i = 0; i < 5; i++) { const q = i - 2, h = s * (0.36 + ((i * 7 + o.seed) % 5) * 0.045), b = q * s * 0.05 + (sway * 1.6 + o.pulse * Math.sin(o.t * 50 + i) * 0.35) * s * 0.14, at = stem(g, q * s * 0.028, 0, h, b, s * 0.014, c(i % 2 ? '#7bbf5a' : '#4f9a4a')), p = at(1), v = at(0.86);
      if (i % 2 === 0) { const a = Math.atan2(p.y - v.y, p.x - v.x), w = s * (0.02 + o.bloom * 0.016); g.save(); g.translate(p.x, p.y); g.rotate(a); const f = g.createLinearGradient(0, -w, 0, w); f.addColorStop(0, c('#fff2b8')); f.addColorStop(1, c(o.color)); g.fillStyle = f; g.beginPath(); g.ellipse(-s * 0.02, 0, s * (0.07 + o.bloom * 0.025), w, 0, 0, 7); g.fill(); if (o.bloom > 0.3) { g.strokeStyle = c('#fff8d8'); g.lineWidth = s * 0.006; for (let k = -3; k <= 3; k++) for (const e of [-1, 1]) { g.beginPath(); g.moveTo(k * s * 0.018 - s * 0.03, 0); g.lineTo(k * s * 0.02 + s * 0.004, e * w * (1.55 - Math.abs(k) * 0.12)); g.stroke(); } } g.restore(); }
      else leaf(g, p.x, p.y, s * 0.08, s * 0.012, -Math.PI / 2 + b * 0.02, c('#4f9a4a'), c('#8fd16c')); }
  },
  /** Small percussion: rattling pods. */
  pod(g, s, o, sway) {
    const c = o.c, at = stem(g, 0, 0, s * 0.38, s * 0.1 + sway * s * 0.14, s * 0.024, c('#5a8f3d')); leaf(g, at(0.3).x, at(0.3).y, s * 0.2, s * 0.06, Math.PI + 0.4, c('#4b7a33'), c('#86bf55'));
    for (let i = 0; i < 3; i++) { const p = at(0.55 + i * 0.22), a = 1.1 - i * 0.5 + sway * 0.6 + o.pulse * Math.sin(o.t * 60 + i) * 0.35, l = s * (0.17 + o.bloom * 0.03); g.save(); g.translate(p.x, p.y); g.rotate(a); const f = g.createLinearGradient(0, -s * 0.04, 0, s * 0.04); f.addColorStop(0, c('#ffe9a8')); f.addColorStop(1, c(o.color)); g.fillStyle = f; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -s * 0.06, l, 0); g.quadraticCurveTo(l * 0.5, s * 0.06, 0, 0); g.fill(); g.fillStyle = c('#8a4b16'); if (o.bloom > 0.4) for (let k = 1; k < 4; k++) { g.beginPath(); g.arc(l * k * 0.25, 0, s * 0.013, 0, 7); g.fill(); } g.restore(); }
  },
  /** Bass: a gourd that swells. More ridges, higher note. */
  gourd(g, s, o, sway) {
    const c = o.c, up = o.levels > 1 ? (o.level - 1) / (o.levels - 1) : 0.3, r = s * (0.19 - up * 0.035) * (1 + o.pulse * 0.16) * (0.85 + o.bloom * 0.15), h = r * (1 + up * 0.55), col = o.levels > 1 ? ['#6f86ff', '#e58a2c', '#ff6b81', '#ffd166'][Math.min(3, o.level - 1)] : o.color;
    g.strokeStyle = c('#4a8a3f'); g.lineWidth = s * 0.02; g.beginPath(); g.moveTo(-r * 1.2, 0); g.bezierCurveTo(-r * 1.6, -r * 1.2, r * 0.3, -h * 2.7, sway * s * 0.06, -h * 1.75); g.stroke(); leaf(g, -r * 1.25, -r * 0.35, s * 0.17, s * 0.075, -2.4 + sway * 0.3, c('#3b7a3b'), c('#6cbf5f'));
    for (const [x, w, k] of [[-0.55, 0.55, 0], [0.55, 0.55, 0], [-0.28, 0.55, 0.35], [0.28, 0.55, 0.35], [0, 0.5, 0.7]]) { const f = g.createRadialGradient(x * r - r * 0.2, -h * 1.25, 0, x * r, -h * 0.9, h * 1.15); f.addColorStop(0, c('#fff0cf')); f.addColorStop(0.35 + k * 0.1, c(col)); f.addColorStop(1, c('#7a2e1c')); g.fillStyle = f; g.beginPath(); g.ellipse(x * r, -h * 0.86, w * r, h * 0.88, 0, 0, 7); g.fill(); }
    if (o.bloom > 0.5) { g.fillStyle = c('#40160c'); for (const q of [-1, 1]) { g.beginPath(); g.ellipse(q * r * 0.33, -h * 0.95, r * 0.075, r * 0.11 * (o.pulse > 0.4 ? 0.3 : 1), 0, 0, 7); g.fill(); } g.beginPath(); g.ellipse(0, -h * 0.66, r * (0.1 + o.pulse * 0.1), r * (0.05 + o.pulse * 0.17), 0, 0, 7); g.fill(); }
  },
  /** Chords: a fern whose fronds uncurl together. */
  fern(g, s, o, sway) {
    const c = o.c, open = 0.45 + o.bloom * 0.55; for (let i = 0; i < 7; i++) { const q = (i - 3) / 3, a = -Math.PI / 2 + q * 0.98 * open + sway * 0.15, len = s * (0.42 - Math.abs(q) * 0.08) * (0.7 + open * 0.3); let x = 0, y = 0, dir = a; const n = 9; g.strokeStyle = c('#2f8f6b'); g.lineWidth = s * 0.012; g.beginPath(); g.moveTo(0, 0); const pts: [number, number, number][] = []; for (let k = 0; k < n; k++) { dir += q * 0.14 * open + (1 - open) * 0.55 * Math.sign(q || 1) * (k / n); x += Math.cos(dir) * len / n; y += Math.sin(dir) * len / n; g.lineTo(x, y); pts.push([x, y, dir]); } g.stroke(); pts.forEach(([px, py, d], k) => { const l = s * 0.075 * Math.sin(((k + 1.5) / (n + 1.5)) * Math.PI) * open; leaf(g, px, py, l, l * 0.26, d + 1.1, c('#2f8f6b'), c('#67d6a3')); leaf(g, px, py, l, l * 0.26, d - 1.1, c('#2f8f6b'), c('#67d6a3')); }); if (o.bloom > 0.3) { g.fillStyle = c(o.color); g.beginPath(); g.arc(x, y, s * 0.02 * o.bloom * (1 + o.pulse), 0, 7); g.fill(); } }
  },
  /** Melody: the taller the stalk, the higher the note. */
  bell(g, s, o, sway) {
    const c = o.c, h = s * (0.28 + 0.12 * o.level), col = RISE[Math.min(4, o.level - 1)], at = stem(g, 0, 0, h, s * 0.05 + sway * s * 0.17, s * 0.026, c('#3f8f5f')); leaf(g, at(0.12).x, at(0.12).y, s * 0.24, s * 0.07, -0.55, c('#2f7a4f'), c('#5cc07f')); leaf(g, at(0.2).x, at(0.2).y, s * 0.22, s * 0.065, Math.PI + 0.5, c('#2f7a4f'), c('#5cc07f'));
    const n = Math.min(3, o.level + 1); for (let i = n - 1; i >= 0; i--) { const p = at(1 - i * 0.24), side = i === 0 ? 0 : i % 2 ? 1 : -1, r = s * (i ? 0.062 : 0.1) * (0.8 + o.bloom * 0.25), flare = 0.45 + o.bloom * 0.6 + o.pulse * 0.4; g.save(); g.translate(p.x + side * s * 0.06, p.y); g.rotate(side * -0.35 + sway * 0.5 + o.pulse * Math.sin(o.t * 40) * 0.2); g.strokeStyle = c('#3f8f5f'); g.lineWidth = s * 0.012; if (side) { g.beginPath(); g.moveTo(-side * s * 0.05, 0); g.quadraticCurveTo(0, -s * 0.03, 0, 0); g.stroke(); }
      const f = g.createLinearGradient(-r, 0, r, r * 2); f.addColorStop(0, c('#ffffff')); f.addColorStop(0.3, c(col)); f.addColorStop(1, c('#5a2a7a')); g.fillStyle = f; g.beginPath(); g.moveTo(-r * 0.35, 0); g.bezierCurveTo(-r * 1.0, r * 0.4, -r * 0.65, r * 1.3, -r * flare * 1.15, r * 1.9); for (let k = 0; k < 3; k++) { const x0 = lerp(-r * flare * 1.15, r * flare * 1.15, k / 3), x1 = lerp(-r * flare * 1.15, r * flare * 1.15, (k + 1) / 3); g.quadraticCurveTo((x0 + x1) / 2, r * 2.45, x1, r * 1.9); } g.bezierCurveTo(r * 0.65, r * 1.3, r * 1.0, r * 0.4, r * 0.35, 0); g.fill(); if (o.bloom > 0.4) { g.fillStyle = c('#ffe27a'); g.beginPath(); g.arc(0, r * 2.2, r * 0.22, 0, 7); g.fill(); } g.restore(); }
  },
  /** Second melody: a star flower that turns to the light. */
  star(g, s, o, sway) {
    const c = o.c, h = s * (0.22 + 0.12 * o.level), col = RISE[Math.min(4, o.level - 1)], at = stem(g, 0, 0, h, -s * 0.04 + sway * s * 0.17, s * 0.022, c('#4d8b46')), p = at(1); for (let i = 0; i < 2; i++) leaf(g, at(0.15 + i * 0.22).x, at(0.15 + i * 0.22).y, s * 0.17, s * 0.045, i ? Math.PI + 0.7 : -0.7, c('#3c7238'), c('#7fc46b'));
    g.save(); g.translate(p.x, p.y); g.rotate(sway * 0.4 + o.pulse * 0.5); const r = s * (0.06 + o.bloom * 0.1) * (1 + o.pulse * 0.2); for (const [n, k, light] of [[8, 1, 0], [8, 0.68, 1]] as const) for (let i = 0; i < n; i++) { g.save(); g.rotate((i / n) * Math.PI * 2 + light * 0.39); g.fillStyle = c(light ? '#fff3dd' : col); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(r * 0.36 * k, -r * 0.6 * k, 0, -r * 1.1 * k); g.quadraticCurveTo(-r * 0.36 * k, -r * 0.6 * k, 0, 0); g.fill(); g.restore(); } g.fillStyle = c('#ffb52e'); g.beginPath(); g.arc(0, 0, r * 0.27, 0, 7); g.fill(); g.fillStyle = c('#b3541e'); for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(Math.cos(i) * r * 0.15, Math.sin(i) * r * 0.15, r * 0.035, 0, 7); g.fill(); } g.restore();
  },
};
export const COLOR: Record<PlantKind, string> = { cap: '#e8436a', snap: '#ff7ac0', reed: '#e0b04a', pod: '#ff9f3f', gourd: '#e58a2c', fern: '#b8ffd9', bell: '#ffd166', star: '#ff8c61' };
/** Rough height above the ground, in plot widths. For sparks and light. */
export const heightOf = (kind: PlantKind, level: number): number => ({ cap: 0.42, snap: 0.5, reed: 0.46, pod: 0.4, gourd: 0.34, fern: 0.36, bell: 0.28 + level * 0.12, star: 0.22 + level * 0.12 })[kind];

export function plant(g: G, kind: PlantKind, x: number, y: number, s: number, look: PlantLook): void {
  const grow = ease.back(look.grow); if (grow <= 0.01) return;
  const o = { c: PLAIN, color: COLOR[kind], ...look } as Required<PlantLook>, sway = Math.sin(look.t * 1.3 + look.seed * 1.9) * 0.45 + Math.sin(look.t * 2.9 + look.seed) * 0.15 + look.pulse * 0.4;
  shade(g, x, y, s * 0.17 * clamp(look.grow));
  if (look.pulse > 0.03) { g.globalCompositeOperation = 'lighter'; glow(g, x, y - s * heightOf(kind, look.level) * 0.8, s * 0.5, o.color, look.pulse * 0.8); g.globalCompositeOperation = 'source-over'; }
  g.save(); g.translate(x, y); g.rotate(look.droop * 0.75); g.scale(grow, grow * (1 - look.droop * 0.3)); if (look.droop > 0.05) g.globalAlpha *= 1 - look.droop * 0.3;
  DRAW[kind](g, s, o, sway); g.restore();
}
/** Seed sprout for hints and the first second of growth. */
export function sprout(g: G, x: number, y: number, s: number, t: number, c: Tint = PLAIN): void { const b = Math.sin(t * 3) * s * 0.01; stem(g, x, y, s * 0.12, b, s * 0.018, c('#6cbf5f')); leaf(g, x + b, y - s * 0.12, s * 0.09, s * 0.035, -0.5, c('#4b9a4a'), c('#9be07a')); leaf(g, x + b, y - s * 0.12, s * 0.09, s * 0.035, Math.PI + 0.5, c('#4b9a4a'), c('#9be07a')); }
export { alpha, leaf };
