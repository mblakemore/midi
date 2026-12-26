/** Flat drawings over the 3D stage: crowd meter, words for each hit, the build and effect gauges. */
import type { GameHost } from '../../types';
import { alpha, clamp, ease, glow, label, Particles, stageCanvas } from '../../kit/draw';
import { ENCORE_AT } from './logic';

export interface OverlayState {
  hype: number | null; encore: boolean | null; fever: boolean;
  build: { fill: number; left: number; soon: number } | null;
  hold: { held: number; left: number; soon: number; down: boolean; name: string } | null;
  /** Lines at the top during rehearsal. */
  lesson: { title: string; sub: string; parts: number; at: number; passed: boolean[]; progress: number } | null;
  pulse: number;
}
export class Overlay {
  private view; private bits = new Particles(360); private pops: { x: number; y: number; text: string; color: string; age: number; size: number }[] = [];
  private shown = 0.4;
  constructor(private host: GameHost, private colors: [string, string]) { this.view = stageCanvas(host); this.view.canvas.style.pointerEvents = 'none'; }
  private get k(): number { return this.host.safe.w < 520 ? 0.66 : 1; }
  pop(x: number, y: number, text: string, color: string, size = 26): void { size *= this.k; y += (1 - this.k) * 40; this.pops = [...this.pops.filter((p) => Math.abs(p.x - x) > 40 || Math.abs(p.y - y) > 40).slice(-5), { x, y, text, color, age: 0, size }]; }
  burst(x: number, y: number, color: string, strong: boolean): void {
    if (this.host.calm) { this.bits.add({ x, y, color, shape: 'ring', size: 22, life: 0.3 }); return; }
    this.bits.add({ x, y, color, shape: 'ring', size: (strong ? 34 : 22) * this.k, life: 0.34 });
    this.bits.burst(x, y, strong ? 16 : 8, { color, speed: (strong ? 420 : 260) * this.k, shape: 'spark', size: 5, life: 0.42, drag: 3, gravity: 500, random: this.host.rng });
  }
  private gauge(g: CanvasRenderingContext2D, x: number, y: number, r: number, v: number, color: string, big: string, small: string, live: boolean): void {
    glow(g, x, y, r * 2.3, color, live ? 0.4 + 0.3 * v : 0.2);
    g.fillStyle = 'rgb(9 7 20 / 0.82)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.lineWidth = r * 0.2; g.lineCap = 'round'; g.strokeStyle = 'rgb(255 255 255 / 0.16)'; g.beginPath(); g.arc(x, y, r * 0.84, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
    if (v > 0.01) { g.strokeStyle = color; g.beginPath(); g.arc(x, y, r * 0.84, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * clamp(v))); g.stroke(); }
    label(g, big, x, y - r * 0.04, r * 0.62, { font: this.host.palette.font }); label(g, small, x, y + r * 0.56, Math.max(11, r * 0.25), { font: this.host.palette.font, color: '#e6e0ff' });
  }
  draw(s: OverlayState, dt: number): void {
    const { host } = this, g = this.view.begin(), f = host.safe, font = host.palette.font, small = f.w < 520, cx = f.x + f.w / 2;
    this.bits.update(dt); g.globalCompositeOperation = 'lighter'; this.bits.draw(g); g.globalCompositeOperation = 'source-over';
    for (const p of this.pops) {
      p.age += dt; const t = p.age / 0.75; if (t >= 1) continue;
      g.globalAlpha = Math.min(1, (1 - t) * 2.4);
      label(g, p.text, p.x, p.y - (host.calm ? 0 : ease.out(t) * 26), p.size * (host.calm ? 1 : 0.8 + 0.2 * ease.back(Math.min(1, t * 5))), { color: p.color, font });
    }
    this.pops = this.pops.filter((p) => p.age < 0.75); g.globalAlpha = 1;

    if (s.hype !== null) {
      this.shown += (s.hype - this.shown) * Math.min(1, dt * 7);
      const h = Math.min(300, f.h * (small ? 0.5 : 0.46)), w = small ? 11 : 15, x = f.x + (small ? 12 : 30), y = f.y + f.h * (small ? 0.62 : 0.5) - h / 2, v = clamp(this.shown), low = v < 0.18, ready = v >= ENCORE_AT;
      const color = low ? '#ff4d5e' : ready ? this.colors[0] : this.colors[1];
      g.fillStyle = 'rgb(9 7 20 / 0.72)'; g.beginPath(); g.roundRect(x - 4, y - 4, w + 8, h + 8, w); g.fill();
      const grad = g.createLinearGradient(0, y + h, 0, y); grad.addColorStop(0, alpha(color, 0.75)); grad.addColorStop(1, color);
      glow(g, x + w / 2, y + h * (1 - v), w * (2.4 + s.pulse), color, 0.75); g.fillStyle = grad; g.beginPath(); g.roundRect(x, y + h * (1 - v), w, Math.max(w * 0.6, h * v), w / 2); g.fill();
      const ly = y + h * (1 - ENCORE_AT); g.fillStyle = '#ffffff'; g.fillRect(x - 5, ly - 1, w + 10, 2.5);
      if (s.encore !== false) label(g, small ? '★' : ready ? '★ Encore!' : '★ Encore', x + w + 9, ly, small ? 14 : 14, { align: 'left', font, color: ready ? '#ffe27a' : '#cfc8ee' });
      label(g, 'Crowd', small ? x - 5 : x + w / 2, y + h + 18, 12.5, { font, color: low ? '#ff9aa4' : '#e6e0ff', align: small ? 'left' : 'center' });
      if (s.fever) label(g, 'x2', x + w + 9, y + 8, 20, { align: 'left', font, color: '#ffe27a' });
    }
    const r = small ? 36 : 52, gy = small ? f.y + f.h * 0.36 : f.y + f.h * 0.34;
    if (s.build) { const x = small ? f.x + f.w - r - 10 : f.x + f.w - r - 34; this.gauge(g, x, gy, r, s.build.fill, this.colors[0], 'K1', s.build.soon > 0 ? 'in ' + Math.ceil(s.build.soon) : s.build.fill >= 1 ? 'Full!' : 'Drop in ' + Math.max(1, Math.ceil(s.build.left)), s.build.soon <= 0); if (s.build.soon <= 0 && s.build.fill < 1) label(g, 'Turn it!', x, gy - r - 14, small ? 14 : 18, { font, color: '#ffe27a' }); }
    if (s.hold) { const x = small ? f.x + r + 34 : f.x + r + 96; this.gauge(g, x, gy, r, s.hold.held, this.colors[1], 'B', s.hold.soon > 0 ? 'in ' + Math.ceil(s.hold.soon) : s.hold.name, s.hold.soon <= 0); if (s.hold.soon <= 0.3) label(g, s.hold.down ? 'Yes!' : 'Hold!', x, gy - r - 14, small ? 14 : 18, { font, color: '#ffe27a' }); }
    if (s.lesson) {
      const l = s.lesson, y = f.y + (small ? 84 : 24), tw = Math.min(f.w - 40, 460);
      label(g, l.title, cx, y, small ? 19 : 26, { font }); label(g, l.sub, cx, y + (small ? 22 : 28), small ? 13 : 16, { font, color: '#dcd4ff', weight: 650 });
      for (let i = 0; i < l.parts; i++) { const w = tw / l.parts - 6, x = cx - tw / 2 + (i * tw) / l.parts + 3, by = y + (small ? 38 : 48); g.fillStyle = 'rgb(255 255 255 / 0.2)'; g.beginPath(); g.roundRect(x, by, w, 7, 4); g.fill(); const v = l.passed[i] ? 1 : i === l.at ? l.progress : 0; if (v > 0) { g.fillStyle = l.passed[i] ? '#7ee787' : this.colors[0]; g.beginPath(); g.roundRect(x, by, Math.max(7, w * clamp(v)), 7, 4); g.fill(); } if (i === l.at) { g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x - 2, by - 2, w + 4, 11, 6); g.stroke(); } }
    }
  }
}
