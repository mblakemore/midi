/** Sky, light and the floating island. */
import { alpha, clamp, glow, lerp, mixHex } from '../../kit/draw';
import type { Season } from './logic';
import type { Tint } from './plants';

type G = CanvasRenderingContext2D;
interface Hour { top: string; mid: string; low: string; /** Multiplies everything that is lit. */ light: [number, number, number]; glow: string }
/** 0 dawn, 1/3 noon, 2/3 dusk, 1 night. */
const HOURS: Hour[] = [
  { top: '#5b6fc9', mid: '#e79ab0', low: '#ffe1b8', light: [1, 0.86, 0.82], glow: '#ffd9a0' },
  { top: '#2f8fe0', mid: '#86cdf4', low: '#e9f9ff', light: [1, 1, 0.97], glow: '#fff6cf' },
  { top: '#33246b', mid: '#cf4f7c', low: '#ffb562', light: [1, 0.74, 0.68], glow: '#ff9d5c' },
  { top: '#050920', mid: '#142055', low: '#3a4f96', light: [0.46, 0.53, 0.86], glow: '#cfe0ff' },
];
const SEASON: Record<Season | 'free', { grass: [string, string, string]; soil: [string, string]; tree: string; wash: string }> = {
  spring: { grass: ['#a5dd77', '#6cbb58', '#3f8a49'], soil: ['#8a5a3c', '#4b2d22'], tree: '#f6a9c6', wash: '#ffffff' },
  summer: { grass: ['#b9dd58', '#76b83e', '#3d7f3a'], soil: ['#9a6238', '#532f1c'], tree: '#4fa650', wash: '#fffbe8' },
  autumn: { grass: ['#dcc35c', '#b88f3a', '#7a6a2c'], soil: ['#7c4a32', '#40241c'], tree: '#e07a35', wash: '#fff0dc' },
  winter: { grass: ['#f4faff', '#c9dcf0', '#8fa9cc'], soil: ['#6f5f66', '#38313f'], tree: '#dcebf7', wash: '#eaf4ff' },
  free: { grass: ['#a5dd77', '#5fb560', '#357f52'], soil: ['#83563f', '#432a27'], tree: '#c79bf0', wash: '#ffffff' },
};
export type Mood = Season | 'free';
export class Light {
  hour = -1; tint: Tint = (c) => c; private memo = new Map<string, string>(); private rgb: number[] = [1, 1, 1]; top = ''; mid = ''; low = ''; glow = '#ffffff'; dark = 0; key = '';
  constructor(readonly mood: Mood) {}
  /** sun 0..1 is the fader: it brightens or dims the hour a little. */
  set(hour: number, sun: number): void {
    const h = Math.round(clamp(hour) * 60) / 60, s = Math.round(sun * 12) / 12, key = h + '|' + s; if (key === this.key) return; this.key = key; this.hour = h; this.memo.clear();
    const at = Math.min(2.999, h * 3), i = Math.floor(at), k = at - i, a = HOURS[i], b = HOURS[i + 1], bright = 0.8 + s * 0.24, wash = SEASON[this.mood].wash, w = [1, 3, 5].map((p) => parseInt(wash.slice(p, p + 2), 16) / 255);
    this.top = mixHex(a.top, b.top, k); this.mid = mixHex(a.mid, b.mid, k); this.low = mixHex(a.low, b.low, k); this.glow = mixHex(a.glow, b.glow, k); this.dark = clamp((h - 0.62) / 0.3);
    this.rgb = a.light.map((v, j) => lerp(v, b.light[j], k) * bright * w[j]);
    this.tint = (c) => { let out = this.memo.get(c); if (!out) { const n = parseInt(c.length === 4 ? c.slice(1).replace(/./g, '$&$&') : c.slice(1, 7), 16); out = '#' + [16, 8, 0].map((p, j) => Math.min(255, Math.round(((n >> p) & 255) * this.rgb[j])).toString(16).padStart(2, '0')).join(''); this.memo.set(c, out); } return out; };
  }
}

