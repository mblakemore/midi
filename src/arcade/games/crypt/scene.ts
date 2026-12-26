/** The crypt itself: stone, pillars, props, and light. The picture is painted in full colour, then darkened by a light map that the lantern, torches and spells brighten. */
import type { Rng } from '../../../music/rng';
import { alpha, clamp, glow, mixHex } from '../../kit/draw';
import type { LevelId } from './logic';

type G = CanvasRenderingContext2D;
export interface Light { x: number; y: number; r: number; color: string; power: number }
interface Theme { stone: string; stone2: string; joint: string; pillar: string; pillar2: string; floor: string; floor2: string; ambient: string; accent: string; torch: string; water?: boolean }
export const THEMES: Record<LevelId, Theme> = {
  gate: { stone: '#7f8a86', stone2: '#5f7268', joint: '#2b3336', pillar: '#a3ada6', pillar2: '#55625f', floor: '#8b958c', floor2: '#3b4646', ambient: '#2b2c52', accent: '#3ddc97', torch: '#ffab4d' },
  bones: { stone: '#a5835f', stone2: '#86603f', joint: '#38231c', pillar: '#c9a77c', pillar2: '#6b4730', floor: '#a88762', floor2: '#4b3025', ambient: '#35234a', accent: '#ffcf8a', torch: '#ff9a3d' },
  chapel: { stone: '#6f8cab', stone2: '#516f96', joint: '#1f2c4a', pillar: '#9fbad6', pillar2: '#3f587f', floor: '#5f86a8', floor2: '#1f3a5c', ambient: '#1f3264', accent: '#7fd8ff', torch: '#9fdcff', water: true },
  throne: { stone: '#94586b', stone2: '#743a55', joint: '#2c1026', pillar: '#c98d6a', pillar2: '#6b2f3e', floor: '#8d4f5e', floor2: '#3b1428', ambient: '#3f1a48', accent: '#ffd35c', torch: '#ff7a4d' },
  endless: { stone: '#7b6da3', stone2: '#5b4d86', joint: '#231a40', pillar: '#a797d0', pillar2: '#483a70', floor: '#7f70a8', floor2: '#33265a', ambient: '#2c1f56', accent: '#c79bff', torch: '#b07bff' },
};
const canvas = (w: number, h: number): [HTMLCanvasElement, G] => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return [c, c.getContext('2d') as G]; };
const oval = (g: G, x: number, y: number, rx: number, ry = rx, a = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); };

export class Scene {
  readonly theme: Theme;
  private wall: HTMLCanvasElement | null = null; private mid: HTMLCanvasElement | null = null; private front: HTMLCanvasElement | null = null;
  private map: HTMLCanvasElement; private m: G;
  private key = '';
  /** Pillars and torches inside the middle tile, in tile pixels. */
  private pillars: number[] = []; private torches: { x: number; y: number }[] = [];
  private tile = 1; private u = 1; private ground = 1;
  cam = 0;
  constructor(private level: LevelId, private rng: Rng) { this.theme = THEMES[level]; [this.map, this.m] = canvas(8, 8); }

