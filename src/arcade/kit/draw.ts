/** 2D drawing helpers shared by games and cabinet posters. */
import type { GameHost } from '../types';

export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Move towards a target at a rate that does not depend on frame time. */
export const damp = (a: number, b: number, rate: number, dt: number): number => lerp(a, b, 1 - Math.exp(-rate * dt));
export const ease = {
  out: (t: number): number => 1 - (1 - clamp(t)) ** 3,
  inOut: (t: number): number => { const x = clamp(t); return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; },
  back: (t: number): number => { const x = clamp(t) - 1; return 1 + 2.7 * x ** 3 + 1.7 * x ** 2; },
  /** 0 to 1 to 0. */
  bump: (t: number): number => Math.sin(Math.PI * clamp(t)),
};
/** '#rrggbb' with alpha. */
export function alpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  return 'rgb(' + (n >> 16) + ' ' + ((n >> 8) & 255) + ' ' + (n & 255) + ' / ' + clamp(a).toFixed(3) + ')';
}
export function mixHex(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1, 7), 16), y = parseInt(b.slice(1, 7), 16);
  return '#' + [16, 8, 0].map((s) => Math.round(lerp((x >> s) & 255, (y >> s) & 255, clamp(t))).toString(16).padStart(2, '0')).join('');
}

/** A canvas that fills the stage at the right density. begin() clears it and gives a context in css pixels. */
export function stageCanvas(host: GameHost): { canvas: HTMLCanvasElement; g: CanvasRenderingContext2D; begin(clear?: boolean): CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  host.stage.append(canvas);
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  return {
    canvas, g,
    begin(clear = true) {
      const { w, h, dpr } = host.size, W = Math.round(w * dpr), H = Math.round(h * dpr);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      if (clear) g.clearRect(0, 0, w, h);
      return g;
    },
  };
}

const sprites = new Map<string, HTMLCanvasElement>();
/** Soft light, much cheaper than shadowBlur. Use with globalCompositeOperation 'lighter'. */
export function glow(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, strength = 1): void {
  let s = sprites.get(color);
  if (!s) {
    s = document.createElement('canvas'); s.width = s.height = 128;
    const c = s.getContext('2d') as CanvasRenderingContext2D, f = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    f.addColorStop(0, alpha(color, 1)); f.addColorStop(0.25, alpha(color, 0.45)); f.addColorStop(0.6, alpha(color, 0.1)); f.addColorStop(1, alpha(color, 0));
    c.fillStyle = f; c.fillRect(0, 0, 128, 128);
    if (sprites.size > 200) sprites.clear();
    sprites.set(color, s);
  }
  const old = g.globalAlpha;
  g.globalAlpha = old * clamp(strength);
  g.drawImage(s, x - r, y - r, r * 2, r * 2);
  g.globalAlpha = old;
}

export interface Bit { x: number; y: number; vx: number; vy: number; life: number; age: number; size: number; color: string; gravity: number; drag: number; spin: number; shape: 'dot' | 'spark' | 'square' | 'ring' }
/** Pooled particles. */
export class Particles {
  readonly list: Bit[] = [];
  constructor(private max = 400) {}
  add(b: Partial<Bit> & { x: number; y: number }): void {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ vx: 0, vy: 0, life: 0.6, age: 0, size: 4, color: '#ffffff', gravity: 0, drag: 0, spin: 0, shape: 'dot', ...b });
  }
  burst(x: number, y: number, count: number, o: Partial<Bit> & { speed?: number; from?: number; to?: number; random?: () => number } = {}): void {
    const { speed = 200, from = 0, to = Math.PI * 2, random = Math.random, ...bit } = o;
    for (let i = 0; i < count; i++) {
      const a = lerp(from, to, random()), v = speed * (0.35 + 0.65 * random());
      this.add({ ...bit, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: (bit.life ?? 0.6) * (0.6 + 0.4 * random()), size: (bit.size ?? 4) * (0.6 + 0.7 * random()) });
    }
  }
  update(dt: number): void {
    let n = 0;
    for (const p of this.list) {
      p.age += dt;
      if (p.age >= p.life) continue;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k + p.gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      this.list[n++] = p;
    }
    this.list.length = n;
  }
  draw(g: CanvasRenderingContext2D): void {
    for (const p of this.list) {
      const t = 1 - p.age / p.life;
      g.globalAlpha = t; g.fillStyle = g.strokeStyle = p.color;
      if (p.shape === 'spark') { g.lineWidth = p.size * 0.5 * t; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045); g.stroke(); }
      else if (p.shape === 'ring') { g.lineWidth = 2.5 * t; g.beginPath(); g.arc(p.x, p.y, p.size * (2 - t) * 2, 0, 7); g.stroke(); }
      else if (p.shape === 'square') { g.save(); g.translate(p.x, p.y); g.rotate(p.spin * p.age); g.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7); g.restore(); }
      else { g.beginPath(); g.arc(p.x, p.y, p.size * t, 0, 7); g.fill(); }
    }
    g.globalAlpha = 1;
  }
}
/** Camera shake that respects reduced motion. add 0..1, read x, y, roll. */
export class Shake {
  private power = 0; private t = 0;
  x = 0; y = 0; roll = 0;
  constructor(private host: Pick<GameHost, 'calm'>) {}
  add(v: number): void { this.power = Math.min(1, this.power + v); }
  update(dt: number, size = 14): void {
    this.t += dt; this.power = Math.max(0, this.power - dt * 1.8);
    const p = this.host.calm ? 0 : this.power * this.power;
    this.x = Math.sin(this.t * 61) * p * size; this.y = Math.sin(this.t * 47 + 2) * p * size; this.roll = Math.sin(this.t * 39 + 1) * p * 0.03;
  }
}
/** Text with a dark edge so it reads on anything. */
export function label(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, o: { color?: string; font?: string; align?: CanvasTextAlign; weight?: number; edge?: string } = {}): void {
  g.font = (o.weight ?? 800) + ' ' + size + 'px ' + (o.font ?? 'ui-rounded, system-ui, sans-serif');
  g.textAlign = o.align ?? 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = Math.max(2, size * 0.22); g.strokeStyle = o.edge ?? 'rgb(6 5 18 / 0.75)'; g.strokeText(text, x, y);
  g.fillStyle = o.color ?? '#ffffff'; g.fillText(text, x, y);
}
/** Centre of pad i (0 = bottom left) in a square 4x4 board. */
export const padCell = (pad: number, x: number, y: number, size: number): { x: number; y: number; s: number } => ({ x: x + ((pad % 4) + 0.5) * (size / 4), y: y + (3 - Math.floor(pad / 4) + 0.5) * (size / 4), s: size / 4 });