/* ---------- the bed in perspective ---------- */
export interface Frame { cx: number; front: number; back: number; wide: number; narrow: number; cell: number }
export const place = (f: Frame, u: number, v: number): { x: number; y: number; s: number } => { const k = v < 0 ? v : Math.pow(v, 0.94), half = lerp(f.wide, f.narrow, k); return { x: f.cx + (u - 0.5) * 2 * half, y: lerp(f.front, f.back, k), s: (half / f.wide) * f.cell }; };
export const plotAt = (f: Frame, step: number): { x: number; y: number; s: number } => place(f, ((step % 4) + 0.5) / 4, (Math.floor(step / 4) + 0.42) / 4);
const quad = (g: G, f: Frame, u0: number, v0: number, u1: number, v1: number, r: number) => { const p = [place(f, u0, v0), place(f, u1, v0), place(f, u1, v1), place(f, u0, v1)]; g.beginPath(); for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4], z = p[(i + 3) % 4], la = Math.hypot(b.x - a.x, b.y - a.y), lz = Math.hypot(z.x - a.x, z.y - a.y), q = Math.min(r, la / 2, lz / 2); g[i ? 'lineTo' : 'moveTo'](a.x + ((z.x - a.x) / lz) * q, a.y + ((z.y - a.y) / lz) * q); g.quadraticCurveTo(a.x, a.y, a.x + ((b.x - a.x) / la) * q, a.y + ((b.y - a.y) / la) * q); } g.closePath(); };

