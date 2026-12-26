/**
 * Everyone in the crypt. Each is drawn standing on (0, 0), facing left (the hero right), about 100 units tall, and twice a frame:
 * first the body, which the lantern lights, then what glows by itself.
 */
import { alpha, clamp, ease, glow, lerp, mixHex } from '../../kit/draw';
import type { EnemyKind } from './logic';

export interface Pose {
  t: number; beat: number;
  /** 1 just after a sound of its own, falling to 0; which voice. */
  call: number; lane: number;
  hurt: number; /** 0 alive .. 1 gone. */ dead: number; /** 0..1 appearing. */ rise: number; stage: number; /** 0..1 of health. */ health: number; frozen: boolean;
}
type G = CanvasRenderingContext2D;
type Draw = (g: G, p: Pose, lit: boolean) => void;
const TAU = Math.PI * 2;
const bounce = (beat: number) => Math.abs(Math.sin(beat * Math.PI)); // up between beats, down on them
const nod = (beat: number) => Math.pow(1 - (((beat % 1) + 1) % 1), 2);
const oval = (g: G, x: number, y: number, rx: number, ry = rx, a = 0) => { g.beginPath(); g.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), a, 0, TAU); g.fill(); };
const box = (g: G, x: number, y: number, w: number, h: number, r = 3) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const limb = (g: G, w: number, ...p: number[]) => { g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
const curve = (g: G, w: number, x: number, y: number, cx: number, cy: number, x2: number, y2: number) => { g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(cx, cy, x2, y2); g.stroke(); };
const vertical = (g: G, y0: number, y1: number, a: string, b: string) => { const f = g.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, a); f.addColorStop(1, b); return f; };
/** Eyes that look at the hero and blink. */
function eyes(g: G, x: number, y: number, gap: number, r: number, p: Pose, iris = '#1a1026', white = '#fff8e6'): void {
  const shut = p.hurt > 0.4 || p.dead > 0 || p.t % 3.7 < 0.12;
  for (const s of [-1, 1]) {
    if (shut) { g.strokeStyle = iris; limb(g, r * 0.4, x + s * gap - r * 0.7, y - r * 0.4, x + s * gap, y + r * 0.1, x + s * gap + r * 0.7, y - r * 0.4); continue; }
    g.fillStyle = white; oval(g, x + s * gap, y, r, r * 1.1);
    g.fillStyle = iris; oval(g, x + s * gap - r * 0.35, y + r * 0.1, r * 0.48, r * 0.6);
    g.fillStyle = '#ffffff'; oval(g, x + s * gap - r * 0.5, y - r * 0.2, r * 0.17);
  }
}

/* ---------- the hero ---------- */
export interface HeroPose { t: number; beat: number; walk: number; strike: number; /** Which hand. */ side: number; guard: number; hurt: number; cast: number; light: number; color: string; dead: number; cheer: number }
export const LANTERN = { x: 26, y: -44 };
export function hero(g: G, p: HeroPose, lit: boolean): void {
  const step = p.walk > 0 ? Math.sin(p.beat * Math.PI * 2) : 0, up = p.walk > 0 ? Math.abs(step) * 3 : -nod(p.beat) * 2.4, lean = p.strike * 0.22 - p.hurt * 0.35 + p.cast * -0.08 + p.walk * 0.05;
  g.save();
  if (p.dead) { g.translate(0, -4 * p.dead); g.rotate(-ease.out(p.dead) * 1.45); }
  g.translate(p.strike * 16 - p.hurt * 14, -up - p.cheer * Math.abs(Math.sin(p.t * 7)) * 14); g.rotate(lean);
  const lx = LANTERN.x + Math.sin(p.t * 1.7) * 1.5 - p.cast * 6, ly = LANTERN.y - p.cast * 34 - p.cheer * 26;
  if (lit) {
    if (p.light > 0.04) { glow(g, lx, ly, 15 + p.light * 10, '#ffe9a8', 0.5 + p.light * 0.5); g.fillStyle = '#fff6d6'; g.globalAlpha = clamp(p.light + 0.15); oval(g, lx, ly, 2.4, 4 + Math.sin(p.t * 13) * 0.7); g.globalAlpha = 1; }
    // Eyes in the hood.
    if (!p.dead) { g.fillStyle = '#ffeebb'; const blink = p.t % 4.1 < 0.12 || p.hurt > 0.5 ? 0.3 : 2.3; oval(g, 5, -73, 1.7, blink); oval(g, 12, -73, 1.7, blink); }
    if (p.guard > 0) { g.save(); g.translate(30, -46); g.globalAlpha = p.guard; g.strokeStyle = p.color; g.lineWidth = 3.4; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(-26, 0, 34 + i * 7 + (1 - p.guard) * 12, -1.05, 1.05); g.stroke(); g.globalAlpha *= 0.55; } g.restore(); }
    if (p.strike > 0.08) { g.globalAlpha = p.strike; g.strokeStyle = p.color; g.lineWidth = 7 * p.strike; g.beginPath(); g.arc(16, -40, 36, -1.5 + (1 - p.strike), 0.75, p.side < 0); g.stroke(); g.globalAlpha = 1; }
    g.restore(); return;
  }
  // Boots.
  g.fillStyle = '#4a3324'; box(g, -9 + step * 8, -9 - Math.max(0, step) * 4 + up, 12, 9, 3); box(g, 3 - step * 8, -9 - Math.max(0, -step) * 4 + up, 12, 9, 3);
  // Cloak, blown by its own swing.
  const sway = Math.sin(p.t * 2.1) * 3 - p.walk * 7 - p.strike * 12;
  g.fillStyle = vertical(g, -80, -4, '#7c4fd6', '#3b1f7a');
  g.beginPath(); g.moveTo(-1, -84); g.bezierCurveTo(-20, -74, -21, -34, -25 + sway, -7); g.quadraticCurveTo(-12 + sway * 0.5, -1, 0, -6); g.quadraticCurveTo(10, -2, 17, -8); g.bezierCurveTo(18, -36, 21, -60, 9, -82); g.closePath(); g.fill();
  g.fillStyle = 'rgb(255 255 255 / 0.1)'; g.beginPath(); g.moveTo(4, -56); g.quadraticCurveTo(13, -34, 14, -10); g.lineTo(5, -7); g.quadraticCurveTo(8, -34, 0, -56); g.fill();
  // Drum on the hip.
  g.save(); g.translate(8, -29); g.rotate(0.12); g.fillStyle = '#b5452f'; box(g, -11, -7, 22, 15, 3); g.fillStyle = '#ffe3b0'; oval(g, 0, -7, 11, 3.6); g.strokeStyle = '#ffd76a'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-10, -5); g.lineTo(-5, 7); g.lineTo(0, -4); g.lineTo(5, 7); g.lineTo(10, -5); g.stroke(); g.restore();
  // Hood and the dark in it.
  g.fillStyle = '#8f63e6'; g.beginPath(); g.moveTo(-15, -58); g.bezierCurveTo(-20, -84, -8, -101, 4, -98); g.bezierCurveTo(16, -95, 22, -80, 18, -60); g.quadraticCurveTo(2, -52, -15, -58); g.fill();
  g.beginPath(); g.moveTo(-6, -96); g.quadraticCurveTo(-22, -98 + sway * 0.3, -27 + sway * 0.4, -84); g.quadraticCurveTo(-16, -86, -10, -78); g.fill();
  g.fillStyle = '#120a24'; oval(g, 8, -73, 9.5, 12.5, 0.1);
  // Arms: a stick in one hand, the lantern in the other.
  g.strokeStyle = '#6a3fc0'; curve(g, 8, -4, -56, 12, -44 - p.cast * 20, lx - 2, ly - 15);
  const a = lerp(-0.9, 0.85, p.strike) - p.cheer, hx = 14 + Math.cos(a) * 9, hy = -44 + Math.sin(a) * 16;
  curve(g, 8, 2, -55, 7, -42, hx, hy);
  g.strokeStyle = '#e8c48c'; limb(g, 3.6, hx, hy, hx + Math.cos(a) * 25, hy + Math.sin(a) * 25); g.fillStyle = '#fff0cc'; oval(g, hx + Math.cos(a) * 26, hy + Math.sin(a) * 26, 3.4);
  g.fillStyle = '#f0b890'; oval(g, hx, hy, 4.2); oval(g, lx - 2, ly - 15, 4.2);
  // The lantern.
  g.strokeStyle = '#d9a441'; g.lineWidth = 2; g.beginPath(); g.arc(lx, ly - 9, 5, Math.PI, 0); g.stroke();
  g.fillStyle = '#7a5522'; box(g, lx - 7, ly - 10, 14, 4, 2); box(g, lx - 7, ly + 7, 14, 4, 2); g.fillStyle = mixHex('#3a3040', '#ffe6a0', p.light); box(g, lx - 5.5, ly - 6, 11, 13, 2);
  g.strokeStyle = '#7a5522'; g.lineWidth = 1.4; for (const x of [-5.5, 0, 5.5]) { g.beginPath(); g.moveTo(lx + x, ly - 6); g.lineTo(lx + x, ly + 7); g.stroke(); }
  g.restore();
}