  /** ground: y of the floor line; u: pixels per unit. */
  prepare(ground: number, u: number, dpr: number): void {
    const key = [Math.round(ground), u.toFixed(3), dpr].join();
    if (key === this.key) return;
    this.key = key; this.u = u; this.ground = ground;
    this.tile = Math.round(900 * u);
    const make = (draw: (g: G) => void) => { const [c, g] = canvas(this.tile * dpr, (ground + 2) * dpr); g.scale(c.width / this.tile, dpr); draw(g); return c; };
    this.wall = make((g) => this.paintWall(g)); this.mid = make((g) => this.paintMid(g));
    const [f, fg] = canvas(this.tile * dpr, ground * dpr); fg.scale(f.width / this.tile, dpr); this.paintFront(fg); this.front = f;
  }
  private paintWall(g: G): void {
    const { theme: t, tile, ground, u, rng } = this, rows = Math.ceil(ground / (30 * u)), bh = ground / rows, cols = 16, bw = tile / cols;
    g.fillStyle = t.joint; g.fillRect(0, 0, tile, ground + 2);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = (c + (r % 2 ? 0.5 : 0)) * bw, y = r * bh, tone = mixHex(t.stone, t.stone2, rng()), i = 1.6 * u;
      for (const ox of x + bw > tile ? [x, x - tile] : [x]) {
        g.fillStyle = tone; g.beginPath(); g.roundRect(ox + i, y + i, bw - 2 * i, bh - 2 * i, 4 * u); g.fill();
        g.fillStyle = 'rgb(255 255 255 / 0.13)'; g.fillRect(ox + i * 2.4, y + i, bw - i * 5, 2 * u); g.fillStyle = 'rgb(0 0 0 / 0.2)'; g.fillRect(ox + i * 2.4, y + bh - i - 3 * u, bw - i * 5, 3 * u);
      }
      if (rng.chance(0.13)) { g.strokeStyle = 'rgb(0 0 0 / 0.32)'; g.lineWidth = 1.4 * u; g.beginPath(); g.moveTo(x + bw * 0.3, y + 3 * u); g.lineTo(x + bw * 0.42, y + bh * 0.45); g.lineTo(x + bw * 0.36, y + bh * 0.85); g.stroke(); }
      if (this.level === 'gate' && rng.chance(0.16)) { g.fillStyle = alpha('#4f8a55', 0.6); for (let k = 0; k < 5; k++) oval(g, x + rng() * bw * 0.8, y + bh * (0.7 + rng() * 0.3), (4 + rng() * 7) * u, 3 * u); }
    }
    const niche = (x: number, w: number, h: number, draw: () => void) => { const y = ground - 80 * u; g.save(); g.fillStyle = t.joint; g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x - w / 2, y - h + w / 2); g.arc(x, y - h + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w / 2, y); g.fill(); g.clip(); draw(); g.restore(); g.strokeStyle = t.pillar; g.lineWidth = 6 * u; g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x - w / 2, y - h + w / 2); g.arc(x, y - h + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w / 2, y); g.closePath(); g.stroke(); };
    for (let i = 0; i < 3; i++) {
      const x = tile * (i / 3 + 1 / 6 + 0.005), y = ground - 80 * u;
      if (this.level === 'chapel') niche(x, 92 * u, 190 * u, () => { for (let a = 0; a < 7; a++) for (let b = 0; b < 4; b++) { g.fillStyle = ['#7fe0ff', '#b98cff', '#ff9fc0', '#8fffd0', '#ffe28a'][(a * 3 + b * 2 + i) % 5]; g.beginPath(); g.moveTo(x - 46 * u + b * 24 * u, y - a * 28 * u); g.lineTo(x - 24 * u + b * 24 * u, y - a * 28 * u - 6 * u); g.lineTo(x - 26 * u + b * 24 * u, y - a * 28 * u - 26 * u); g.lineTo(x - 45 * u + b * 24 * u, y - a * 28 * u - 22 * u); g.fill(); } g.strokeStyle = '#1c2748'; g.lineWidth = 3 * u; g.beginPath(); g.arc(x, y - 130 * u, 24 * u, 0, 7); g.stroke(); });
      else if (this.level === 'throne') { g.fillStyle = '#c1284a'; const w = 66 * u; g.beginPath(); g.moveTo(x - w / 2, y - 200 * u); g.lineTo(x + w / 2, y - 200 * u); g.lineTo(x + w / 2, y - 34 * u); g.lineTo(x, y - 8 * u); g.lineTo(x - w / 2, y - 34 * u); g.fill(); g.fillStyle = '#ffd35c'; g.fillRect(x - w / 2, y - 200 * u, w, 7 * u); g.font = '900 ' + 54 * u + 'px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♪', x, y - 108 * u); g.strokeStyle = '#ffd35c'; g.lineWidth = 3 * u; g.beginPath(); g.arc(x, y - 108 * u, 27 * u, 0, 7); g.stroke(); }
      else if (this.level === 'bones') niche(x, 74 * u, 96 * u, () => { for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const sx = x + (b - 1) * 23 * u + (a % 2) * 5 * u, sy = y - 13 * u - a * 24 * u; g.fillStyle = mixHex('#efe3c6', '#b79d78', rng()); oval(g, sx, sy, 11.5 * u, 11 * u); g.fillRect(sx - 6 * u, sy + 4 * u, 12 * u, 9 * u); g.fillStyle = '#2c1a18'; oval(g, sx - 4 * u, sy, 3 * u, 3.4 * u); oval(g, sx + 4 * u, sy, 3 * u, 3.4 * u); } });
      else if (this.level === 'gate') niche(x, 80 * u, 150 * u, () => { const s = g.createLinearGradient(0, y - 150 * u, 0, y); s.addColorStop(0, '#5a6fb4'); s.addColorStop(1, '#a8c6ea'); g.fillStyle = s; g.fillRect(x - 60 * u, y - 170 * u, 120 * u, 180 * u); g.fillStyle = '#fffbe0'; if (i === 1) oval(g, x + 12 * u, y - 104 * u, 15 * u); g.fillStyle = '#2c3a54'; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(x - 50 * u + k * 28 * u, y); g.lineTo(x - 36 * u + k * 28 * u, y - (38 + rng() * 40) * u); g.lineTo(x - 22 * u + k * 28 * u, y); g.fill(); } g.fillStyle = '#23283a'; for (let k = -1; k < 2; k++) g.fillRect(x + k * 20 * u - 2.5 * u, y - 150 * u, 5 * u, 150 * u); });
      else niche(x, 66 * u, 170 * u, () => { g.fillStyle = '#120a2a'; g.fillRect(x - 50 * u, y - 180 * u, 100 * u, 190 * u); g.fillStyle = '#e9ddff'; for (let k = 0; k < 16; k++) oval(g, x + (rng() - 0.5) * 60 * u, y - rng() * 160 * u, (0.8 + rng()) * u); });
    }
  }
  private paintMid(g: G): void {
    const { theme: t, tile, ground, u, rng } = this;
    this.pillars = []; this.torches = [];
    for (let i = 0; i < 3; i++) {
      const x = tile * (i / 3 + 0.005) + 24 * u, w = 40 * u; this.pillars.push(x);
      const f = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0); f.addColorStop(0, t.pillar2); f.addColorStop(0.4, t.pillar); f.addColorStop(1, t.pillar2);
      g.fillStyle = f; g.fillRect(x - w / 2, 0, w, ground); for (const k of [-0.28, 0, 0.28]) { g.fillStyle = 'rgb(0 0 0 / 0.16)'; g.fillRect(x + k * w - 1.5 * u, 30 * u, 3 * u, ground - 60 * u); }
      g.fillStyle = f; g.beginPath(); g.roundRect(x - w * 0.75, ground - 26 * u, w * 1.5, 27 * u, 4 * u); g.fill(); g.beginPath(); g.roundRect(x - w * 0.66, ground - 38 * u, w * 1.32, 14 * u, 4 * u); g.fill();
      // Ribs of the vault meet at the pillars.
      const next = x + tile / 3; g.strokeStyle = t.pillar2; g.lineWidth = 24 * u; for (const o of [0, -tile]) { g.beginPath(); g.moveTo(x + o, 78 * u); g.quadraticCurveTo((x + next) / 2 + o, -66 * u, next + o, 78 * u); g.stroke(); } g.strokeStyle = t.pillar; g.lineWidth = 6 * u; for (const o of [0, -tile]) { g.beginPath(); g.moveTo(x + o, 72 * u); g.quadraticCurveTo((x + next) / 2 + o, -72 * u, next + o, 72 * u); g.stroke(); }
      const ty = ground - 168 * u; this.torches.push({ x, y: ty - 16 * u }); g.fillStyle = '#3b2a22'; g.beginPath(); g.moveTo(x - 8 * u, ty - 10 * u); g.lineTo(x + 8 * u, ty - 10 * u); g.lineTo(x + 3 * u, ty + 24 * u); g.lineTo(x - 3 * u, ty + 24 * u); g.fill(); g.fillStyle = '#c99a4a'; g.fillRect(x - 10 * u, ty - 12 * u, 20 * u, 5 * u);
      const px = x + tile / 6 + (rng() - 0.5) * 70 * u;
      if (this.level === 'throne') { for (const [o, h] of [[-16, 62], [0, 84], [16, 54]]) { g.fillStyle = '#c79a45'; g.fillRect(px + (o - 5) * u, ground - h * u, 10 * u, h * u); g.fillStyle = '#7b5520'; g.fillRect(px + (o + 2) * u, ground - h * u, 3 * u, h * u); g.fillStyle = '#fff3d6'; g.fillRect(px + (o - 3) * u, ground - (h + 16) * u, 6 * u, 16 * u); this.torches.push({ x: px + o * u, y: ground - (h + 21) * u }); } }
      else if (this.level === 'chapel') { g.fillStyle = '#4a4058'; g.save(); g.translate(px, ground); g.rotate(-0.12 + rng() * 0.2); g.fillRect(-46 * u, -34 * u, 92 * u, 9 * u); g.fillRect(-46 * u, -62 * u, 92 * u, 20 * u); g.fillRect(-42 * u, -62 * u, 8 * u, 66 * u); g.fillRect(34 * u, -62 * u, 8 * u, 66 * u); g.restore(); }
      else if (this.level === 'bones') { for (let k = 0; k < 7; k++) { g.fillStyle = mixHex('#efe3c6', '#c4ab82', rng()); const a = px + (rng() - 0.5) * 70 * u, b = ground - (4 + rng() * 16) * u; if (k % 3) { g.save(); g.translate(a, b); g.rotate(rng() * 3); g.fillRect(-14 * u, -2.4 * u, 28 * u, 5 * u); oval(g, -14 * u, -1 * u, 3.8 * u); oval(g, 14 * u, 2 * u, 3.8 * u); g.restore(); } else { oval(g, a, b - 4 * u, 10 * u, 9 * u); g.fillStyle = '#2c1a18'; oval(g, a - 4 * u, b - 4 * u, 2.4 * u); oval(g, a + 3 * u, b - 4 * u, 2.4 * u); } } }
      else if (this.level === 'gate') { g.strokeStyle = '#50764f'; g.lineCap = 'round'; for (let k = 0; k < 6; k++) { const a = px + (k - 3) * 16 * u, l = (50 + rng() * 80) * u; g.lineWidth = (2 + rng() * 2) * u; g.beginPath(); g.moveTo(a, 0); g.quadraticCurveTo(a + 12 * u, l * 0.5, a - 5 * u, l); g.stroke(); g.fillStyle = '#6b9c62'; for (let q = 0; q < 4; q++) oval(g, a + (q % 2 ? 6 : -3) * u, l * (0.35 + q * 0.18), 5 * u, 3 * u, q); } g.fillStyle = '#7c867f'; g.beginPath(); g.roundRect(px + 38 * u, ground - 48 * u, 38 * u, 50 * u, [18 * u, 18 * u, 0, 0]); g.fill(); g.fillStyle = '#4a5450'; g.fillRect(px + 55 * u, ground - 38 * u, 4 * u, 22 * u); g.fillRect(px + 48 * u, ground - 32 * u, 18 * u, 4 * u); }
      else { g.strokeStyle = '#8a7ab8'; g.lineWidth = 3 * u; for (const o of [-22, 18]) { const l = (90 + rng() * 80) * u; for (let q = 0; q < l; q += 11 * u) { g.beginPath(); g.ellipse(px + o * u, q, 3.4 * u, 6 * u, 0, 0, 7); g.stroke(); } } }
    }
  }
  private paintFront(g: G): void {
    const { tile, ground, u } = this; g.fillStyle = '#05030c';
    const x = tile * 0.45; g.beginPath(); g.moveTo(x - 32 * u, 0); g.lineTo(x + 32 * u, 0); g.lineTo(x + 26 * u, 60 * u); g.lineTo(x + 22 * u, ground); g.lineTo(x - 22 * u, ground); g.lineTo(x - 26 * u, 60 * u); g.fill();
    g.lineWidth = 2.4 * u; g.strokeStyle = '#05030c'; const c = tile * 0.92; for (let q = 0; q < 120 * u; q += 10 * u) { g.beginPath(); g.ellipse(c, q, 3.4 * u, 6 * u, 0, 0, 7); g.stroke(); }
  }
  private strip(g: G, c: HTMLCanvasElement | null, w: number, speed: number): void { if (!c) return; const o = -((((this.cam * speed) % this.tile) + this.tile) % this.tile); for (let x = o; x < w; x += this.tile) g.drawImage(c, x, 0, this.tile, c.height * this.tile / c.width); }

  back(g: G, w: number, h: number): void {
    const { theme: t, ground, u } = this;
    this.strip(g, this.wall, w, 0.6); this.strip(g, this.mid, w, 1);
    const f = g.createLinearGradient(0, ground, 0, h); f.addColorStop(0, t.floor); f.addColorStop(1, t.floor2); g.fillStyle = f; g.fillRect(0, ground, w, h - ground);
    g.strokeStyle = 'rgb(0 0 0 / 0.28)'; g.lineWidth = 2 * u;
    const gap = 110 * u, off = ((this.cam % gap) + gap) % gap, deep = h - ground, cx = w / 2;
    for (let x = -off - gap * 3; x < w + gap * 4; x += gap) { g.beginPath(); g.moveTo(x, ground); g.lineTo(cx + (x - cx) * 2.1, h); g.stroke(); }
    for (const k of [0.13, 0.36, 0.7]) { g.beginPath(); g.moveTo(0, ground + deep * k); g.lineTo(w, ground + deep * k); g.stroke(); }
    g.fillStyle = 'rgb(255 255 255 / 0.22)'; g.fillRect(0, ground - 1, w, 2.4 * u);
  }
  /** Still water mirrors what stands on it. */
  mirror(g: G, w: number, t: number, source: HTMLCanvasElement | null, dpr: number): void {
    if (!this.theme.water) return;
    const { ground, u } = this, n = 11, band = 7 * u;
    g.save(); g.globalAlpha = 0.5;
    if (source) for (let i = 0; i < n; i++) { const y = ground + 8 * u + i * band, sy = (ground - i * band * 1.7 - band * 1.7) * dpr; if (sy < 0) break; g.globalAlpha = 0.5 * (1 - i / n); g.save(); g.translate(Math.sin(t * 2 + i * 0.9) * (1 + i * 0.5) * u, y + band); g.scale(1, -1); g.drawImage(source, 0, sy, w * dpr, band * 1.7 * dpr, 0, 0, w, band); g.restore(); }
    g.restore();
    g.fillStyle = 'rgb(200 240 255 / 0.3)'; for (let i = 0; i < 9; i++) { const x = ((i * 0.137 * w * 2 - this.cam + 9e5) % (w + 80)) - 40; g.fillRect(x + Math.sin(t + i) * 9, ground + (12 + (i * 37) % 60) * u, (24 + (i * 13) % 40) * u, 1.6 * u); }
  }
  fore(g: G, w: number, seen: number): void { if (seen < 0.02) return; g.globalAlpha = seen; this.strip(g, this.front, w, 1.55); g.globalAlpha = 1; }
  /** Multiply the picture by the light that falls on it. */
  shade(g: G, w: number, h: number, lights: Light[], lantern: Light, ambient: number): void {
    const { m, map } = this, q = 7, W = Math.ceil(w / q), H = Math.ceil(h / q);
    if (map.width !== W || map.height !== H) { map.width = W; map.height = H; }
    m.setTransform(1 / q, 0, 0, 1 / q, 0, 0); m.globalCompositeOperation = 'source-over'; m.globalAlpha = 1;
    m.fillStyle = mixHex('#040309', this.theme.ambient, ambient); m.fillRect(0, 0, w, h);
    m.globalCompositeOperation = 'lighter';
    glow(m, lantern.x, lantern.y, lantern.r, lantern.color, lantern.power);
    // Pillars stand in the way: the wall behind them stays dark, wider the further it is.
    m.globalCompositeOperation = 'source-over';
    const off = ((this.cam % this.tile) + this.tile) % this.tile;
    for (let k = -1; k * this.tile - off < w; k++) for (const p of this.pillars) {
      const x = p + k * this.tile - off, d = x - lantern.x, side = Math.sign(d) || 1, near = Math.abs(d);
      if (near > lantern.r || near < 30 * this.u) continue;
      const x0 = x + side * 20 * this.u, len = (30 + near * 0.42) * 1; const f = m.createLinearGradient(x0, 0, x0 + side * len, 0); f.addColorStop(0, 'rgb(4 3 12 / ' + (0.62 * lantern.power * (1 - near / lantern.r)).toFixed(3) + ')'); f.addColorStop(1, 'rgb(4 3 12 / 0)');
      m.fillStyle = f; m.beginPath(); m.moveTo(x0, 0); m.lineTo(x0 + side * len * 1.2, 0); m.lineTo(x0 + side * len, this.ground); m.lineTo(x0, this.ground); m.fill();
    }
    m.globalCompositeOperation = 'lighter'; for (const l of lights) if (l.power > 0.01) glow(m, l.x, l.y, l.r, l.color, l.power);
    g.save(); g.globalCompositeOperation = 'multiply'; g.imageSmoothingEnabled = true; g.drawImage(map, 0, 0, W * q, H * q); g.restore();
  }
  /** Where torches are on screen now. */
  flames(w: number): { x: number; y: number; i: number }[] {
    const off = ((this.cam % this.tile) + this.tile) % this.tile, out: { x: number; y: number; i: number }[] = [];
    for (let k = -1; k * this.tile - off < w; k++) this.torches.forEach((t, i) => { const x = t.x + k * this.tile - off; if (x > -60 && x < w + 60) out.push({ x, y: t.y, i: i + k * 7 }); });
    return out;
  }
  /** hidden: what stands in front of the wall there. */
  drawFlames(g: G, w: number, t: number, on: number, beatPulse: number, hidden: { x: number; r: number } | null): void {
    if (on < 0.05) return;
    const { u } = this, small = this.level === 'throne';
    for (const f of this.flames(w)) {
      if (hidden && Math.abs(f.x - hidden.x) < hidden.r) continue;
      const s = (small && f.i % 6 > 2 ? 0.4 : 1) * u * on * (0.9 + beatPulse * 0.25);
      g.globalCompositeOperation = 'lighter'; glow(g, f.x, f.y - 8 * s, 46 * s, this.theme.torch, 0.6); g.globalCompositeOperation = 'source-over';
      for (const [k, c] of [[1, this.theme.torch], [0.55, '#fff4cf']] as const) { g.fillStyle = c; g.beginPath(); g.moveTo(f.x - 7 * s * k, f.y); g.quadraticCurveTo(f.x - 9 * s * k, f.y - 14 * s * k, f.x + Math.sin(t * 9 + f.i * 2) * 4 * s, f.y - 31 * s * k); g.quadraticCurveTo(f.x + 9 * s * k, f.y - 14 * s * k, f.x + 7 * s * k, f.y); g.fill(); }
    }
  }
  /** Dust in the light. */
  dust(g: G, w: number, t: number, lantern: Light): void {
    g.fillStyle = '#ffe9c4';
    for (let i = 0; i < 40; i++) { const x = ((i * 97.3 * 7 + Math.sin(t * 0.3 + i) * 30 - this.cam * (1 + (i % 3) * 0.2)) % w + w) % w, y = ((i * 53.7 * 5 - t * (6 + i % 7)) % this.ground + this.ground) % this.ground, d = 1 - Math.hypot(x - lantern.x, y - lantern.y) / lantern.r; if (d <= 0) continue; g.globalAlpha = clamp(d * 0.6 * lantern.power); oval(g, x, y, (0.7 + (i % 3) * 0.5) * this.u); }
    g.globalAlpha = 1;
  }
}
