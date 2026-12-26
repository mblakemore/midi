/** Shared stage craft of the heist: night, light, meters and treasure. */
import { alpha, clamp, ease, glow, label, lerp, type Particles, type Shake } from '../../kit/draw';
import type { Axis, GameButton, GameHost, PadHit, PadLook } from '../../types';
import { guard, NOIR } from './figures';
import type { Heist } from './logic';

type G = CanvasRenderingContext2D;
export const FONT = 'Georgia, "Times New Roman", serif';
export const UI = 'ui-rounded, system-ui, sans-serif';
export interface Area { x: number; y: number; w: number; h: number; cx: number; cy: number; phone: boolean }
export interface Ctx {
  host: GameHost; heist: Heist; bits: Particles; shake: Shake;
  /** Where the action goes: free of legend, meters and coach line. */
  area(): Area;
  slip(amount: number, why: string, mistake?: boolean): void;
  good(points: number, x: number, y: number, word?: string): void;
  /** The way is open. Starts the finale. */
  open(stats: { label: string; value: string }[], tip: string): void;
  layer(key: string, w: number, h: number, draw: (g: G) => void): HTMLCanvasElement;
}
export interface Room {
  /** Seconds that still count as quick. */
  par: number;
  frame(g: G, dt: number): void;
  pad?(hit: PadHit): void; axis?(id: Axis, v: number, delta: number): void; button?(id: GameButton, down: boolean): void;
  peek(): Record<string, unknown>;
}
export const areaOf = (host: GameHost): Area => {
  const s = host.safe, phone = host.size.w <= 720 && host.size.h > host.size.w, x = s.x, y = s.y + (phone ? 74 : 6), w = s.w, h = Math.max(120, s.h - (phone ? 80 : 104));
  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2, phone };
};
export const key = (n: number, color: string, text: string, o: Partial<PadLook> = {}): [number, PadLook] => [n, { label: text, color, ...o }];

/* ---------- night ---------- */
export function moon(g: G, x: number, y: number, r: number): void {
  g.globalCompositeOperation = 'lighter'; glow(g, x, y, r * 6, NOIR.moon, 0.26); glow(g, x, y, r * 2.4, NOIR.moon, 0.5); g.globalCompositeOperation = 'source-over';
  const f = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r); f.addColorStop(0, '#fbfdff'); f.addColorStop(1, '#b9c9f2');
  g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.fillStyle = 'rgb(120 140 190 / 0.25)'; for (const [a, b, c] of [[0.3, -0.2, 0.2], [-0.35, 0.25, 0.26], [0.2, 0.45, 0.13], [-0.2, -0.45, 0.12]]) { g.beginPath(); g.arc(x + a * r, y + b * r, c * r, 0, 7); g.fill(); }
}
/** Roofs, water towers and a few lit windows. Same city every time for the same salt. */
export function skyline(g: G, x: number, base: number, w: number, h: number, salt: number, color: string, lit: number): void {
  let at = x, i = salt;
  const r = () => { i = (i * 9301 + 49297) % 233280; return i / 233280; };
  while (at < x + w) {
    const bw = w * (0.05 + r() * 0.07), bh = h * (0.35 + r() * 0.65), top = base - bh, kind = r();
    g.fillStyle = color; g.fillRect(at, top, bw + 1, bh);
    if (kind < 0.3) { g.beginPath(); g.moveTo(at, top); g.lineTo(at + bw / 2, top - bw * 0.7); g.lineTo(at + bw, top); g.fill(); }
    else if (kind < 0.5) { g.fillRect(at + bw * 0.3, top - bw * 0.5, bw * 0.4, bw * 0.4); g.beginPath(); g.moveTo(at + bw * 0.25, top - bw * 0.5); g.lineTo(at + bw * 0.5, top - bw * 0.8); g.lineTo(at + bw * 0.75, top - bw * 0.5); g.fill(); g.fillRect(at + bw * 0.34, top - bw * 0.2, 2, bw * 0.2); g.fillRect(at + bw * 0.62, top - bw * 0.2, 2, bw * 0.2); }
    else if (kind < 0.6) g.fillRect(at + bw * 0.48, top - bh * 0.3, 2, bh * 0.3);
    const cell = Math.max(5, w * 0.012);
    for (let yy = top + cell; yy < base - cell; yy += cell * 1.5) for (let xx = at + cell * 0.6; xx < at + bw - cell; xx += cell * 1.3) if (r() < lit) { g.fillStyle = r() < 0.8 ? 'rgb(255 206 120 / 0.75)' : 'rgb(180 205 255 / 0.6)'; g.fillRect(xx, yy, cell * 0.55, cell * 0.75); }
    at += bw;
  }
}
export function night(g: G, w: number, h: number, top = '#070a18', low = '#22315a'): void { const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, top); s.addColorStop(1, low); g.fillStyle = s; g.fillRect(0, 0, w, h); }
export function shaft(g: G, x1: number, x2: number, y: number, x3: number, x4: number, y2: number, color: string, a: number): void {
  const f = g.createLinearGradient(0, y, 0, y2); f.addColorStop(0, alpha(color, a)); f.addColorStop(1, alpha(color, 0));
  g.fillStyle = f; g.beginPath(); g.moveTo(x1, y); g.lineTo(x2, y); g.lineTo(x4, y2); g.lineTo(x3, y2); g.fill();
}
/** Riveted steel plate. */
export function plate(g: G, x: number, y: number, w: number, h: number, tone = 1): void {
  const f = g.createLinearGradient(x, y, x + w, y + h); f.addColorStop(0, `rgb(${46 * tone} ${56 * tone} ${84 * tone})`); f.addColorStop(0.5, `rgb(${26 * tone} ${33 * tone} ${54 * tone})`); f.addColorStop(1, `rgb(${15 * tone} ${19 * tone} ${34 * tone})`);
  g.fillStyle = f; g.fillRect(x, y, w, h);
  g.fillStyle = 'rgb(190 210 255 / 0.1)'; g.fillRect(x, y, w, 2); g.fillRect(x, y, 2, h); g.fillStyle = 'rgb(0 0 0 / 0.45)'; g.fillRect(x, y + h - 3, w, 3); g.fillRect(x + w - 3, y, 3, h);
}
export function rivet(g: G, x: number, y: number, r: number): void {
  g.fillStyle = 'rgb(0 0 0 / 0.5)'; g.beginPath(); g.arc(x + r * 0.3, y + r * 0.4, r * 1.15, 0, 7); g.fill();
  const f = g.createRadialGradient(x - r * 0.4, y - r * 0.5, 0, x, y, r); f.addColorStop(0, '#b3c2e6'); f.addColorStop(0.5, '#56648b'); f.addColorStop(1, '#232b45'); g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}