/* ---------- small ones ---------- */
const slime: Draw = (g, p, lit) => {
  const sq = 1 + nod(p.beat) * 0.1 + p.call * 0.34, w = 38 * sq, h = 58 / sq * (1 - p.dead * 0.9);
  if (lit) { glow(g, 0, -h * 0.4, w * 1.5, '#5dff8f', 0.22 + p.call * 0.4); return; }
  g.fillStyle = vertical(g, -h, 0, '#8dffae', '#1f8f56'); g.globalAlpha = 0.9;
  g.beginPath(); g.moveTo(-w - 6, 0); g.bezierCurveTo(-w - 4, -h * 0.5, -w * 0.7, -h, Math.sin(p.t * 3) * 3, -h); g.bezierCurveTo(w * 0.7, -h, w + 4, -h * 0.5, w + 6, 0); g.quadraticCurveTo(0, 5, -w - 6, 0); g.fill(); g.globalAlpha = 1;
  // Somebody's bones, half digested.
  g.strokeStyle = 'rgb(240 255 225 / 0.55)'; limb(g, 4, 10, -14, 25, -22); g.fillStyle = 'rgb(240 255 225 / 0.55)'; for (const [x, y] of [[9, -16], [10, -11], [25, -25], [27, -20]]) oval(g, x, y, 2.8);
  g.fillStyle = 'rgb(255 255 255 / 0.5)'; oval(g, w * 0.32, -h * 0.76, 7, 4, 0.5); oval(g, w * 0.5, -h * 0.58, 3, 2, 0.6);
  eyes(g, -9, -h * 0.6, 10, 7.5, p, '#0d3b22');
  g.fillStyle = '#0d5a33'; oval(g, -9, -h * 0.32, 7 + p.call * 6, 2 + p.call * 10); if (p.call > 0.3) { g.fillStyle = '#ff8f9c'; oval(g, -9, -h * 0.26, 5, 4); }
  for (let i = 0; i < 2; i++) { const k = (p.t * 0.4 + i * 0.5) % 1; g.fillStyle = 'rgb(200 255 215 / ' + (0.5 * (1 - k)).toFixed(2) + ')'; oval(g, (i ? 14 : -20) + Math.sin(k * 6) * 3, -h * k * 0.8, 3); }
};
const bat: Draw = (g, p, lit) => {
  const y = -78 - bounce(p.beat) * 9 + p.dead * 70, flap = Math.sin(p.beat * TAU + 0.5) * (1 - p.dead);
  if (lit) { for (const s of [-1, 1]) if (p.hurt < 0.4 && !p.dead) glow(g, -7 + s * 8, y - 5, 9, '#ffd23f', 0.55); return; }
  for (const s of [-1, 1]) {
    g.save(); g.translate(s * 16, y - 2); g.scale(s, 1); g.rotate(-flap * 0.55 - 0.15);
    g.fillStyle = '#7a3a63'; g.beginPath(); g.moveTo(0, -5); g.quadraticCurveTo(26, -34, 56, -20); g.quadraticCurveTo(50, -6, 53, 8); g.quadraticCurveTo(42, 1, 37, 13); g.quadraticCurveTo(27, 3, 20, 14); g.quadraticCurveTo(12, 6, 0, 9); g.fill();
    g.strokeStyle = '#4c1f42'; g.lineWidth = 2; for (const [a, b] of [[53, 8], [37, 13], [20, 14]]) { g.beginPath(); g.moveTo(10, -10); g.lineTo(a, b); g.stroke(); } g.restore();
  }
  g.fillStyle = '#5a2850'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 4, y - 16); g.quadraticCurveTo(s * 16, y - 46, s * 22, y - 42); g.quadraticCurveTo(s * 24, y - 22, s * 18, y - 8); g.fill(); g.fillStyle = '#d6799c'; g.beginPath(); g.moveTo(s * 10, y - 18); g.quadraticCurveTo(s * 17, y - 36, s * 20, y - 34); g.quadraticCurveTo(s * 20, y - 20, s * 17, y - 13); g.fill(); g.fillStyle = '#5a2850'; }
  g.fillStyle = vertical(g, y - 24, y + 22, '#9a4a80', '#4c1f42'); oval(g, 0, y, 24, 23); g.fillStyle = '#c98aa8'; oval(g, -3, y + 9, 13, 11);
  eyes(g, -7, y - 5, 8, 6.8, p);
  g.fillStyle = '#2a0c22'; oval(g, -8, y + 7, 4 + p.call * 5, 1.5 + p.call * 7); g.fillStyle = '#ffffff'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-8 + s * 3 - 1.6, y + 4); g.lineTo(-8 + s * 3 + 1.6, y + 4); g.lineTo(-8 + s * 3, y + 10); g.fill(); }
};
function skull(g: G, x: number, y: number, s: number, jaw: number, tone = '#efe6cf'): void {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = tone; box(g, -11 - 2, 6 + jaw, 20, 8, 4);
  g.beginPath(); g.moveTo(-17, -4); g.bezierCurveTo(-20, -28, 18, -30, 18, -5); g.quadraticCurveTo(18, 5, 9, 7); g.lineTo(8, 11); g.lineTo(-13, 11); g.lineTo(-14, 5); g.quadraticCurveTo(-18, 2, -17, -4); g.fill();
  g.fillStyle = '#1b1220'; oval(g, -9, -3, 5.6, 6.6, 0.15); oval(g, 5, -3, 5.6, 6.6, -0.15); g.beginPath(); g.moveTo(-3, 2); g.lineTo(-6, 7); g.lineTo(0, 7); g.fill();
  g.strokeStyle = '#8f836a'; g.lineWidth = 1.2; for (const t of [-9, -5, -1, 3]) { g.beginPath(); g.moveTo(t, 8); g.lineTo(t, 11); g.moveTo(t, 7 + jaw); g.lineTo(t, 10 + jaw); g.stroke(); }
  g.restore();
}
const skeleton: Draw = (g, p, lit) => {
  const d = nod(p.beat) * 3, fall = ease.out(p.dead), hx = 0, hy = -84 + d + fall * 72;
  if (lit) { if (fall < 0.8) for (const x of [-8, 5]) glow(g, hx + x * 0.95, hy - 3, 7 + p.call * 7, '#7dffcf', 0.9); return; }
  g.strokeStyle = '#e4d9bd';
  if (fall < 0.55) {
    limb(g, 5, -6, -34 + d, -10, -18, -8, -2); limb(g, 5, 6, -34 + d, 12, -18, 10, -2); limb(g, 5, -12, -1, -5, -1); limb(g, 5, 6, -1, 13, -1);
    limb(g, 5, 0, -34 + d, 1, -68 + d); for (let i = 0; i < 4; i++) { g.lineWidth = 3.6; g.beginPath(); g.ellipse(0, -62 + d + i * 7.4, 14 - i * 1.6, 5, 0, 0.1, Math.PI - 0.1); g.stroke(); }
    limb(g, 6, -7, -34 + d, 7, -34 + d);
    // Shield arm: a pot lid. Sword arm: whoever it was, it was his leg.
    limb(g, 4.4, 10, -63 + d, 20, -50 + d, 17, -38 + d); const a = -2.5 + p.call * 1.3, ax = -19, ay = -52 + d;
    limb(g, 4.4, -10, -63 + d, ax, ay); g.strokeStyle = '#c9d3e6'; limb(g, 5, ax, ay, ax + Math.cos(a) * 42, ay + Math.sin(a) * 42); g.strokeStyle = '#a0722f'; limb(g, 6, ax - 5, ay - 6, ax + 6, ay + 2);
    g.fillStyle = '#6f7788'; oval(g, 19, -39 + d, 13, 16); g.fillStyle = '#aab4c8'; oval(g, 18, -39 + d, 10, 12.5); g.fillStyle = '#5b6273'; oval(g, 17, -39 + d, 3.4);
  } else for (let i = 0; i < 6; i++) limb(g, 5, -30 + i * 11, -3 - (i % 2) * 4, -20 + i * 11, -4 - (i % 3) * 3);
  skull(g, hx, hy, 1.02, p.call * 7 + (p.hurt > 0.3 ? 5 : 0));
  g.fillStyle = '#7d879b'; g.beginPath(); g.moveTo(-19, hy - 12); g.quadraticCurveTo(0, hy - 42, 20, hy - 12); g.quadraticCurveTo(0, hy - 18, -19, hy - 12); g.fill(); box(g, -23, hy - 15, 46, 5, 2);
};
const imp: Draw = (g, p, lit) => {
  const d = nod(p.beat) * 4, h = 66 * (1 - p.dead * 0.8) - d, f = 1 + 0.12 * Math.sin(p.t * 14) + p.call * 0.9;
  if (lit) {
    if (p.dead > 0.6) return;
    glow(g, 0, -h - 16, 40 * f, '#ff9a3d', 0.6); for (const [k, c] of [[1, '#ff7a2e'], [0.65, '#ffc24d'], [0.35, '#fff6cf']] as const) { g.fillStyle = c; g.beginPath(); g.moveTo(-9 * k, -h); g.bezierCurveTo(-14 * k, -h - 16 * f * k, -2 + Math.sin(p.t * 9) * 4, -h - 18 * f * k, Math.sin(p.t * 7) * 4, -h - 36 * f * k); g.bezierCurveTo(4, -h - 18 * f * k, 14 * k, -h - 16 * f * k, 9 * k, -h); g.fill(); }
    return;
  }
  g.strokeStyle = '#d6c3a5'; limb(g, 5, -8, -10, -10, 0, -16, 0); limb(g, 5, 8, -10, 10, 0, 5, 0);
  const a = p.call * 1.4; limb(g, 5, -16, -h * 0.55, -29, -h * 0.45 - a * 16, -34, -h * 0.55 - a * 26); limb(g, 5, 16, -h * 0.55, 27, -h * 0.35, 32, -h * 0.5 - a * 14);
  g.fillStyle = vertical(g, -h, 0, '#fff4dc', '#cdb48d'); g.beginPath(); g.roundRect(-19, -h, 38, h - 6, [12, 12, 7, 7]); g.fill();
  g.fillStyle = '#fffaf0'; for (const [x, l] of [[-19, 26], [-11, 14], [8, 20], [15, 34]]) { g.beginPath(); g.roundRect(x, -h - 1, 7, l, 4); g.fill(); }
  eyes(g, -4, -h * 0.62, 8, 6, p, '#6b1d10'); g.strokeStyle = '#7a4a2a'; limb(g, 3, -16, -h * 0.62 - 11, -7, -h * 0.62 - 7); limb(g, 3, 8, -h * 0.62 - 11, 0, -h * 0.62 - 7);
  g.fillStyle = '#6b1d10'; g.beginPath(); g.moveTo(-13, -h * 0.36); g.quadraticCurveTo(-4, -h * 0.36 + 6 + p.call * 14, 6, -h * 0.36); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-9, -h * 0.36); g.lineTo(-7, -h * 0.36 + 5); g.lineTo(-5, -h * 0.36); g.fill();
};
function spirit(g: G, p: Pose, lit: boolean, o: { tone: string; dark: string; s: number; hood?: boolean; lag: number; sing: number }): void {
  const y = -26 - Math.sin(p.t * 1.6 + o.lag) * 6 - p.dead * 60, open = o.sing;
  g.save(); g.scale(o.s, o.s); g.globalAlpha *= (1 - p.dead) * (lit ? 1 : 0.88);
  if (lit) { glow(g, 0, y - 48, 62, o.tone, 0.24 + open * 0.42); for (const s of [-1, 1]) glow(g, -5 + s * 8, y - 58, 6, '#eaffff', 0.7); g.restore(); return; }
  g.fillStyle = vertical(g, y - 88, y + 22, o.tone, alpha(o.dark, 0.35));
  g.beginPath(); g.moveTo(-26, y + 8); g.bezierCurveTo(-32, y - 50, -24, y - 88, 0, y - 88); g.bezierCurveTo(24, y - 88, 32, y - 50, 27, y + 8);
  for (let i = 0; i < 4; i++) { const x = 27 - (i + 1) * 13.2, w = Math.sin(p.t * 3 + i * 1.4 + o.lag) * 5; g.quadraticCurveTo(x + 10, y + 24 + w, x, y + 7 - w * 0.4); } g.fill();
  if (o.hood) { g.fillStyle = o.dark; g.beginPath(); g.moveTo(-25, y - 30); g.bezierCurveTo(-34, y - 80, -12, y - 104, 2, y - 100); g.bezierCurveTo(28, y - 98, 32, y - 60, 26, y - 30); g.bezierCurveTo(24, y - 60, 14, y - 80, -3, y - 80); g.bezierCurveTo(-18, y - 80, -22, y - 58, -25, y - 30); g.fill(); }
  g.strokeStyle = o.tone; const r = open * 18; curve(g, 8, -20, y - 34, -36, y - 28 - r, -42, y - 40 - r); curve(g, 8, 20, y - 34, 36, y - 26 - r, 44, y - 36 - r);
  g.fillStyle = '#172038'; for (const s of [-1, 1]) oval(g, -5 + s * 8, y - 58, 4, p.hurt > 0.4 ? 1.5 : 6); oval(g, -5, y - 40, 4 + open * 4, 3 + open * 12);
  g.fillStyle = 'rgb(255 160 190 / 0.4)'; for (const s of [-1, 1]) oval(g, -5 + s * 14, y - 48, 4, 2.6);
  g.restore();
}
const ghost: Draw = (g, p, lit) => spirit(g, p, lit, { tone: '#bfe9ff', dark: '#3b6ea5', s: 1.12, lag: 0, sing: p.call });
const mimic: Draw = (g, p, lit) => {
  const open = 0.16 + p.call * 0.75 + nod(p.beat) * 0.1 + p.dead * 0.6, hop = p.call * 9;
  g.save(); g.translate(0, -hop);
  if (lit) { glow(g, -4, -36, 40, '#ff4d8d', 0.2 + p.call * 0.4); g.save(); g.translate(30, -38); g.rotate(open); for (const x of [-44, -24]) glow(g, x, -10, 8, '#ffe14d', p.hurt > 0.4 || p.dead ? 0 : 0.9); g.restore(); g.restore(); return; }
  g.fillStyle = '#3a0d22'; box(g, -34, -48, 66, 26, 4);
  g.fillStyle = '#ff5c8a'; g.beginPath(); g.moveTo(-8, -36); g.bezierCurveTo(-32, -44, -46, -24 + Math.sin(p.t * 4) * 5, -52, -14 + p.call * -16); g.quadraticCurveTo(-46, -4, -38, -16); g.bezierCurveTo(-32, -24, -14, -20, 4, -26); g.fill();
  g.fillStyle = vertical(g, -36, 0, '#a8622b', '#5e3114'); box(g, -36, -36, 72, 36, 5); g.fillStyle = '#ffc94d'; box(g, -36, -36, 8, 36, 2); box(g, 28, -36, 8, 36, 2); box(g, -8, -36, 16, 13, 3); g.fillStyle = '#3a1d0a'; oval(g, 0, -30, 2.6);
  g.fillStyle = '#fffbe8'; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(-34 + i * 10, -36); g.lineTo(-29.5 + i * 10, -46); g.lineTo(-25 + i * 10, -36); g.fill(); }
  g.save(); g.translate(34, -38); g.rotate(open); g.fillStyle = vertical(g, -30, 0, '#c67a38', '#8a4a1c'); g.beginPath(); g.moveTo(-70, 0); g.bezierCurveTo(-70, -30, 0, -30, 0, 0); g.fill(); g.fillStyle = '#ffc94d'; box(g, -70, -5, 70, 5, 2); g.beginPath(); g.moveTo(-40, -4); g.lineTo(-40, -23); g.lineTo(-30, -23); g.lineTo(-30, -4); g.fill();
  g.fillStyle = '#fffbe8'; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(-69 + i * 10, 0); g.lineTo(-64.5 + i * 10, 9); g.lineTo(-60 + i * 10, 0); g.fill(); } eyes(g, -38, -11, 10, 5.4, p, '#a01030'); g.restore();
  g.restore();
};
const gargoyle: Draw = (g, p, lit) => {
  const d = nod(p.beat) * 3, slam = p.call, y = -58 + d;
  if (lit) { if (!p.dead) for (const s of [-1, 1]) glow(g, -10 + s * 7, y - 16, 8 + slam * 5, '#ff7a3d', 0.85); return; }
  g.globalAlpha = 1 - p.dead * 0.5;
  for (const s of [-1, 1]) { g.save(); g.translate(s * 16, y); g.scale(s, 1); g.rotate(-0.15 - slam * 0.45 + Math.sin(p.t * 1.4) * 0.04); g.fillStyle = '#5c6478'; g.beginPath(); g.moveTo(0, 4); g.quadraticCurveTo(12, -46, 44, -52); g.quadraticCurveTo(38, -34, 47, -22); g.quadraticCurveTo(34, -18, 36, -4); g.quadraticCurveTo(22, -6, 14, 14); g.fill(); g.strokeStyle = '#8b94aa'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(2, 2); g.quadraticCurveTo(14, -40, 44, -52); g.stroke(); g.restore(); }
  g.fillStyle = vertical(g, y - 24, 0, '#a3acc2', '#4c5366'); g.beginPath(); g.moveTo(-30, 0); g.bezierCurveTo(-40, -36, -26, -66, 0, -66 + d); g.bezierCurveTo(26, -66, 40, -36, 30, 0); g.fill();
  g.strokeStyle = 'rgb(20 20 40 / 0.35)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(8, -50); g.lineTo(14, -38); g.lineTo(9, -28); g.moveTo(-18, -26); g.lineTo(-12, -16); g.stroke();
  g.strokeStyle = '#8b94aa'; for (const s of [-1, 1]) { const up = (s < 0) === (p.lane < 2) ? slam : 0; limb(g, 14, s * 27, -46, s * 40, -30 - up * 30, s * 35, -6 - up * 44 * (1 - slam * 0.4)); g.fillStyle = '#b8c0d4'; oval(g, s * 35, -7 - up * 44 * (1 - slam * 0.4), 11, 9); }
  g.fillStyle = '#b4bdd2'; oval(g, -8, y - 13, 23, 19); g.fillStyle = '#7b849b'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-8 + s * 12, y - 28); g.quadraticCurveTo(-8 + s * 24, y - 42, -8 + s * 17, y - 50); g.quadraticCurveTo(-8 + s * 12, y - 40, -8 + s * 3, y - 31); g.fill(); }
  g.fillStyle = '#20222f'; for (const s of [-1, 1]) oval(g, -10 + s * 7, y - 16, 4.6, p.hurt > 0.4 ? 1.2 : 4); g.strokeStyle = '#5c6478'; limb(g, 4, -25, y - 25, -12, y - 20, 4, y - 25); g.fillStyle = '#20222f'; box(g, -20, y - 6, 20, 3 + slam * 7, 2); g.fillStyle = '#f2f4fb'; for (const x of [-18, -4]) { g.beginPath(); g.moveTo(x, y - 4 + slam * 7); g.lineTo(x + 2, y - 11 + slam * 7); g.lineTo(x + 4, y - 4 + slam * 7); g.fill(); }
  g.globalAlpha = 1;
};
/** Pendulum axes. Their swing keeps time: lowest on every beat. */
const blades: Draw = (g, p, lit) => {
  for (let i = 0; i < 3; i++) {
    const a = Math.cos((p.beat + i * 0.5) * Math.PI) * 0.75 * (1 - p.dead), x = -46 + i * 46;
    g.save(); g.translate(x, -260); g.rotate(a);
    if (lit) { g.strokeStyle = 'rgb(210 240 255 / 0.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-46, 170); g.quadraticCurveTo(-44, 222, 0, 238); g.quadraticCurveTo(44, 222, 46, 170); g.stroke(); if (p.call > 0) glow(g, 0, 224, 34, '#7fe9ff', p.call * 0.8); g.restore(); continue; }
    g.fillStyle = '#6b4a2c'; box(g, -3.5, 0, 7, 200, 3); g.fillStyle = '#3c4152'; box(g, -8, 176, 16, 30, 4); g.fillStyle = '#d9a441'; box(g, -9, 172, 18, 6, 2);
    g.fillStyle = vertical(g, 176, 236, '#8f9bb3', '#eef4ff'); g.beginPath(); g.moveTo(-5, 188); g.quadraticCurveTo(-26, 192, -46, 170); g.quadraticCurveTo(-44, 222, 0, 238); g.quadraticCurveTo(44, 222, 46, 170); g.quadraticCurveTo(26, 192, 5, 188); g.closePath(); g.fill();
    g.fillStyle = '#6f7b95'; g.beginPath(); g.moveTo(-5, 192); g.quadraticCurveTo(-20, 196, -33, 190); g.quadraticCurveTo(-24, 212, 0, 221); g.quadraticCurveTo(24, 212, 33, 190); g.quadraticCurveTo(20, 196, 5, 192); g.fill(); g.restore();
    g.fillStyle = '#c3cede'; g.beginPath(); g.moveTo(-7, 188); g.quadraticCurveTo(-26, 186, -35, 200); g.arc(0, 196, 35, Math.PI - 0.12, 0.12, true); g.quadraticCurveTo(26, 186, 7, 188); g.fill(); g.fillStyle = '#8894aa'; g.beginPath(); g.moveTo(-7, 192); g.quadraticCurveTo(-20, 192, -27, 202); g.quadraticCurveTo(0, 220, 27, 202); g.quadraticCurveTo(20, 192, 7, 192); g.fill(); g.restore();
  }
};

/* ---------- the bosses ---------- */
const doorkeeper: Draw = (g, p, lit) => {
  const open = p.call * 20 + p.dead * 62, gaze = 0.6 + 0.4 * Math.sin(p.t * 2), shut = p.hurt > 0.5;
  if (lit) {
    for (const s of [-1, 1]) if (!shut) { glow(g, s * 33 - 4, -148, 30 + p.call * 14, '#3ddc97', (0.55 + gaze * 0.3) * (1 - p.dead)); g.fillStyle = '#d9fff0'; g.globalAlpha = 1 - p.dead; oval(g, s * 33 - 8, -148, 5, 7); g.globalAlpha = 1; }
    if (p.dead > 0.1) glow(g, 0, -55, 130 * p.dead, '#fff1c2', 0.85); else glow(g, 0, -58, 24 + open * 1.6, '#3ddc97', p.call * 0.7);
    return;
  }
  g.fillStyle = vertical(g, -240, 0, '#8d94a8', '#474c60'); g.beginPath(); g.moveTo(-98, 0); g.lineTo(-98, -150); g.bezierCurveTo(-96, -218, -50, -244, 0, -244); g.bezierCurveTo(50, -244, 96, -218, 98, -150); g.lineTo(98, 0); g.fill();
  g.strokeStyle = 'rgb(20 18 40 / 0.35)'; g.lineWidth = 2; for (let i = 0; i < 6; i++) { const y = -34 - i * 34; g.beginPath(); g.moveTo(-96, y); g.lineTo(-68, y); g.moveTo(68, y); g.lineTo(96, y); g.stroke(); }
  g.fillStyle = '#a7aec2'; g.beginPath(); g.moveTo(-72, -160); g.quadraticCurveTo(-34, -190, -8, -164); g.lineTo(-8, -156); g.quadraticCurveTo(-36, -174, -70, -148); g.fill(); g.beginPath(); g.moveTo(72, -160); g.quadraticCurveTo(34, -190, 8, -164); g.lineTo(8, -156); g.quadraticCurveTo(36, -174, 70, -148); g.fill();
  g.fillStyle = '#171a28'; for (const s of [-1, 1]) oval(g, s * 33, -146, 19, shut ? 3 : 14);
  g.fillStyle = '#969db3'; g.beginPath(); g.moveTo(-9, -160); g.quadraticCurveTo(-20, -112, -24, -104); g.quadraticCurveTo(0, -92, 24, -104); g.quadraticCurveTo(20, -112, 9, -160); g.fill();
  // Moss for a beard, a door for a mouth.
  g.fillStyle = '#4f7a4a'; for (let i = 0; i < 9; i++) { const x = -64 + i * 16; g.beginPath(); g.moveTo(x - 10, -86); g.quadraticCurveTo(x + Math.sin(p.t + i) * 3, -50 + Math.sin(i * 2.4) * 16, x + 10, -86); g.fill(); }
  g.fillStyle = '#0c0a16'; g.beginPath(); g.roundRect(-44, -84, 88, 84, [36, 36, 0, 0]); g.fill();
  g.save(); g.beginPath(); g.roundRect(-44, -84, 88, 84, [36, 36, 0, 0]); g.clip(); for (const s of [-1, 1]) { g.save(); g.translate(s * open * 0.62, 0); g.fillStyle = vertical(g, -84, 0, '#8a5a30', '#53321a'); g.fillRect(s < 0 ? -44 : 0, -84, 44, 84); g.strokeStyle = '#3a210f'; g.lineWidth = 2; for (const x of [11, 22, 33]) { g.beginPath(); g.moveTo(s * x, -84); g.lineTo(s * x, 0); g.stroke(); } g.fillStyle = '#2b2d3a'; g.fillRect(s < 0 ? -44 : 0, -62, 44, 7); g.fillRect(s < 0 ? -44 : 0, -24, 44, 7); g.strokeStyle = '#ffc94d'; g.lineWidth = 3; g.beginPath(); g.arc(s * 9, -40, 6, 0, TAU); g.stroke(); g.restore(); } g.restore();
  g.strokeStyle = '#12101f'; g.lineWidth = 3; if (p.health < 0.7) { g.beginPath(); g.moveTo(52, -226); g.lineTo(40, -198); g.lineTo(54, -186); g.lineTo(46, -168); g.stroke(); } if (p.health < 0.4) { g.beginPath(); g.moveTo(-60, -214); g.lineTo(-44, -196); g.lineTo(-58, -180); g.moveTo(-82, -110); g.lineTo(-68, -96); g.lineTo(-76, -80); g.stroke(); }
};
const rattlebones: Draw = (g, p, lit) => {
  const groove = nod(p.beat), y = -34 + groove * 5, fall = ease.out(p.dead), hy = y - 118 + fall * 110, mad = p.stage;
  const hits = (lanes: number[]) => (lanes.includes(p.lane) ? p.call : 0), left = hits([0, 2]), right = hits([1, 3]);
  if (lit) {
    if (fall < 0.9) for (const x of [-15, 9]) glow(g, x, hy - 4, 15 + p.call * 14, mad > 1 ? '#ff4d6d' : '#3ddc97', 0.95);
    if (mad > 0 && !p.dead) for (let i = 0; i < 5; i++) { const k = (p.t * 0.9 + i / 5) % 1; glow(g, -30 + i * 16, hy - 38 - k * 34, 9 * (1 - k), mad > 1 ? '#ff6b4d' : '#6bffc4', 0.6); }
    glow(g, 0, -40, 50, '#c79bff', p.call * 0.5); return;
  }
  const bone = '#efe6cf', dim = '#c2b594';
  // A throne of coffin wood, then legs around the kit.
  g.fillStyle = '#4a2f3c'; box(g, 28, -96, 20, 96, 4); box(g, -8, -34, 54, 34, 4); g.strokeStyle = dim; limb(g, 10, 6, y - 6, -30, y - 8, -46, -2); limb(g, 10, 14, y - 6, 34, y - 4, 44, -2);
  if (fall < 0.6) {
    g.strokeStyle = bone; limb(g, 9, 4, y - 6, 2, y - 82); for (let i = 0; i < 6; i++) { g.lineWidth = 6.4; g.strokeStyle = i % 2 ? dim : bone; g.beginPath(); g.ellipse(0, y - 76 + i * 11, 33 - i * 2.6, 9, 0, -0.1, Math.PI + 0.1); g.stroke(); }
    g.fillStyle = '#5b2038'; g.beginPath(); g.moveTo(-34, y - 86); g.quadraticCurveTo(0, y - 98, 34, y - 86); g.lineTo(28, y - 72); g.quadraticCurveTo(0, y - 82, -28, y - 72); g.fill();
  }
  // The kit: skulls and a barrel.
  g.fillStyle = vertical(g, -56, 0, '#a34a5e', '#4f1c33'); oval(g, -24, -27, 31, 28); g.fillStyle = '#efe0bd'; oval(g, -27, -27, 24 * (1 + hits([0]) * 0.08), 23); g.fillStyle = '#7c2f48'; g.font = '900 24px ui-rounded, system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('☠', -27, -26);
  for (const [x, yy, r, l] of [[-70, -56, 17, 1], [28, -62, 15, 3]]) { g.strokeStyle = '#6d5a49'; limb(g, 4, x, yy, x + 3, 0); g.fillStyle = '#8b3b52'; box(g, x - r, yy - 4, r * 2, 16, 4); g.fillStyle = '#f5ead0'; oval(g, x, yy - 4 + hits([l]) * 3, r, 5.4); }
  g.strokeStyle = '#6d5a49'; limb(g, 3, -96, -2, -92, -92); g.save(); g.translate(-92, -92); g.rotate(-0.16 + hits([2]) * Math.sin(p.t * 40) * 0.25); g.fillStyle = '#e2b13c'; oval(g, 0, 0, 24, 4); g.restore();
  // Arms with thigh bones.
  if (fall < 0.6) {
    const arm = (sx: number, tx: number, ty: number, k: number) => { const yy = lerp(ty - 46 - Math.sin(p.beat * Math.PI + sx) * 6, ty - 6, ease.out(Math.min(1, k * 1.6))), ex = (sx + tx) / 2 + (sx < 0 ? -16 : 18); g.strokeStyle = bone; limb(g, 8, sx, y - 84, ex, (y - 84 + yy) / 2 + 16, tx + (sx < 0 ? 16 : -4), yy - 18); g.strokeStyle = '#fff7e2'; limb(g, 6, tx + (sx < 0 ? 20 : -2), yy - 24, tx, yy); g.fillStyle = '#fff7e2'; oval(g, tx - 2, yy - 1, 5); oval(g, tx + 3, yy + 2, 5); };
    arm(-28, p.lane === 2 ? -92 : -36, p.lane === 2 ? -92 : -56, left); arm(28, p.lane === 3 ? 28 : -64, p.lane === 3 ? -62 : -58, right);
  }
  g.save(); g.translate(0, 0); skull(g, 0, hy, 1.75, p.call * 6 + (p.hurt > 0.3 ? 6 : 0) + groove * 2, bone);
  g.translate(4, hy - 32); g.rotate(-0.16 + groove * 0.06); g.fillStyle = '#241426'; box(g, -31, -5, 62, 8, 4); box(g, -20, -44, 40, 42, 4); g.fillStyle = mad > 1 ? '#ff4d6d' : '#3ddc97'; g.fillRect(-20, -14, 40, 8); g.fillStyle = '#ffd76a'; g.beginPath(); g.moveTo(14, -14); g.quadraticCurveTo(30, -44, 40, -40); g.quadraticCurveTo(32, -22, 18, -8); g.fill(); g.restore();
};
const VOICES = [{ x: -52, s: 1.25, tone: '#ffc4e6', dark: '#7a2f66' }, { x: 6, s: 1.6, tone: '#c5d8ff', dark: '#33457f' }, { x: 66, s: 1.12, tone: '#c4ffe4', dark: '#256a56' }];
/** Low notes for the one on the right, high ones for the one on the left. */
export const voiceOf = (lane: number, stage: number): number => { const v = lane >= 8 ? 0 : lane >= 6 ? 1 : 2; return stage >= 2 ? 1 : stage === 1 && v === 2 ? 1 : v; };
const choir: Draw = (g, p, lit) => {
  const singer = voiceOf(p.lane, p.stage), order = [0, 2, 1];
  for (const i of order) {
    const v = VOICES[i], gone = i === 2 ? clamp(p.stage) : i === 0 ? clamp(p.stage - 1) : 0;
    if (gone >= 1) continue;
    g.save(); g.translate(v.x * (p.stage >= 2 ? 0.3 : 1), -8 - (i === 1 ? 12 : 0)); spirit(g, { ...p, t: p.t + i * 1.3 }, lit, { tone: p.stage >= 2 ? '#ff9fc0' : v.tone, dark: v.dark, s: v.s, hood: true, lag: i * 2.1, sing: singer === i ? p.call : 0.12 * nod(p.beat) });
    // Hymn book, or the last candle.
    const y = -30 * v.s - Math.sin(p.t * 1.6 + i * 2.1) * 6 * v.s; if (!lit && !p.dead) { g.fillStyle = '#7a3b2c'; box(g, -32 * v.s, y - 6, 26 * v.s, 16 * v.s, 2); g.fillStyle = '#fff3d6'; box(g, -30 * v.s, y - 9, 11 * v.s, 15 * v.s, 1); box(g, -18 * v.s, y - 9, 11 * v.s, 15 * v.s, 1); }
    g.restore();
  }
};
const king: Draw = (g, p, lit) => {
  const groove = nod(p.beat), mad = p.stage, pipes = 9, breath = p.call, fall = p.dead;
  if (lit) {
    for (let i = 0; i < pipes; i++) { const x = -116 + i * 29, h = 150 + Math.abs(i - 4) * 20, on = ((p.lane + i) % 4 === 0 || (p.lane > 3 && p.lane - 4 === i)) ? breath : 0; if (on > 0.05 && !fall) { for (const [k, c] of [[1, '#ff7a2e'], [0.6, '#ffd35c'], [0.3, '#fffbe0']] as const) { g.fillStyle = c; g.globalAlpha = on; g.beginPath(); g.moveTo(x - 9 * k, -h - 34); g.quadraticCurveTo(x - 12 * k, -h - 34 - 34 * on * k, x + Math.sin(p.t * 20) * 4, -h - 34 - 70 * on * k); g.quadraticCurveTo(x + 12 * k, -h - 34 - 34 * on * k, x + 9 * k, -h - 34); g.fill(); } g.globalAlpha = 1; glow(g, x, -h - 60, 50, '#ff8f3d', on * 0.8); } }
    for (const s of [-1, 1]) glow(g, -6 + s * 11, -119 + groove * 4 + fall * 60, 12 + breath * 9, mad > 1 ? '#ff3d5e' : '#ffd23f', 0.95 * (1 - fall)); return;
  }
  // The instrument.
  for (let i = 0; i < pipes; i++) { const x = -116 + i * 29, h = 150 + Math.abs(i - 4) * 20, shake = ((p.lane + i) % 4 === 0 ? breath : 0) * Math.sin(p.t * 60) * 2, f = g.createLinearGradient(x - 12, 0, x + 12, 0); f.addColorStop(0, '#6b4a1e'); f.addColorStop(0.35, '#ffdf8f'); f.addColorStop(0.6, '#d69c3a'); f.addColorStop(1, '#5a3a14'); g.fillStyle = f; g.fillRect(x - 11 + shake, -h - 34, 22, h); g.beginPath(); g.moveTo(x - 11, -34 - 20); g.lineTo(x + 11, -34 - 20); g.lineTo(x + 4, -30); g.lineTo(x - 4, -30); g.fill(); g.fillStyle = '#1c0f0a'; g.beginPath(); g.moveTo(x - 7, -62); g.lineTo(x + 7, -62); g.lineTo(x, -76); g.fill(); g.fillStyle = '#2a1710'; oval(g, x + shake, -h - 34, 11, 3.6); }
  g.fillStyle = vertical(g, -56, 0, '#6b2135', '#2c0d1c'); box(g, -134, -46, 268, 46, 6); g.fillStyle = '#d8a647'; g.fillRect(-134, -46, 268, 4);
  // His robe, shoulders and hands.
  const y = groove * 4 + fall * 60;
  g.fillStyle = vertical(g, -110, 0, '#b52545', '#4d0b26'); g.beginPath(); g.moveTo(-58, 0); g.bezierCurveTo(-66, -50 + y, -48, -96 + y, -6, -100 + y); g.bezierCurveTo(44, -96 + y, 62, -50 + y, 56, 0); g.fill();
  g.fillStyle = '#fff4e2'; g.beginPath(); g.moveTo(-46, -84 + y); g.quadraticCurveTo(-4, -62 + y, 42, -84 + y); g.quadraticCurveTo(38, -104 + y, -4, -102 + y); g.quadraticCurveTo(-42, -104 + y, -46, -84 + y); g.fill(); g.fillStyle = '#33222e'; for (let i = 0; i < 6; i++) oval(g, -34 + i * 13, -82 + y + Math.abs(i - 2.5) * -2.4, 1.8, 3);
  g.fillStyle = '#e8dcc6'; box(g, -52, -30, 104, 12, 2); g.fillStyle = '#1c1420'; for (let i = 0; i < 13; i++) if (i % 7 !== 2 && i % 7 !== 6) g.fillRect(-48 + i * 8, -30, 4.4, 7);
  g.strokeStyle = '#c02c4d'; const l = p.lane % 2 ? breath : 0, r = p.lane % 2 ? 0 : breath; limb(g, 16, -40, -74 + y, -58, -56 - l * 26 + y, -34, -38 - l * 40); limb(g, 16, 38, -74 + y, 56, -56 - r * 26 + y, 30, -38 - r * 40); g.strokeStyle = '#efe6cf'; for (const [x, k] of [[-34, l], [30, r]]) for (let f = -2; f <= 2; f++) limb(g, 3, x, -37 - k * 40, x + f * 5, -27 - k * 44 - Math.abs(f));
  g.save(); g.translate(0, y); skull(g, -2, -116, 1.55, p.call * 7 + (p.hurt > 0.3 ? 6 : 0), '#f3ead6');
  g.fillStyle = '#efe6e2'; g.beginPath(); g.moveTo(-28, -112); g.quadraticCurveTo(-36, -86, -24, -74); g.quadraticCurveTo(-22, -96, -22, -110); g.moveTo(26, -112); g.quadraticCurveTo(36, -86, 24, -74); g.quadraticCurveTo(22, -96, 22, -110); g.fill();
  g.save(); g.translate(-2, -140); g.rotate(-0.05 + groove * 0.04); g.fillStyle = vertical(g, -34, 4, '#ffe58a', '#d08a1e'); g.beginPath(); g.moveTo(-28, 4); for (let i = 0; i < 5; i++) { g.lineTo(-30 + i * 15, -26 - (i % 2 ? 0 : 0) - (i === 2 ? 10 : 0)); g.lineTo(-22.5 + i * 15 + (i === 4 ? -8 : 0), i === 4 ? 4 : -8); } g.closePath(); g.fill(); g.fillStyle = mad > 0 ? '#ff3d5e' : '#7cf0ff'; for (const x of [-15, 0, 15]) oval(g, x, -2, 3.4); g.restore(); g.restore();
};
export const ENEMIES: Record<EnemyKind, { draw: Draw; name: string; /** Height in units, for the health bar and the shadow. */ tall: number; scale: number; does: string }> = {
  slime: { draw: slime, name: 'Glop', tall: 70, scale: 1.15, does: 'gurgles' }, bat: { draw: bat, name: 'Flit', tall: 128, scale: 1.1, does: 'chirps' },
  skeleton: { draw: skeleton, name: 'Clatter', tall: 118, scale: 1.12, does: 'rattles' }, imp: { draw: imp, name: 'Wick', tall: 112, scale: 1.12, does: 'crackles' },
  ghost: { draw: ghost, name: 'Sighing Sue', tall: 136, scale: 1.05, does: 'sings' }, mimic: { draw: mimic, name: 'Not a Chest', tall: 78, scale: 1.4, does: 'chomps' },
  gargoyle: { draw: gargoyle, name: 'Grumble', tall: 112, scale: 1.35, does: 'pounds' }, blades: { draw: blades, name: 'The Swinging Axes', tall: 200, scale: 1, does: 'swish' },
  doorkeeper: { draw: doorkeeper, name: 'The Doorkeeper', tall: 246, scale: 1, does: 'knocks' }, rattlebones: { draw: rattlebones, name: 'Rattlebones', tall: 214, scale: 1.12, does: 'drums on his ribs' },
  choir: { draw: choir, name: 'The Choir', tall: 196, scale: 1.1, does: 'sings' }, king: { draw: king, name: 'The Organ King', tall: 264, scale: 1.02, does: 'pulls out all the stops' },
};

/** Mortimer, a mole with a shop. */
export function merchant(g: G, t: number, beat: number, sold: number, lit: boolean): void {
  const d = nod(beat) * 2.5, wave = sold * Math.sin(t * 14) * 0.4;
  if (lit) { glow(g, 58, -128, 44, '#ffcf6b', 0.8); g.fillStyle = '#fff3c4'; oval(g, 58, -126, 4, 6); return; }
  g.fillStyle = '#6b4023'; g.fillRect(-78, -150, 7, 150); g.fillRect(74, -150, 7, 150);
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#fff0d4' : '#2f9e77'; g.beginPath(); g.moveTo(-90 + i * 23, -166); g.lineTo(-67 + i * 23, -166); g.lineTo(-67 + i * 23, -142); g.arc(-78.5 + i * 23, -142, 11.5, 0, Math.PI); g.fill(); }
  g.fillStyle = '#4b3a4a'; oval(g, 0, -62 + d, 36, 44); g.fillStyle = '#5d4a5c'; oval(g, -2, -96 + d, 27, 24); g.fillStyle = '#2f9e77'; g.beginPath(); g.moveTo(-32, -66 + d); g.quadraticCurveTo(0, -54 + d, 32, -66 + d); g.lineTo(30, -40); g.lineTo(-30, -40); g.fill();
  g.fillStyle = '#ff9fb0'; oval(g, -27, -92 + d, 7.5, 6); g.strokeStyle = '#cbb9c9'; for (const s of [-1, 0, 1]) limb(g, 1, -22, -89 + d, -40, -86 + d + s * 6); g.fillStyle = '#fff'; g.globalAlpha = 0.9; oval(g, -13, -101 + d, 9); oval(g, 8, -101 + d, 9); g.globalAlpha = 1; g.strokeStyle = '#ffd76a'; g.lineWidth = 2.6; for (const x of [-13, 8]) { g.beginPath(); g.arc(x, -101 + d, 9, 0, TAU); g.stroke(); } g.fillStyle = '#1b1020'; oval(g, -15, -100 + d, 2.4); oval(g, 6, -100 + d, 2.4);
  g.save(); g.translate(30, -66 + d); g.rotate(-1.1 + wave); g.fillStyle = '#5d4a5c'; box(g, 0, -7, 36, 14, 7); g.fillStyle = '#ffb3c0'; oval(g, 38, 0, 9, 8); g.restore();
  g.fillStyle = vertical(g, -44, 0, '#9a6233', '#5a351a'); box(g, -88, -44, 176, 44, 4); g.fillStyle = '#c58a4d'; box(g, -92, -50, 184, 9, 3);
  g.strokeStyle = '#8a6a3a'; limb(g, 2, 58, -150, 58, -136); g.fillStyle = '#8a5a1e'; box(g, 51, -137, 14, 4, 2); box(g, 51, -119, 14, 4, 2); g.fillStyle = '#ffe9a0'; box(g, 53, -133, 10, 14, 2);
}
/** A chest worth opening; open 0..1. */
export function chest(g: G, open: number, lit: boolean): void {
  if (lit) { glow(g, 0, -34, 30 + open * 70, '#ffe08a', 0.35 + open * 0.6); return; }
  g.fillStyle = '#2a1206'; box(g, -38, -52, 76, 26, 4); g.fillStyle = vertical(g, -40, 0, '#b56a2c', '#653612'); box(g, -42, -40, 84, 40, 5); g.fillStyle = '#ffcf5a'; box(g, -42, -40, 9, 40, 2); box(g, 33, -40, 9, 40, 2); box(g, -9, -42, 18, 16, 3);
  g.save(); g.translate(40, -42); g.rotate(open * 1.5); g.fillStyle = vertical(g, -32, 0, '#d88940', '#94501f'); g.beginPath(); g.moveTo(-82, 0); g.bezierCurveTo(-82, -34, 0, -34, 0, 0); g.fill(); g.fillStyle = '#ffcf5a'; box(g, -82, -5, 82, 5, 2); g.restore();
}
/** A stone harp that knows one tune. */
export function shrine(g: G, t: number, color: string, power: number, lit: boolean): void {
  const strings = 8;
  if (lit) { glow(g, 0, -92, 80, color, 0.2 + power * 0.55); for (let i = 0; i < strings; i++) { g.strokeStyle = alpha(color, 0.35 + 0.65 * (power * strings > i ? 1 : 0)); g.lineWidth = 1.8; g.beginPath(); const x = -30 + i * 8.6; g.moveTo(x, -140 + i * 7); g.quadraticCurveTo(x + Math.sin(t * 30 + i) * 2.4 * (power * strings > i ? 1 : 0), -88, x, -36); g.stroke(); } return; }
  g.fillStyle = vertical(g, -30, 0, '#9d96b5', '#514b6b'); box(g, -52, -16, 104, 16, 3); box(g, -40, -34, 80, 20, 3);
  g.strokeStyle = '#b7b0cc'; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.moveTo(-36, -36); g.bezierCurveTo(-46, -92, -46, -130, -34, -148); g.bezierCurveTo(-14, -164, 4, -126, 38, -96); g.bezierCurveTo(40, -74, 24, -54, 12, -36); g.stroke(); g.strokeStyle = '#7d7698'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#cfc8e2'; oval(g, -34, -148, 10); 
}