function tree(g: G, x: number, y: number, s: number, c: Tint, crown: string, bare: boolean, seed: number): void {
  g.strokeStyle = c('#5d4037'); g.lineCap = 'round'; g.lineWidth = s * 0.09; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * 0.04, y - s * 0.4, x - s * 0.02, y - s * 0.62); g.stroke(); g.lineWidth = s * 0.045; for (const [a, b] of [[-0.28, -0.72], [0.3, -0.78], [0.08, -0.95]]) { g.beginPath(); g.moveTo(x, y - s * 0.45); g.quadraticCurveTo(x + a * s * 0.4, y - s * 0.6, x + a * s, y + b * s); g.stroke(); }
  if (bare) { g.fillStyle = c('#ffffff'); for (const [a, b] of [[-0.28, -0.74], [0.3, -0.8], [0.08, -0.97]]) { g.beginPath(); g.ellipse(x + a * s, y + b * s, s * 0.13, s * 0.05, 0, 0, 7); g.fill(); } return; }
  for (const [k, dy] of [[0.78, 0.05], [1, 0], [1.22, -0.05]]) { g.fillStyle = c(mixHex(k < 1 ? '#20304a' : '#ffffff', crown, k === 1 ? 1 : k < 1 ? 0.72 : 0.78)); for (let i = 0; i < 7; i++) { const a = i * 0.9 + seed, r = s * (0.2 + ((i * 3 + seed) % 3) * 0.03) * (k > 1 ? 0.55 : 1); g.beginPath(); g.arc(x + Math.cos(a) * s * 0.27 + (k > 1 ? -s * 0.07 : 0), y - s * 0.86 + Math.sin(a) * s * 0.19 + dy * s, r, 0, 7); g.fill(); } }
}
/** The island with sixteen beds of soil. frozen: the top row is under ice. */
export function island(g: G, f: Frame, L: Light, frozen: boolean): void {
  const c = L.tint, S = SEASON[L.mood], p = f.cell, ends = [place(f, -0.12, -0.1), place(f, 1.12, -0.1), place(f, 1.1, 1.12), place(f, -0.1, 1.12)], [a, b, , e] = ends, deep = p * 1.15;
  // rock and roots underneath
  const rock = g.createLinearGradient(0, a.y, 0, a.y + deep); rock.addColorStop(0, c(S.soil[0])); rock.addColorStop(0.45, c(S.soil[1])); rock.addColorStop(1, c('#1d1626')); g.fillStyle = rock; g.beginPath(); const l0 = a.x + p * 0.5, r0 = b.x - p * 0.5; g.moveTo(l0, a.y - p * 0.1); const n = 11; for (let i = 0; i <= n; i++) { const q = i / n, x = lerp(l0, r0, q), dip = Math.sin(q * Math.PI) ** 0.7 * deep * (0.62 + ((i * 37) % 11) / 26); g.lineTo(x, a.y + p * 0.12 + dip); if (i < n) g.lineTo(lerp(l0, r0, (i + 0.5) / n), a.y + p * 0.12 + dip * 0.86); } g.lineTo(r0, b.y - p * 0.1); g.fill();
  g.fillStyle = c(mixHex(S.soil[0], '#ffffff', 0.18)); for (let i = 0; i < 26; i++) { const q = 0.2 + ((i * 0.618) % 1) * 0.6, x = lerp(a.x, b.x, q), y = a.y + p * (0.2 + ((i * 0.37) % 1) * 0.42 * Math.sin(q * Math.PI)); g.globalAlpha = 0.35; g.beginPath(); g.ellipse(x, y, p * (0.03 + (i % 4) * 0.014), p * 0.025, 0.3, 0, 7); g.fill(); } g.globalAlpha = 1;
  g.strokeStyle = c('#a07a58'); g.lineWidth = p * 0.02; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const q = 0.21 + i * 0.0725, x = lerp(a.x, b.x, q), y = a.y + p * 0.2; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + p * 0.08, y + p * 0.2, x - p * 0.12, y + p * 0.35, x + p * 0.03 * (i % 3), y + p * (0.42 + Math.sin(q * Math.PI) * 0.35)); g.stroke(); }
  // turf
  const top = g.createLinearGradient(0, e.y, 0, a.y); top.addColorStop(0, c(S.grass[1])); top.addColorStop(1, c(S.grass[0]));
  g.fillStyle = c(S.grass[2]); g.beginPath(); const e0 = place(f, -0.128, 0.12), e1 = place(f, 1.128, 0.12); g.moveTo(e0.x, e0.y); for (let i = 0; i <= 26; i++) { const q = i / 26, x = lerp(e0.x + p * 0.01, e1.x - p * 0.01, q), round = Math.pow(Math.abs(q - 0.5) * 2, 9); g.lineTo(x, lerp(a.y + p * (0.16 + (i % 2) * 0.1 + ((i * 7) % 5) * 0.018), e0.y + p * 0.16, round)); } g.lineTo(e1.x, e1.y); g.fill();
  g.fillStyle = top; quad(g, f, -0.13, -0.11, 1.13, 1.13, p * 0.5); g.fill();
  g.strokeStyle = c(mixHex(S.grass[0], '#ffffff', 0.45)); g.lineWidth = p * 0.02; quad(g, f, -0.115, -0.09, 1.115, 1.11, p * 0.48); g.stroke();
  for (let i = 0; i < 90; i++) { const side = i % 4, k = (i * 0.618) % 1, u = side === 0 ? -0.09 : side === 1 ? 1.09 : k, v = side === 2 ? -0.07 : side === 3 ? 1.08 : k, q = place(f, u + ((i * 0.31) % 1 - 0.5) * 0.03, v); g.strokeStyle = c(i % 3 ? S.grass[2] : S.grass[0]); g.lineWidth = q.s * 0.014; for (const z of [-0.03, 0, 0.03]) { g.beginPath(); g.moveTo(q.x, q.y); g.quadraticCurveTo(q.x + z * q.s * 0.6, q.y - q.s * 0.06, q.x + z * q.s * 1.6, q.y - q.s * 0.1); g.stroke(); } }
  // the beds
  for (let step = 15; step >= 0; step--) {
    const col = step % 4, row = Math.floor(step / 4), m = 0.017, u = col / 4 + m, v = row / 4 + m * 1.6, u1 = (col + 1) / 4 - m, v1 = (row + 1) / 4 - m * 1.6, ice = frozen && row === 3, mid = place(f, (u + u1) / 2, (v + v1) / 2);
    g.fillStyle = c(S.grass[2]); quad(g, f, u - 0.008, v - 0.016, u1 + 0.008, v1 + 0.008, p * 0.16); g.fill();
    const s = g.createRadialGradient(mid.x, mid.y - mid.s * 0.1, 0, mid.x, mid.y, mid.s * 0.62); if (ice) { s.addColorStop(0, c('#eafaff')); s.addColorStop(1, c('#8fc4e8')); } else { s.addColorStop(0, c(mixHex(S.soil[0], '#c98a5a', 0.35))); s.addColorStop(1, c(S.soil[1])); } g.fillStyle = s; quad(g, f, u, v, u1, v1, p * 0.14); g.fill();
    g.save(); g.clip(); if (ice) { g.strokeStyle = 'rgb(255 255 255 / 0.7)'; g.lineWidth = mid.s * 0.012; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(mid.x - mid.s * (0.4 - i * 0.2), mid.y + mid.s * 0.2); g.lineTo(mid.x - mid.s * (0.2 - i * 0.22), mid.y - mid.s * 0.04); g.lineTo(mid.x - mid.s * (0.24 - i * 0.2), mid.y - mid.s * 0.2); g.stroke(); } } else for (let i = 0; i < 12; i++) { g.fillStyle = c(i % 3 ? S.soil[1] : mixHex(S.soil[0], '#ffffff', 0.3)); g.globalAlpha = 0.55; const px = mid.x + (((i * 0.618 + step * 0.31) % 1) - 0.5) * mid.s * 0.85, py = mid.y + (((i * 0.37 + step * 0.17) % 1) - 0.5) * mid.s * 0.36; g.beginPath(); g.ellipse(px, py, mid.s * 0.02, mid.s * 0.011, 0, 0, 7); g.fill(); } g.globalAlpha = 1; g.restore();
    g.strokeStyle = 'rgb(255 255 255 / 0.13)'; g.lineWidth = 1.5; quad(g, f, u + 0.004, v + 0.006, u1 - 0.004, v1 - 0.004, p * 0.13); g.stroke();
    // a white stone marks where each beat begins
    if (col === 0) { const q = place(f, -0.045, (row + 0.42) / 4); g.fillStyle = 'rgb(10 12 30 / 0.25)'; g.beginPath(); g.ellipse(q.x + q.s * 0.02, q.y + q.s * 0.03, q.s * 0.1, q.s * 0.05, 0, 0, 7); g.fill(); g.fillStyle = c('#f7f1e6'); g.beginPath(); g.ellipse(q.x, q.y, q.s * 0.1, q.s * 0.065, 0, 0, 7); g.fill(); g.fillStyle = c('#4a3a4a'); g.font = '800 ' + q.s * 0.1 + 'px ui-rounded, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(row + 1), q.x, q.y + q.s * 0.004); }
  }
  if (L.mood === 'winter') { g.fillStyle = c('#ffffff'); for (let i = 0; i < 26; i++) { const q = i / 25, x = lerp(a.x + p * 0.3, b.x - p * 0.3, q); g.beginPath(); g.ellipse(x, a.y + p * 0.05 - Math.pow(Math.abs(q - 0.5) * 2, 9) * p * 0.06, p * 0.11, p * (0.06 + (i % 3) * 0.02), 0, 0, 7); g.fill(); } }
}
/** Trees and stones at the far edge, drawn before the plants. */
export function rim(g: G, f: Frame, L: Light): void {
  const S = SEASON[L.mood], c = L.tint; for (const [u, k, seed] of [[-0.07, 1.25, 1], [0.13, 0.75, 4], [0.88, 0.62, 2], [1.06, 0.92, 5]]) { const q = place(f, u, 1.085); tree(g, q.x, q.y, q.s * k, c, S.tree, L.mood === 'winter' && k > 1, seed); }
  for (const u of [0.32, 0.41, 0.66]) { const q = place(f, u, 1.08); g.fillStyle = c('#8d93a8'); g.beginPath(); g.ellipse(q.x, q.y, q.s * 0.13, q.s * 0.09, 0, Math.PI, 0); g.fill(); g.fillStyle = c('#b9c0d2'); g.beginPath(); g.ellipse(q.x - q.s * 0.02, q.y - q.s * 0.01, q.s * 0.08, q.s * 0.055, 0, Math.PI, 0); g.fill(); }
}

