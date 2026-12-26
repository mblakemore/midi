/** The places critters live in. The still part of each scene is painted once into its own canvas; only light, weather and grass move. */
import { makeRng } from '../../../music/rng';
import { alpha, glow, lerp, mixHex } from '../../kit/draw';
import { blob, ink, INK } from './art';

type G = CanvasRenderingContext2D;
export interface Spot { x: number; y: number; s: number }
export interface Board { holes: Spot[]; horizon: number; carrots: Spot[]; s: number; cx: number; baron: Spot }
export interface Look { sky: [string, string, string]; hills: [string, string]; ground: [string, string]; blade: string; soil: string; light: string; kind: 'meadow' | 'mud' | 'candy' | 'disco' | 'cave' | 'stage' }

export const LOOKS: Record<string, Look> = {
  meadow: { sky: ['#120d38', '#3a2a78', '#7a4a9c'], hills: ['#23406b', '#22594f'], ground: ['#2f7a4a', '#173f35'], blade: '#a3e635', soil: '#46305c', light: '#fff2b8', kind: 'meadow' },
  mud: { sky: ['#10202f', '#1f4a57', '#4d7f78'], hills: ['#23434f', '#3a4a3c'], ground: ['#6f5a3c', '#33291f'], blade: '#b8a04c', soil: '#2f2130', light: '#bfe8ff', kind: 'mud' },
  tickle: { sky: ['#4b1d6b', '#c2458f', '#ffa07a'], hills: ['#8a3a93', '#b04a8c'], ground: ['#e0669c', '#6e2a63'], blade: '#ffc2dd', soil: '#5a2457', light: '#ffe0a8', kind: 'candy' },
  disco: { sky: ['#0b0626', '#250b4d', '#4a1470'], hills: ['#2b0f56', '#3a1268'], ground: ['#33146b', '#140a33'], blade: '#ff2e93', soil: '#1c0f3d', light: '#22d3ee', kind: 'disco' },
  tunnels: { sky: ['#0d1026', '#1c2340', '#2c3150'], hills: ['#262b47', '#323452'], ground: ['#4a4060', '#1a1730'], blade: '#7c83ff', soil: '#241c3a', light: '#ffc46b', kind: 'cave' },
  toot: { sky: ['#1a0512', '#3d0a22', '#5e1130'], hills: ['#4a0d28', '#5a1030'], ground: ['#9a5a34', '#3d1d1a'], blade: '#ffd23f', soil: '#2c1420', light: '#fff0c2', kind: 'stage' },
  party: { sky: ['#0f1440', '#3b2a8c', '#c2557f'], hills: ['#2c3a80', '#2c5a62'], ground: ['#37845a', '#18403c'], blade: '#ffe45c', soil: '#46305c', light: '#ffe0a8', kind: 'meadow' },
  endless: { sky: ['#070a26', '#171f55', '#33407e'], hills: ['#1c2c58', '#1b3f4c'], ground: ['#256049', '#10302f'], blade: '#7ee081', soil: '#3a2a55', light: '#e6f0ff', kind: 'meadow' },
};
/** One colour per row of pads, front to back. The pad map uses the same ones. */
export const ROWS = ['#fb7185', '#ffb03a', '#a3e635', '#4cc9f0'];

export function layout(w: number, h: number, safe: { x: number; y: number; w: number; h: number }, tall: boolean): Board {
  const back = safe.y + safe.h * (tall ? 0.5 : 0.37), front = safe.y + safe.h * (safe.w < 600 ? 0.9 : 0.87), cx = safe.x + safe.w / 2, gap = (front - back) / 3;
  const wide = Math.min(safe.w / (safe.w < 600 ? 4.45 : 4.15), gap * 1.72), holes: Spot[] = [], horizon = back - gap * 0.62;
  for (let i = 0; i < 16; i++) {
    const row = Math.floor(i / 4), far = row / 3, k = lerp(1.04, 0.86, far);
    holes.push({ x: cx + ((i % 4) - 1.5) * wide * k, y: front - gap * 3 * (far * 1.07 - 0.07 * far * far), s: Math.min(wide * 0.8, gap * 1.02) * k });
  }
  const cs = Math.max(12, Math.min(32, gap * 0.25)), n = 9;
  return { holes, horizon, s: holes[0].s, cx, baron: { x: cx, y: horizon + gap * 0.16, s: Math.min(safe.w * 0.4, safe.h * 0.3) }, carrots: Array.from({ length: n }, (_, i) => ({ x: tall ? cx + (i % 2 ? 1 : -1) * (Math.min(safe.w * 0.4, safe.h * 0.3) * 0.72 + Math.floor(i / 2) * cs * 1.9) : cx + (i - (n - 1) / 2) * cs * 2.1, y: horizon + cs * 0.8, s: cs })) };
}