/* ---------- reading a rhythm or a tune ---------- */
export interface Mark { /** 0..1 along the tape. */ x: number; /** 0 low .. 1 high. */ y: number; color: string; a: number; shape?: 'dot' | 'boot' | 'cross' | 'jump' | 'slide' | 'step' | 'still'; big?: number }
/** A ribbon of smoke on which sounds are written while they are heard. */
export function tape(g: G, x: number, y: number, w: number, h: number, beats: number, head: number | null, marks: Mark[], color: string, title: string): void {
  g.fillStyle = 'rgb(5 7 16 / 0.62)'; g.beginPath(); g.roundRect(x, y, w, h, h * 0.18); g.fill(); g.strokeStyle = alpha(color, 0.55); g.lineWidth = 1.5; g.stroke();
  for (let i = 0; i < beats; i++) { const bx = x + w * ((i + 0.5) / beats); g.fillStyle = alpha(NOIR.moon, i % 4 === 0 ? 0.2 : 0.09); g.fillRect(bx - 0.75, y + h * 0.14, 1.5, h * 0.72); }
  g.font = '700 ' + Math.max(12, h * 0.15) + 'px ' + UI; g.textAlign = 'left'; g.textBaseline = 'middle';
  if (title) { const tw = g.measureText(title).width; g.fillStyle = '#0b0f20'; g.beginPath(); g.roundRect(x + 12, y - 12, tw + 18, 24, 12); g.fill(); g.strokeStyle = alpha(color, 0.8); g.stroke(); g.fillStyle = color; g.fillText(title, x + 21, y + 0.5); }
  if (head !== null && head >= -0.5 && head <= beats) { const hx = x + w * ((head + 0.5) / beats); if (hx > x && hx < x + w) { g.globalCompositeOperation = 'lighter'; const f = g.createLinearGradient(hx - 26, 0, hx + 3, 0); f.addColorStop(0, alpha(color, 0)); f.addColorStop(1, alpha(color, 0.4)); g.fillStyle = f; g.fillRect(Math.max(x, hx - 26), y + 3, Math.min(29, hx - x), h - 6); g.globalCompositeOperation = 'source-over'; } }
  for (const m of marks) if (m.a > 0.02) {
    const mx = x + w * m.x, my = y + h * (0.8 - m.y * 0.6), r = h * 0.085 * (m.big ?? 1);
    g.globalCompositeOperation = 'lighter'; glow(g, mx, my, r * 3.6, m.color, 0.5 * m.a); g.globalCompositeOperation = 'source-over';
    g.globalAlpha = clamp(m.a); glyph(g, m.shape ?? 'dot', mx, my, r, m.color); g.globalAlpha = 1;
  }
}
export function glyph(g: G, shape: NonNullable<Mark['shape']>, x: number, y: number, r: number, color: string): void {
  g.fillStyle = g.strokeStyle = color; g.lineCap = g.lineJoin = 'round'; g.lineWidth = r * 0.55;
  if (shape === 'dot') { g.beginPath(); g.ellipse(x, y, r * 1.1, r * 0.85, -0.35, 0, 7); g.fill(); g.lineWidth = r * 0.28; g.beginPath(); g.moveTo(x + r * 0.95, y - r * 0.2); g.lineTo(x + r * 0.95, y - r * 2.6); g.stroke(); }
  else if (shape === 'boot') { g.beginPath(); g.ellipse(x - r * 0.1, y - r * 0.5, r * 0.7, r * 1.05, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(x - r * 0.1, y + r * 1.1, r * 0.55, r * 0.45, 0, 0, 7); g.fill(); }
  else if (shape === 'cross') { g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke(); }
  else if (shape === 'jump') { g.beginPath(); g.moveTo(x - r * 1.3, y + r * 0.8); g.quadraticCurveTo(x, y - r * 2, x + r * 1.2, y + r * 0.5); g.moveTo(x + r * 0.3, y + r * 0.4); g.lineTo(x + r * 1.25, y + r * 0.7); g.lineTo(x + r * 1.4, y - r * 0.4); g.stroke(); }
  else if (shape === 'slide') { g.beginPath(); g.moveTo(x - r * 1.3, y - r * 0.8); g.quadraticCurveTo(x, y + r * 2, x + r * 1.2, y - r * 0.5); g.moveTo(x + r * 0.3, y - r * 0.4); g.lineTo(x + r * 1.25, y - r * 0.7); g.lineTo(x + r * 1.4, y + r * 0.4); g.stroke(); }
  else if (shape === 'step') { g.beginPath(); g.moveTo(x - r * 1.2, y); g.lineTo(x + r, y); g.moveTo(x + r * 0.2, y - r * 0.8); g.lineTo(x + r * 1.1, y); g.lineTo(x + r * 0.2, y + r * 0.8); g.stroke(); }
  else { g.beginPath(); g.moveTo(x - r * 0.5, y - r); g.lineTo(x - r * 0.5, y + r); g.moveTo(x + r * 0.5, y - r); g.lineTo(x + r * 0.5, y + r); g.stroke(); }
}

/* ---------- meters ---------- */
/** An eye that opens as the house wakes up. */
export function eye(g: G, x: number, y: number, r: number, noise: number, t: number): void {
  const open = 0.3 + ease.out(noise) * 0.7, c = noise < 0.4 ? NOIR.moon : noise < 0.7 ? NOIR.gold : NOIR.hot, hgt = r * 0.72 * open, word = noise < 0.4 ? 'Quiet' : noise < 0.7 ? 'Someone stirs' : 'Nearly caught';
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgb(5 7 16 / 0.6)'; g.beginPath(); g.roundRect(-r * 1.35, -r * 0.95, r * 2.7 + r * 4.9, r * 1.9, r * 0.95); g.fill();
  g.globalCompositeOperation = 'lighter'; glow(g, 0, 0, r * 2, c, 0.12 + noise * 0.5); g.globalCompositeOperation = 'source-over';
  g.beginPath(); g.moveTo(-r, 0); g.quadraticCurveTo(0, -hgt * 1.7, r, 0); g.quadraticCurveTo(0, hgt * 1.7, -r, 0); g.closePath(); g.fillStyle = '#f4efe2'; g.fill();
  g.save(); g.clip(); const lx = Math.sin(t * 0.8) * r * 0.25 * open; g.fillStyle = noise < 0.4 ? '#4f6aa8' : noise < 0.7 ? '#b27c33' : NOIR.red; g.beginPath(); g.arc(lx, 0, r * 0.46, 0, 7); g.fill(); g.fillStyle = NOIR.ink; g.beginPath(); g.arc(lx, 0, r * 0.22, 0, 7); g.fill(); g.restore();
  g.strokeStyle = c; g.lineWidth = r * 0.12; g.stroke();
  g.fillStyle = c; g.font = '700 ' + Math.max(12, r * 0.62) + 'px ' + UI; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(word, r * 1.4, -r * 0.24);
  g.fillStyle = 'rgb(255 255 255 / 0.16)'; g.fillRect(r * 1.4, r * 0.34, r * 4.2, r * 0.2); g.fillStyle = c; g.fillRect(r * 1.4, r * 0.34, r * 4.2 * noise, r * 0.2);
  g.restore();
}

/* ---------- the patrol: footsteps outside, then a torch ---------- */
export class Patrol {
  state: 'away' | 'coming' | 'here' | 'leaving' = 'away';
  t = 0; side = 1; private wait: number; private step = 0; private slips = 0; seen = 0;
  constructor(private c: Ctx, first: number, private every: [number, number]) { this.wait = first; }
  get danger(): boolean { return this.state === 'here'; }
  /** 0 away .. 1 in the doorway. */
  get near(): number { return this.state === 'coming' ? clamp(this.t / 3) : this.state === 'here' ? 1 : this.state === 'leaving' ? clamp(1 - this.t / 1.6) : 0; }
  update(dt: number): void {
    const { host } = this.c; this.t += dt;
    if (this.state === 'away' && this.t > this.wait) { this.go('coming'); this.side = host.rng.chance(0.5) ? 1 : -1; this.step = 0; host.caption('Footsteps, from the ' + (this.side > 0 ? 'right' : 'left')); if (this.seen++ < 2) host.prompt('Footsteps. Hands off when the light comes.'); }
    if (this.state === 'coming' || this.state === 'leaving') {
      if (this.t >= this.step * 0.5) { this.step++; const k = this.near; host.audio.play('kit:acoustic', { note: this.step % 2 ? 41 : 43, velocity: 0.35 + k * 0.4, gain: 0.25 + k * 0.45, pan: this.side * (1 - k) * 0.9 * (this.state === 'coming' ? 1 : -1), pitch: -4 }); }
      if (this.state === 'coming' && this.t >= 3) { this.go('here'); this.slips = 0; host.audio.play('fx:suspense', { gain: 0.16 }); host.caption('He stops. A torch clicks on'); }
      if (this.state === 'leaving' && this.t >= 1.6) { this.go('away'); this.wait = host.rng.range(...this.every); }
    } else if (this.state === 'here' && this.t >= 2.4) { this.go('leaving'); this.step = 0; host.caption('He walks on'); if (this.slips === 0) this.c.heist.score += 50; if (this.seen <= 2) host.prompt(null); }
  }
  /** Something moved. True when it was heard. */
  disturb(amount: number): boolean { if (this.state !== 'here' || this.t < 0.4) return false; if (++this.slips === 1) this.c.slip(amount, 'He heard that'); else this.c.slip(amount * 0.25, 'He heard that', false); return true; }
  private go(s: Patrol['state']): void { this.state = s; this.t = 0; }
  /** Frosted glass with his shadow in it. */
  window(g: G, x: number, y: number, w: number, h: number, time: number): void {
    const n = this.near, k = this.side * (1 - n) * (this.state === 'leaving' ? -1 : 1);
    g.save(); g.beginPath(); g.roundRect(x, y, w, h, [w * 0.5, w * 0.5, 4, 4]); g.fillStyle = '#0a0f20'; g.fill(); g.clip();
    const f = g.createLinearGradient(x, y, x, y + h); f.addColorStop(0, '#1c2950'); f.addColorStop(1, '#2f447c'); g.fillStyle = f; g.fillRect(x, y, w, h);
    if (n > 0) { const gx = x + w / 2 + k * w * 0.8; g.globalCompositeOperation = 'lighter'; glow(g, gx, y + h * 0.55, w * 1.2, NOIR.gold, 0.35 + n * 0.45); g.globalCompositeOperation = 'source-over'; guard(g, gx, y + h * 1.06, h * 0.86, { t: time, face: this.side > 0 ? -1 : 1, walk: time * 1, stride: this.state === 'here' ? 0 : 1, shadow: true, light: '#0a0d1a', lantern: false }); }
    g.strokeStyle = 'rgb(10 14 28 / 0.85)'; g.lineWidth = Math.max(3, w * 0.035); g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); g.moveTo(x, y + h * 0.4); g.lineTo(x + w, y + h * 0.4); g.moveTo(x, y + h * 0.7); g.lineTo(x + w, y + h * 0.7); g.stroke();
    g.fillStyle = 'rgb(255 255 255 / 0.05)'; g.beginPath(); g.moveTo(x, y + h * 0.5); g.lineTo(x + w * 0.7, y); g.lineTo(x + w * 0.9, y); g.lineTo(x, y + h * 0.7); g.fill();
    g.restore();
    g.strokeStyle = '#5b4a32'; g.lineWidth = Math.max(4, w * 0.05); g.beginPath(); g.roundRect(x, y, w, h, [w * 0.5, w * 0.5, 4, 4]); g.stroke(); g.strokeStyle = 'rgb(255 226 163 / 0.25)'; g.lineWidth = 1.5; g.stroke();
  }
  /** The beam that comes through and searches the room. */
  light(g: G, fromX: number, fromY: number, a: Area): void {
    if (!this.danger) return;
    const k = Math.min(1, this.t * 4, (2.4 - this.t) * 4), { host } = this.c, aim = a.cx + Math.sin(this.t * 2.2 - 1.2) * a.w * 0.3 * (host.calm ? 0.4 : 1), len = a.h * 1.1, { w, h } = host.size;
    g.fillStyle = 'rgb(3 4 10 / ' + 0.42 * k + ')'; g.fillRect(0, 0, w, h);
    g.save(); g.globalCompositeOperation = 'lighter';
    const f = g.createLinearGradient(fromX, fromY, aim, fromY + len); f.addColorStop(0, alpha(NOIR.pale, 0.5 * k)); f.addColorStop(1, alpha(NOIR.pale, 0.03 * k)); g.fillStyle = f;
    g.beginPath(); g.moveTo(fromX - 8, fromY); g.lineTo(aim - a.w * 0.13, fromY + len); g.lineTo(aim + a.w * 0.13, fromY + len); g.lineTo(fromX + 8, fromY); g.fill(); g.restore();
    label(g, 'Hold still', a.cx, a.y + a.h * 0.13, a.phone ? 26 : 44, { font: FONT, color: NOIR.pale });
  }
}