/* ---------- sky ---------- */
const PUFFS = [[0, 0, 1], [0.8, 0.12, 0.74], [-0.85, 0.16, 0.7], [0.35, -0.32, 0.78], [-0.4, -0.2, 0.7], [1.5, 0.26, 0.42], [-1.5, 0.28, 0.4]];
function cloud(g: G, x: number, y: number, s: number, c: string, low: string, a: number): void { for (const [d, col, k] of [[0.16, low, 1], [0, c, 0.94]] as [number, string, number][]) { g.fillStyle = alpha(col, a); g.beginPath(); for (const [px, py, r] of PUFFS) { g.moveTo(x + px * s + r * s, y + (py + d) * s); g.arc(x + px * s, y + (py + d) * s, r * s * k * 0.62, 0, 7); } g.fill(); } }
export function sky(g: G, w: number, h: number, L: Light, t: number, hour: number, horizon: number): void {
  const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, L.top); f.addColorStop(0.5, L.mid); f.addColorStop(0.86, L.low); f.addColorStop(1, mixHex(L.low, L.mid, 0.4)); g.fillStyle = f; g.fillRect(0, 0, w, h);
  if (L.dark > 0) { g.fillStyle = '#ffffff'; for (let i = 0; i < 90; i++) { const tw = 0.5 + 0.5 * Math.sin(t * (0.6 + (i % 5) * 0.3) + i); g.globalAlpha = L.dark * tw * 0.9; const r = i % 11 === 0 ? 2 : 1.1; g.fillRect(((i * 0.618) % 1) * w, ((i * 0.377) % 1) * h * 0.62, r, r); } g.globalAlpha = 1; }
  // sun by day, moon by night, both on an arc
  const day = clamp(hour / 0.72), sx = lerp(w * 0.1, w * 0.86, day), sy = horizon - Math.sin(Math.min(1, day) * Math.PI * 0.92 + 0.18) * horizon * 0.72, r = Math.min(w, h) * 0.05;
  if (hour < 0.76) { g.globalCompositeOperation = 'lighter'; glow(g, sx, sy, r * 9, L.glow, 0.55); glow(g, sx, sy, r * 3, '#fff3c9', 0.9); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fffbe6'; g.beginPath(); g.arc(sx, sy, r, 0, 7); g.fill(); }
  if (L.dark > 0) { const mx = w * 0.2, my = lerp(h * 0.55, h * 0.2, L.dark); g.globalAlpha = L.dark; g.globalCompositeOperation = 'lighter'; glow(g, mx, my, r * 7, '#cfe0ff', 0.45); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#f5f8ff'; g.beginPath(); g.arc(mx, my, r * 1.05, 0, 7); g.fill(); g.fillStyle = 'rgb(160 178 220 / 0.4)'; for (const [a, b, c] of [[0.3, -0.2, 0.22], [-0.3, 0.3, 0.27], [0.25, 0.45, 0.13]]) { g.beginPath(); g.arc(mx + a * r, my + b * r, c * r, 0, 7); g.fill(); } g.globalAlpha = 1; }
  const white = L.tint('#ffffff'), shadow = L.tint('#aab6d8');
  for (let i = 0; i < 5; i++) { const s = h * (0.03 + (i % 3) * 0.014), span = w + s * 8, x = ((t * (3 + i * 1.7) + i * w * 0.29) % span) - s * 4; cloud(g, x, h * (0.12 + ((i * 0.37) % 1) * 0.36), s, white, shadow, 0.62); }
}
/** Far islands, tinted by distance. */
export function distance(g: G, w: number, h: number, L: Light, t: number, calm: boolean): void {
  const S = SEASON[L.mood]; for (const [x, y, s, k] of [[0.1, 0.5, 0.1, 0.72], [0.93, 0.42, 0.075, 0.78], [0.7, 0.3, 0.04, 0.86], [0.3, 0.33, 0.035, 0.86]]) { const px = x * w, py = y * h + (calm ? 0 : Math.sin(t * 0.4 + x * 9) * 5), r = s * h * 1.25, m = (c: string) => mixHex(L.tint(c), L.mid, k * 0.75); g.fillStyle = m(S.soil[1]); g.beginPath(); g.moveTo(px - r, py); g.quadraticCurveTo(px - r * 0.45, py + r * 0.5, px - r * 0.1, py + r * 0.95); g.quadraticCurveTo(px + r * 0.5, py + r * 0.5, px + r, py); g.fill(); g.fillStyle = m(S.grass[1]); g.beginPath(); g.ellipse(px, py, r, r * 0.2, 0, 0, 7); g.fill(); for (const q of [-0.5, 0.1, 0.45]) { g.fillStyle = m('#5d4037'); g.fillRect(px + q * r - 1, py - r * 0.45, Math.max(1.5, r * 0.05), r * 0.42); g.fillStyle = m(S.tree); g.beginPath(); g.arc(px + q * r, py - r * 0.55, r * 0.24, 0, 7); g.fill(); } }
}
/** Mist and a sea of clouds under the island. */
export function below(g: G, w: number, h: number, y: number, L: Light, t: number): void { const white = L.tint('#ffffff'), low = L.tint('#b4bfe0'); for (let i = 0; i < 9; i++) { const s = h * (0.07 + (i % 3) * 0.02), span = w + s * 7, x = ((t * (5 + (i % 4) * 2) + i * w * 0.17) % span) - s * 3.5; cloud(g, x, y + (i % 3) * h * 0.035, s, white, low, 0.55); } }