const moon = (b: Board, w: number, u: number): { x: number; y: number } => ({ x: b.cx + Math.min(w * 0.3, u * 5), y: Math.max(u * 0.9, b.horizon - u * 2.1) });
function hills(g: G, w: number, h: number, y: number, amp: number, phase: number, color: string): void {
  g.beginPath(); g.moveTo(0, h);
  for (let x = 0; x <= w + 20; x += 20) g.lineTo(x, y + Math.sin(x / w * 5 + phase) * amp + Math.sin(x / w * 11 + phase * 2) * amp * 0.35);
  g.lineTo(w, h); g.closePath(); g.fillStyle = color; g.fill();
}
function tree(g: G, x: number, y: number, s: number, leaf: string, seed: number): void {
  g.beginPath(); g.moveTo(x - s * 0.09, y); g.lineTo(x - s * 0.05, y - s * 0.8); g.lineTo(x + s * 0.05, y - s * 0.8); g.lineTo(x + s * 0.1, y); g.closePath(); ink(g, '#3b2350', s * 0.03);
  for (const [dx, dy, r] of [[-0.26, -0.85, 0.3], [0.27, -0.88, 0.29], [0, -1.2, 0.38]]) { blob(g, x + dx * s, y + dy * s, r * s, r * s * 0.9, seed + dx, 0.08); ink(g, leaf, s * 0.03); }
  g.fillStyle = 'rgb(255 255 255 / 0.14)'; g.beginPath(); g.ellipse(x - s * 0.12, y - s * 1.36, s * 0.16, s * 0.08, -0.5, 0, 7); g.fill();
}
function mushroom(g: G, x: number, y: number, s: number, cap: string): void {
  glow(g, x, y - s * 0.5, s * 1.7, cap, 0.45);
  g.beginPath(); g.roundRect(x - s * 0.15, y - s * 0.55, s * 0.3, s * 0.58, s * 0.12); ink(g, '#fff3dc', s * 0.06);
  g.beginPath(); g.moveTo(x - s * 0.55, y - s * 0.45); g.quadraticCurveTo(x - s * 0.45, y - s * 1.1, x, y - s * 1.1); g.quadraticCurveTo(x + s * 0.45, y - s * 1.1, x + s * 0.55, y - s * 0.45); g.quadraticCurveTo(x, y - s * 0.32, x - s * 0.55, y - s * 0.45); ink(g, cap, s * 0.07);
  g.fillStyle = 'rgb(255 255 255 / 0.85)'; for (const [dx, dy, r] of [[-0.25, -0.68, 0.09], [0.12, -0.88, 0.1], [0.28, -0.6, 0.07]]) { g.beginPath(); g.ellipse(x + dx * s, y + dy * s, r * s, r * s * 0.75, 0, 0, 7); g.fill(); }
}
function house(g: G, x: number, y: number, s: number): void {
  g.beginPath(); g.rect(x - s * 0.5, y - s * 0.62, s, s * 0.62); ink(g, '#5b3f8a', s * 0.025);
  g.beginPath(); g.moveTo(x - s * 0.66, y - s * 0.56); g.lineTo(x - s * 0.1, y - s * 1.12); g.lineTo(x + s * 0.64, y - s * 0.58); g.closePath(); ink(g, '#8a3a5e', s * 0.03);
  g.beginPath(); g.rect(x + s * 0.24, y - s * 1.14, s * 0.13, s * 0.3); ink(g, '#8a3a5e', s * 0.025);
  glow(g, x - s * 0.2, y - s * 0.32, s * 0.7, '#ffd23f', 0.7); g.beginPath(); g.roundRect(x - s * 0.34, y - s * 0.46, s * 0.27, s * 0.26, s * 0.03); ink(g, '#ffe58a', s * 0.03); g.beginPath(); g.moveTo(x - s * 0.205, y - s * 0.46); g.lineTo(x - s * 0.205, y - s * 0.2); g.moveTo(x - s * 0.34, y - s * 0.33); g.lineTo(x - s * 0.07, y - s * 0.33); g.lineWidth = s * 0.025; g.strokeStyle = INK; g.stroke();
  g.beginPath(); g.roundRect(x + s * 0.12, y - s * 0.42, s * 0.2, s * 0.42, [s * 0.1, s * 0.1, 0, 0]); ink(g, '#3b2350', s * 0.025);
}
function fence(g: G, x0: number, x1: number, y: number, s: number, color: string): void {
  for (const dy of [-0.62, -0.28]) { g.beginPath(); g.rect(x0, y + dy * s, x1 - x0, s * 0.13); ink(g, color, s * 0.04); }
  for (let x = x0 + s * 0.3, i = 0; x < x1; x += s * 0.62, i++) { const t = Math.sin(i * 7) * 0.05 * s; g.beginPath(); g.moveTo(x - s * 0.1, y); g.lineTo(x - s * 0.1 + t, y - s * 0.86); g.lineTo(x + t, y - s); g.lineTo(x + s * 0.1 + t, y - s * 0.86); g.lineTo(x + s * 0.1, y); g.closePath(); ink(g, color, s * 0.04); }
}
function lolly(g: G, x: number, y: number, s: number, a: string, b: string): void {
  g.beginPath(); g.roundRect(x - s * 0.05, y - s, s * 0.1, s, s * 0.04); ink(g, '#fff6ee', s * 0.035);
  g.save(); g.translate(x, y - s * 1.15); g.beginPath(); g.arc(0, 0, s * 0.42, 0, 7); ink(g, a, s * 0.05); g.clip();
  g.strokeStyle = b; g.lineWidth = s * 0.11; g.beginPath(); for (let i = 0; i < 60; i++) { const q = i * 0.28, r = i * s * 0.0076; g.lineTo(Math.cos(q) * r, Math.sin(q) * r); } g.stroke(); g.restore();
  g.beginPath(); g.arc(x, y - s * 1.15, s * 0.42, 0, 7); g.lineWidth = s * 0.05; g.strokeStyle = INK; g.stroke();
}
function speaker(g: G, x: number, y: number, s: number): void {
  g.beginPath(); g.roundRect(x - s * 0.4, y - s * 1.5, s * 0.8, s * 1.5, s * 0.08); ink(g, '#1b1036', s * 0.04);
  for (const [dy, r] of [[-1.13, 0.2], [-0.48, 0.31]]) { g.beginPath(); g.arc(x, y + dy * s, r * s, 0, 7); ink(g, '#3d2375', s * 0.04); g.beginPath(); g.arc(x, y + dy * s, r * s * 0.45, 0, 7); ink(g, '#ff2e93', s * 0.03); }
}