/* ---------- treasure ---------- */
const DRAW: Record<string, (g: G, t: number) => void> = {
  diamond(g, t) { const f = g.createLinearGradient(-30, -30, 30, 30); f.addColorStop(0, '#f4faff'); f.addColorStop(0.5, '#8fb7ff'); f.addColorStop(1, '#3a5fd0'); g.fillStyle = f; g.beginPath(); g.moveTo(-34, -12); g.lineTo(-20, -30); g.lineTo(20, -30); g.lineTo(34, -12); g.lineTo(0, 34); g.closePath(); g.fill(); g.strokeStyle = 'rgb(255 255 255 / 0.8)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-34, -12); g.lineTo(34, -12); g.moveTo(-20, -30); g.lineTo(-11, -12); g.lineTo(0, 34); g.lineTo(11, -12); g.lineTo(20, -30); g.moveTo(-11, -12); g.lineTo(0, -30); g.lineTo(11, -12); g.stroke(); g.globalAlpha = 0.4 + 0.4 * Math.sin(t * 3); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-20, -30); g.lineTo(0, -30); g.lineTo(-11, -12); g.fill(); g.globalAlpha = 1; },
  violin(g) { g.rotate(0.35); g.fillStyle = '#8a3d16'; for (const [y, r] of [[14, 17], [-6, 13]]) { g.beginPath(); g.ellipse(0, y, r, 14, 0, 0, 7); g.fill(); } g.fillStyle = '#c0672a'; g.beginPath(); g.ellipse(-3, 13, 12, 10, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(-2, -7, 9, 9, 0, 0, 7); g.fill(); g.fillStyle = '#1d1009'; g.fillRect(-2.5, -46, 5, 50); g.beginPath(); g.arc(0, -47, 5, 0, 7); g.fill(); g.fillRect(-5, 12, 10, 3); g.strokeStyle = '#ffe2a3'; g.lineWidth = 0.7; for (const x of [-1.5, 0, 1.5]) { g.beginPath(); g.moveTo(x, -42); g.lineTo(x, 22); g.stroke(); } g.strokeStyle = '#1d1009'; g.lineWidth = 1.8; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 7, 4); g.quadraticCurveTo(s * 11, 10, s * 7, 17); g.stroke(); } },
  egg(g) { const f = g.createRadialGradient(-10, -14, 2, 0, 0, 40); f.addColorStop(0, '#e6fbff'); f.addColorStop(0.5, '#5fb7c9'); f.addColorStop(1, '#17495f'); g.fillStyle = f; g.beginPath(); g.ellipse(0, -2, 23, 31, 0, 0, 7); g.fill(); g.strokeStyle = NOIR.gold; g.lineWidth = 2.4; for (const y of [-14, 0, 14]) { g.beginPath(); g.ellipse(0, y, 23 * Math.sqrt(1 - ((y + 2) / 31) ** 2), 5, 0, 0, Math.PI); g.stroke(); } g.fillStyle = NOIR.pale; for (let i = -2; i <= 2; i++) { g.beginPath(); g.arc(i * 8, 5 - Math.abs(i), 2, 0, 7); g.fill(); } g.fillStyle = NOIR.gold; g.beginPath(); g.moveTo(-14, 36); g.lineTo(14, 36); g.lineTo(7, 28); g.lineTo(-7, 28); g.fill(); },
  crown(g) { const f = g.createLinearGradient(0, -26, 0, 24); f.addColorStop(0, '#ffe9b0'); f.addColorStop(1, '#b77920'); g.fillStyle = f; g.beginPath(); g.moveTo(-32, 20); g.lineTo(-36, -16); g.lineTo(-17, 2); g.lineTo(0, -28); g.lineTo(17, 2); g.lineTo(36, -16); g.lineTo(32, 20); g.closePath(); g.fill(); g.fillStyle = '#8a5516'; g.fillRect(-32, 13, 64, 8); g.fillStyle = NOIR.red; for (const x of [-20, 0, 20]) { g.beginPath(); g.arc(x, 17, 3.2, 0, 7); g.fill(); } g.fillStyle = '#cfe4ff'; for (const [x, y] of [[-36, -18], [0, -30], [36, -18]]) { g.beginPath(); g.arc(x, y, 4.4, 0, 7); g.fill(); } },
  mask(g) { const f = g.createLinearGradient(-26, 0, 26, 0); f.addColorStop(0, '#fff6df'); f.addColorStop(1, '#c49a5b'); g.fillStyle = f; g.beginPath(); g.moveTo(-28, -24); g.quadraticCurveTo(0, -36, 28, -24); g.quadraticCurveTo(28, 20, 0, 34); g.quadraticCurveTo(-28, 20, -28, -24); g.fill(); g.fillStyle = '#1c0d10'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 11, -9, 7, 3.6, s * -0.35, 0, Math.PI, true); g.fill(); } g.beginPath(); g.moveTo(-15, 7); g.quadraticCurveTo(0, 11, 15, 7); g.quadraticCurveTo(0, 32, -15, 7); g.fill(); g.fillStyle = NOIR.red; g.beginPath(); g.arc(-17, 3, 3, 0, 7); g.arc(17, 3, 3, 0, 7); g.fill(); },
  cat(g, t) { g.fillStyle = '#1b1430'; g.strokeStyle = '#7a63c9'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-15, 34); g.quadraticCurveTo(-22, 8, -9, -4); g.lineTo(-13, -30); g.lineTo(-4, -22); g.lineTo(5, -22); g.lineTo(14, -30); g.lineTo(11, -4); g.quadraticCurveTo(22, 10, 16, 34); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(16, 32); g.quadraticCurveTo(34, 28, 27, 10); g.lineWidth = 5; g.strokeStyle = '#1b1430'; g.stroke(); g.fillStyle = '#ffd23f'; const b = t % 4 < 0.15 ? 0.2 : 1; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(0.5 + s * 5, -13, 3, 3 * b, 0, 0, 7); g.fill(); } g.fillStyle = NOIR.gold; g.fillRect(-9, -5, 19, 3.4); },
  music(g) { g.rotate(-0.08); g.fillStyle = '#f3e3bd'; g.beginPath(); g.moveTo(-25, -32); g.lineTo(24, -34); g.lineTo(27, 30); g.lineTo(-22, 34); g.closePath(); g.fill(); g.strokeStyle = '#6b4c2a'; g.lineWidth = 0.7; for (let s = 0; s < 3; s++) for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-20, -23 + s * 18 + i * 2.4); g.lineTo(21, -24 + s * 18 + i * 2.4); g.stroke(); } g.fillStyle = '#2b1a10'; for (const [x, y] of [[-14, -18], [-5, -22], [5, -16], [14, -21], [-12, 0], [0, -4], [11, 2], [-8, 17], [6, 14]]) { g.beginPath(); g.ellipse(x, y, 2.6, 1.9, -0.4, 0, 7); g.fill(); g.fillRect(x + 1.8, y - 9, 0.9, 9); } g.fillStyle = NOIR.red; g.beginPath(); g.arc(18, 25, 5, 0, 7); g.fill(); },
  clock(g, t) { g.fillStyle = '#6d4215'; g.beginPath(); g.roundRect(-22, -20, 44, 54, [22, 22, 4, 4]); g.fill(); g.fillStyle = '#fbf2d8'; g.beginPath(); g.arc(0, -2, 17, 0, 7); g.fill(); g.strokeStyle = NOIR.gold; g.lineWidth = 3; g.stroke(); g.fillStyle = '#2b1a10'; for (let i = 0; i < 13; i++) { const a = (i / 13) * Math.PI * 2; g.beginPath(); g.arc(Math.sin(a) * 13, -2 - Math.cos(a) * 13, 1.1, 0, 7); g.fill(); } g.strokeStyle = '#2b1a10'; g.lineWidth = 2; for (const [a, l] of [[t * 0.6, 11], [t * 0.05 + 1, 7]]) { g.beginPath(); g.moveTo(0, -2); g.lineTo(Math.sin(a) * l, -2 - Math.cos(a) * l); g.stroke(); } g.fillStyle = NOIR.gold; g.beginPath(); g.arc(Math.sin(t * 3) * 6, 25, 4, 0, 7); g.fill(); },
  vase(g) { const f = g.createLinearGradient(-24, 0, 24, 0); f.addColorStop(0, '#fdfdff'); f.addColorStop(0.6, '#c3d2ea'); f.addColorStop(1, '#6d82ab'); g.fillStyle = f; g.beginPath(); g.moveTo(-9, -34); g.quadraticCurveTo(-4, -22, -9, -16); g.quadraticCurveTo(-32, 4, -10, 34); g.lineTo(10, 34); g.quadraticCurveTo(32, 4, 9, -16); g.quadraticCurveTo(4, -22, 9, -34); g.closePath(); g.fill(); g.strokeStyle = '#2f56a8'; g.lineWidth = 2; for (const y of [-12, 22]) { g.beginPath(); g.ellipse(0, y, y < 0 ? 12 : 15, 3, 0, 0, Math.PI); g.stroke(); } g.beginPath(); g.moveTo(-14, 8); g.bezierCurveTo(-8, -6, -2, 18, 4, 4); g.bezierCurveTo(8, -4, 12, 6, 14, 10); g.stroke(); },
  key(g) { g.rotate(-0.6); g.strokeStyle = NOIR.gold; g.fillStyle = NOIR.gold; g.lineWidth = 6; g.beginPath(); g.arc(0, -22, 11, 0, 7); g.stroke(); g.fillRect(-3, -11, 6, 46); g.fillRect(3, 20, 12, 5); g.fillRect(3, 29, 9, 5); g.fillStyle = '#fff0c4'; g.fillRect(-1.5, -9, 1.6, 42); g.fillStyle = NOIR.red; g.beginPath(); g.arc(0, -22, 4, 0, 7); g.fill(); },
};
export function treasure(g: G, id: string, x: number, y: number, size: number, t: number, ghost = false): void {
  g.save(); g.translate(x, y); g.scale(size / 80, size / 80);
  if (ghost) { g.globalAlpha *= 0.16; g.filter = 'brightness(0) invert(1)'; }
  (DRAW[id] ?? DRAW.diamond)(g, t); g.restore();
}
export { ease, lerp };