/** Everything that does not move. */
export function paint(g: G, w: number, h: number, b: Board, look: Look, seed: number): void {
  const rng = makeRng(seed, 'scene'), { kind } = look, y = b.horizon, u = Math.max(36, Math.min(w, h) * 0.12), indoors = kind === 'stage' || kind === 'cave' || kind === 'disco';
  const sky = g.createLinearGradient(0, 0, 0, y + 20); look.sky.forEach((c, i) => sky.addColorStop(i / 2, c)); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  if (!indoors) {
    for (let i = 0; i < 90; i++) { g.globalAlpha = rng.range(0.25, 0.9) * (kind === 'meadow' ? 1 : 0.4); g.fillStyle = '#fff'; const r = rng.range(0.6, 1.8); g.beginPath(); g.arc(rng() * w, rng() * y * 0.85, r, 0, 7); g.fill(); } g.globalAlpha = 1;
    if (kind !== 'candy') { const m = moon(b, w, u); g.beginPath(); g.arc(m.x, m.y, u * 0.52, 0, 7); g.fillStyle = look.light; g.fill(); g.fillStyle = 'rgb(120 90 150 / 0.18)'; for (const [dx, dy, r] of [[-0.18, -0.1, 0.12], [0.16, 0.14, 0.09], [0.1, -0.24, 0.07]]) { g.beginPath(); g.arc(m.x + dx * u, m.y + dy * u, r * u, 0, 7); g.fill(); } }
    hills(g, w, h, y - u * 0.75, u * 0.35, 1, look.hills[0]);
    for (let i = 0; i < 9; i++) tree(g, w * (i + 0.5) / 9 + rng.range(-30, 30), y - u * 0.22 + rng.range(-8, 8), u * rng.range(0.5, 0.75), mixHex(look.hills[0], look.hills[1], rng()), i);
    hills(g, w, h, y - u * 0.16, u * 0.12, 4, look.hills[1]);
  }
  if (kind === 'meadow') { house(g, b.cx - Math.min(w * 0.3, u * 5), y - u * 0.02, u * 1.5); fence(g, 0, w, y + u * 0.08, u * 0.5, '#8a72b5'); }
  if (kind === 'mud') { fence(g, 0, w, y + u * 0.08, u * 0.55, '#7d6a54');
    const x = b.cx - Math.min(w * 0.3, u * 4.6); g.beginPath(); g.rect(x - u * 0.05, y - u * 1.7, u * 0.1, u * 1.8); ink(g, '#7d6a54', u * 0.03); g.beginPath(); g.rect(x - u * 0.7, y - u * 1.25, u * 1.4, u * 0.09); ink(g, '#7d6a54', u * 0.03);
    g.beginPath(); g.moveTo(x - u * 0.6, y - u * 1.3); g.lineTo(x + u * 0.6, y - u * 1.3); g.lineTo(x + u * 0.42, y - u * 1.0); g.lineTo(x + u * 0.33, y - u * 0.4); g.lineTo(x - u * 0.33, y - u * 0.4); g.lineTo(x - u * 0.42, y - u * 1.0); g.closePath(); ink(g, '#b4552d', u * 0.04); blob(g, x, y - u * 1.6, u * 0.28, u * 0.29, 4); ink(g, '#e8c98a', u * 0.04);
    g.beginPath(); g.moveTo(x - u * 0.45, y - u * 1.78); g.lineTo(x + u * 0.45, y - u * 1.78); g.lineTo(x + u * 0.2, y - u * 1.84); g.lineTo(x + u * 0.12, y - u * 2.15); g.lineTo(x - u * 0.16, y - u * 2.12); g.lineTo(x - u * 0.2, y - u * 1.84); g.closePath(); ink(g, '#3b2350', u * 0.04); g.fillStyle = INK; for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * u * 0.1, y - u * 1.62, u * 0.035, 0, 7); g.fill(); } g.beginPath(); g.arc(x, y - u * 1.55, u * 0.1, 0.2, 2.9); g.lineWidth = u * 0.03; g.strokeStyle = INK; g.stroke(); }
  if (kind === 'candy') for (let i = 0; i < 9; i++) { const x = w * (i + 0.5) / 9 + rng.range(-20, 20); lolly(g, x, y + u * 0.06, u * rng.range(0.8, 1.35), rng.pick(['#ff5c97', '#ffd23f', '#6fe3ff', '#b68cff']), '#fff6ee'); }
  if (kind === 'disco') {
    for (let i = 0; i < 26; i++) { const x = (i / 26) * w, hh = u * rng.range(0.4, 1.5); g.fillStyle = mixHex('#2a0f55', '#5a1c96', rng()); g.fillRect(x, y - hh, w / 26 - 3, hh); g.fillStyle = alpha('#ff2e93', 0.5); g.fillRect(x, y - hh, w / 26 - 3, 3); }
    for (const s of [-1, 1]) for (const k of [0, 1]) speaker(g, b.cx + s * (b.holes[3].x - b.cx + u * (1.3 + k * 1.05)), y + u * (0.9 + k * 0.25), u * (1.05 + k * 0.25));
  }
  if (kind === 'cave') {
    for (let k = 0; k < 4; k++) { hills(g, w, h, y - u * (2.3 - k * 0.62), u * 0.22, k * 2, mixHex('#1c2340', '#3b3557', k / 3)); for (let i = 0; i < 12; i++) { blob(g, rng() * w, y - u * (1.9 - k * 0.6) + rng.range(-10, 20), u * rng.range(0.06, 0.16), u * rng.range(0.05, 0.1), i, 0.12); g.fillStyle = alpha('#ffffff', 0.06); g.fill(); } }
    for (let i = 0; i < 14; i++) { const x = rng() * w, l = u * rng.range(0.4, 1.4); g.beginPath(); g.moveTo(x - u * 0.16, 0); g.quadraticCurveTo(x - u * 0.03, l * 0.5, x, l + 50); g.quadraticCurveTo(x + u * 0.04, l * 0.5, x + u * 0.16, 0); ink(g, '#2a2745', 2); }
    for (let i = 0; i < 10; i++) { const x = rng() * w, yy = y - rng.range(0.1, 1.9) * u, c = rng.pick(['#4cc9f0', '#a3e635', '#fb7185', '#ffd23f']), r = u * rng.range(0.1, 0.17); glow(g, x, yy, r * 4, c, 0.5); g.beginPath(); g.moveTo(x, yy - r); g.lineTo(x + r * 0.7, yy - r * 0.1); g.lineTo(x, yy + r); g.lineTo(x - r * 0.7, yy - r * 0.1); g.closePath(); ink(g, c, 2.5); }
  }
  if (kind === 'stage') { for (let i = 0; i < 40; i++) { g.fillStyle = i % 2 ? '#7d1230' : '#98183c'; g.fillRect(i * w / 40, 0, w / 40 + 1, y + 10); } const sh = g.createLinearGradient(0, 0, 0, y); sh.addColorStop(0, 'rgb(20 2 12 / 0.75)'); sh.addColorStop(0.55, 'rgb(20 2 12 / 0.15)'); sh.addColorStop(1, 'rgb(20 2 12 / 0.65)'); g.fillStyle = sh; g.fillRect(0, 0, w, y + 10); }
  // Ground.
  const soil = g.createLinearGradient(0, y, 0, h); soil.addColorStop(0, look.ground[0]); soil.addColorStop(1, look.ground[1]);
  g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w + 16; x += 16) g.lineTo(x, y + u * 0.02 + (indoors && kind !== 'cave' ? 0 : Math.sin(x * 0.02) * 3)); g.lineTo(w, h); g.closePath(); g.fillStyle = soil; g.fill(); g.lineWidth = 3; g.strokeStyle = alpha(INK, 0.6); g.stroke();
  if (kind === 'stage' || kind === 'disco') {
    // Boards and dance floor share one perspective.
    const cols = 14; g.save(); g.beginPath(); g.rect(0, y + 2, w, h); g.clip();
    for (let i = -cols; i <= cols; i++) { g.beginPath(); g.moveTo(b.cx + i * w / cols * 0.62, y); g.lineTo(b.cx + i * w / cols * 1.25, h); g.lineWidth = kind === 'stage' ? 2.5 : 1.5; g.strokeStyle = kind === 'stage' ? alpha(INK, 0.35) : alpha('#ff2e93', 0.35); g.stroke(); }
    if (kind === 'disco') for (let i = 1; i < 9; i++) { const yy = y + (h - y) * (i / 9) ** 1.35; g.beginPath(); g.moveTo(0, yy); g.lineTo(w, yy); g.strokeStyle = alpha('#22d3ee', 0.28); g.stroke(); }
    g.restore();
  } else {
    for (let i = 0; i < 26; i++) { const yy = y + rng() * (h - y), k = (yy - y) / (h - y); blob(g, rng() * w, yy, u * lerp(0.5, 1.4, k), u * lerp(0.08, 0.26, k), i, 0.1); g.fillStyle = alpha(i % 2 ? look.blade : '#000000', 0.07); g.fill(); }
    for (let i = 0; i < 260; i++) { const yy = y + 6 + rng() * (h - y), k = lerp(0.35, 1, (yy - y) / (h - y)), x = rng() * w; if (b.holes.some((q) => Math.abs(q.x - x) < q.s * 0.72 && Math.abs(q.y - yy) < q.s * 0.3)) continue; const l = u * 0.15 * k * rng.range(0.7, 1.4); g.beginPath(); for (const d of [-0.5, 0, 0.5]) { g.moveTo(x + d * l * 0.4, yy); g.quadraticCurveTo(x + d * l * 0.5, yy - l * 0.6, x + d * l * 1.3, yy - l); } g.lineWidth = Math.max(1, 2.4 * k); g.lineCap = 'round'; g.strokeStyle = alpha(mixHex(look.ground[0], look.blade, rng.range(0.2, 0.7)), 0.8); g.stroke(); }
    if (kind === 'meadow' || kind === 'candy') for (let i = 0; i < 34; i++) { const yy = y + 14 + rng() * (h - y), x = rng() * w, k = lerp(0.4, 1, (yy - y) / (h - y)), c = rng.pick(['#fff6ee', '#ffd23f', '#ff8fc3', '#9fd8ff']); if (b.holes.some((q) => Math.abs(q.x - x) < q.s * 0.75 && Math.abs(q.y - yy) < q.s * 0.35)) continue; g.fillStyle = c; for (let p = 0; p < 5; p++) { g.beginPath(); g.arc(x + Math.cos(p * 1.257) * 4.5 * k, yy + Math.sin(p * 1.257) * 3.6 * k, 3 * k, 0, 7); g.fill(); } g.fillStyle = '#ff9f1c'; g.beginPath(); g.arc(x, yy, 2.4 * k, 0, 7); g.fill(); }
    if (kind === 'mud') for (let i = 0; i < 9; i++) { const yy = y + 30 + rng() * (h - y - 40), x = rng() * w; if (b.holes.some((q) => Math.abs(q.x - x) < q.s * 1.1 && Math.abs(q.y - yy) < q.s * 0.45)) continue; blob(g, x, yy, u * rng.range(0.4, 0.8), u * rng.range(0.1, 0.17), i, 0.09); ink(g, '#4f8791', 2.5); g.fillStyle = 'rgb(255 255 255 / 0.3)'; g.beginPath(); g.ellipse(x - u * 0.15, yy - u * 0.03, u * 0.16, u * 0.025, 0, 0, 7); g.fill(); }
  }
  if (kind === 'meadow') for (const [sx, sy, k, c] of [[-1, 0.52, 0.9, '#fb7185'], [-1.22, 0.66, 1.25, '#ffb03a'], [1.02, 0.48, 1, '#4cc9f0'], [1.2, 0.72, 1.4, '#fb7185']] as const) mushroom(g, b.cx + sx * (b.holes[3].x - b.cx + u * 1.1), y + (h - y) * sy, u * 0.55 * k, c);
  // Every burrow sits in its own soft clearing, so the 4 by 4 of the pads can be seen in the garden.
  for (const [i, q] of b.holes.entries()) { g.save(); g.translate(q.x, q.y + q.s * 0.05); g.scale(1, 0.36); g.beginPath(); g.arc(0, 0, q.s * 0.78, 0, 7); g.fillStyle = alpha('#0b0618', 0.2); g.fill(); g.setLineDash([q.s * 0.12, q.s * 0.09]); g.lineWidth = Math.max(2, q.s * 0.03); g.strokeStyle = alpha(ROWS[Math.floor(i / 4)], 0.55); g.stroke(); g.restore(); }
  const v = g.createRadialGradient(b.cx, h * 0.55, Math.min(w, h) * 0.45, b.cx, h * 0.55, Math.max(w, h) * 0.8); v.addColorStop(0, 'rgb(6 3 18 / 0)'); v.addColorStop(1, 'rgb(6 3 18 / 0.6)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
}

export interface Weather { t: number; beat: number; calm: boolean; quality: number; /** 0..1 how far the night has gone. */ dawn: number; /** 0..1 how well it is going; the scene glows with it. */ joy: number }
/** Light and weather behind the critters. */
export function behind(g: G, w: number, h: number, b: Board, look: Look, o: Weather): void {
  const u = Math.max(36, Math.min(w, h) * 0.12), y = b.horizon, t = o.calm ? 0 : o.t, pulse = Math.max(0, 1 - (((o.beat % 1) + 1) % 1) * 2.2);
  g.globalCompositeOperation = 'lighter';
  if (look.kind === 'meadow' || look.kind === 'mud') {
    const m = moon(b, w, u); glow(g, m.x, m.y, u * 2.6, look.light, 0.38 + pulse * 0.08);
  }
  if (o.dawn > 0) { g.globalCompositeOperation = 'lighter'; const s = g.createLinearGradient(0, y - u * 3.2, 0, y); s.addColorStop(0, 'rgb(255 120 90 / 0)'); s.addColorStop(1, alpha('#ff8a4a', o.dawn * 0.75)); g.fillStyle = s; g.fillRect(0, y - u * 3.2, w, u * 3.2); glow(g, b.cx, y + u * (0.6 - o.dawn * 1.3), u * 3.6 * (0.5 + o.dawn), '#ffd27a', o.dawn); }
  g.globalCompositeOperation = 'lighter';
  if (look.kind === 'disco') {
    const by = Math.max(96, y - u * 1.55), r = u * 0.62;
    for (let i = 0; i < 7; i++) { const a = Math.PI / 2 + Math.sin(t * 0.7 + i * 1.9) * 1.15, c = ['#ff2e93', '#22d3ee', '#ffd23f', '#9b5cff'][i % 4]; g.beginPath(); g.moveTo(b.cx, by); g.lineTo(b.cx + Math.cos(a - 0.05) * h * 1.3, by + Math.sin(a - 0.05) * h * 1.3); g.lineTo(b.cx + Math.cos(a + 0.05) * h * 1.3, by + Math.sin(a + 0.05) * h * 1.3); g.closePath(); g.fillStyle = alpha(c, 0.1 + pulse * 0.05); g.fill(); }
    g.save(); g.globalCompositeOperation = 'source-over'; g.fillStyle = INK; g.fillRect(b.cx - 1.5, 0, 3, by); glow(g, b.cx, by, r * 2.6, '#d9e6ff', 0.6); g.beginPath(); g.arc(b.cx, by, r, 0, 7); g.fillStyle = '#7f8fc9'; g.fill(); g.clip();
    for (let yy = -4; yy < 4; yy++) for (let xx = -5; xx < 6; xx++) { const q = Math.sin(xx * 12.9 + yy * 7.3 + Math.floor(t * 3) * 1.7); g.fillStyle = q > 0.55 ? '#ffffff' : q > 0 ? '#b9c8ff' : '#5a68a8'; g.fillRect(b.cx + (xx - ((t * 0.8) % 1)) * r * 0.27, by + yy * r * 0.27, r * 0.23, r * 0.23); }
    g.restore(); g.beginPath(); g.arc(b.cx, by, r, 0, 7); g.lineWidth = 3; g.strokeStyle = INK; g.globalCompositeOperation = 'source-over'; g.stroke(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 18; i++) { const a = i * 2.4 + t * 0.35, d = 0.15 + ((i * 37) % 80) / 90; g.beginPath(); g.ellipse(b.cx + Math.cos(a) * d * w * 0.6, y + (h - y) * (0.5 + Math.sin(a) * d * 0.55), u * 0.2, u * 0.07, 0, 0, 7); g.fillStyle = alpha(['#ff2e93', '#22d3ee', '#ffd23f'][i % 3], 0.25); g.fill(); }
  }
  if (look.kind === 'cave') for (const s of [-1, 1]) for (const k of [0.75, 1.75]) { const x = b.cx + s * u * k * 1.9, yy = y - u * 0.8, sway = Math.sin(t * 1.3 + k * s) * 4; g.globalCompositeOperation = 'source-over'; g.beginPath(); g.moveTo(x, yy - u * 1.6); g.lineTo(x + sway, yy); g.lineWidth = 2; g.strokeStyle = '#6b5a7a'; g.stroke(); g.globalCompositeOperation = 'lighter'; glow(g, x + sway, yy, u * (1.7 + 0.1 * Math.sin(t * 9 + s + k)), '#ffb04a', 0.55); g.globalCompositeOperation = 'source-over'; g.beginPath(); g.roundRect(x + sway - u * 0.1, yy - u * 0.12, u * 0.2, u * 0.28, 4); ink(g, '#ffe58a', 2.5); g.globalCompositeOperation = 'lighter'; }
  if (look.kind === 'stage') for (const s of [-1, 1]) { const x = b.cx + s * w * 0.32, a = Math.PI / 2 + s * (0.62 + Math.sin(t * 0.8 + s) * 0.06); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + Math.cos(a - 0.13) * h, Math.sin(a - 0.13) * h); g.lineTo(x + Math.cos(a + 0.13) * h, Math.sin(a + 0.13) * h); g.closePath(); g.fillStyle = 'rgb(255 236 180 / 0.1)'; g.fill(); }
  if (look.kind === 'candy') { glow(g, b.cx - w * 0.2, y - u * 0.6, u * 3.4, '#ffd27a', 0.5); g.globalCompositeOperation = 'source-over'; for (let i = 0; i < 5; i++) { const x = ((i * 0.23 + t * 0.006 * (1 + i * 0.3)) % 1.2 - 0.1) * w, yy = 90 + ((i * 53) % 90) / 90 * Math.max(20, y - u * 1.8 - 90); for (const [dx, r] of [[-0.45, 0.26], [0, 0.38], [0.48, 0.24]]) { blob(g, x + dx * u, yy - r * u * 0.4, r * u, r * u * 0.8, i + dx, 0.05); g.fillStyle = 'rgb(255 235 245 / 0.75)'; g.fill(); } } }
  g.globalCompositeOperation = 'lighter';
  if (o.joy > 0.02) { const s = g.createLinearGradient(0, y, 0, h); s.addColorStop(0, alpha(look.blade, 0.16 * o.joy)); s.addColorStop(1, alpha(look.blade, 0)); g.fillStyle = s; g.fillRect(0, y, w, h - y); }
  g.globalCompositeOperation = 'source-over';
}
/** What floats in front. */
export function inFront(g: G, w: number, h: number, b: Board, look: Look, o: Weather): void {
  if (o.calm) return;
  const n = o.quality === 0 ? 8 : 22, t = o.t;
  if (look.kind === 'meadow' || look.kind === 'cave') { g.globalCompositeOperation = 'lighter'; for (let i = 0; i < n; i++) { const x = ((i * 97) % 101) / 101 * w + Math.sin(t * 0.5 + i) * 40, y = b.horizon + ((i * 61) % 89) / 89 * (h - b.horizon) * 0.9 + Math.cos(t * 0.7 + i * 2) * 22, a = 0.5 + 0.5 * Math.sin(t * 1.6 + i * 1.7); glow(g, x, y, 16, look.kind === 'cave' ? '#ffc46b' : '#d7f25c', a * 0.8); } g.globalCompositeOperation = 'source-over'; }
  if (look.kind === 'mud') { g.beginPath(); for (let i = 0; i < n * 3; i++) { const x = (((i * 83) % 199) / 199 * w * 1.2 - t * 90 + 9e5) % (w * 1.2), y = (((i * 47) % 101) / 101 * h + t * (620 + (i % 5) * 60)) % h; g.moveTo(x, y); g.lineTo(x - 4, y + 22); } g.lineWidth = 1.5; g.strokeStyle = 'rgb(191 232 255 / 0.28)'; g.stroke(); }
  if (look.kind === 'candy') for (let i = 0; i < n * 0.5; i++) { const q = (t * 0.05 + i / 11) % 1, x = ((i * 71) % 97) / 97 * w + Math.sin(t + i) * 50, y = q * h; g.save(); g.translate(x, y); g.rotate(Math.sin(t * 1.4 + i) * 0.8); g.globalAlpha = 0.55; g.beginPath(); g.ellipse(0, 0, 11, 3.4, 0, 0, 7); g.fillStyle = '#fff3f8'; g.fill(); g.restore(); }
  if (look.kind === 'stage') for (let i = 0; i < 9; i++) { const x = (i + 0.5) / 9 * w; glow(g, x, h + 4, 90, '#ffd27a', 0.28 + 0.05 * Math.sin(t * 5 + i)); }
}
