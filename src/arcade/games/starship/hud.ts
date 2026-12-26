/** Light on the glass: grids, gauges and scopes. Everything the ear is asked to judge can also be read here. */
import { alpha, clamp, damp, ease, glow, label, stageCanvas } from '../../kit/draw';
import type { GameHost } from '../../types';
import { Checklist, Chord, Clamps, Dock, Field, Giant, MARKERS, type Mission, Repair, SPREAD, Shield, type Stage, Staging, Throttle, Tunnel } from './logic';
import type { Scene } from './scene';

export const SYSTEMS = ['Power', 'Fuel', 'Gyros', 'Cool', 'Air', 'Radio', 'Maps', 'Hatch'];
export const COLUMN = ['#59d0ff', '#9d8cff', '#ff7ac8', '#ffb347'];
const BLUE = '#7fd0ff', GOLD = '#ffc04d', GREEN = '#4df0a8', RED = '#ff6a5c', SOFT = '#c4d4f5';
interface Pop { text: string; color: string; x: number; y: number; size: number; age: number; life: number; free: boolean }

export class Glass {
  private view; private pops: Pop[] = []; private hot = new Float32Array(16); private bad = new Float32Array(16); private hull = 100; private white = 0; private red = 0; private count = { n: 0, age: 9 }; private chordHot = new Float32Array(16); private phase = 0; private wave = 0; private seen = 0; private last: Stage | null = null;
  constructor(private host: GameHost, private mission: Mission, private scene: Scene) { this.view = stageCanvas(host); this.view.canvas.style.pointerEvents = 'none'; }
  pop(text: string, color = '#ffffff', o: { x?: number; y?: number; size?: number; life?: number } = {}): void {
    const w = this.scene.window, s = this.host.safe, st = this.mission.stage, dy = st instanceof Chord ? 0.66 : st instanceof Dock ? -0.86 : st instanceof Checklist || st instanceof Repair ? 0.06 : st instanceof Throttle ? -0.45 : 0.34, y0 = w.y + w.half * dy, size = (o.size ?? 26) * (s.w < 560 ? 0.75 : 1), half = text.length * size * 0.3; if (o.x === undefined) for (const p of this.pops) if (!p.free) p.y -= size * 1.25;
    this.pops = this.pops.slice(-6); this.pops.push({ text, color, size, age: 0, life: o.life ?? 0.9, x: clamp(o.x ?? w.x, s.x + half, s.x + s.w - half), free: o.x !== undefined, y: clamp(o.y ?? y0, s.y + 34, s.y + s.h - 40) });
  }
  light(pad: number, ok = true): void { (ok ? this.hot : this.bad)[pad] = 1; }
  sing(pad: number): void { this.chordHot[pad] = 1; }
  tick(n: number): void { this.count = { n, age: 0 }; }
  flash(k = 1): void { this.white = Math.max(this.white, k); }
  hurt(): void { this.red = 1; }
  frame(dt: number, visible: number): void {
    const { host, mission } = this, g = this.view.begin(), s = host.safe, font = host.palette.font, phone = s.w < 560, u = phone ? 0.68 : clamp(s.h / 760, 0.75, 1.15), st = mission.stage;
    if (st !== this.last) { this.last = st; this.seen = 0; } this.seen += dt; this.count.age += dt;
    for (const a of [this.hot, this.bad, this.chordHot]) for (let i = 0; i < 16; i++) a[i] = Math.max(0, a[i] - dt * 2.4);
    if (this.white > 0) { g.fillStyle = alpha('#eaf4ff', (host.calm ? 0.35 : 0.85) * this.white); g.fillRect(0, 0, host.size.w, host.size.h); this.white = Math.max(0, this.white - dt * 1.3); }
    if (this.red > 0) { const { w, h } = host.size, f = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.65); f.addColorStop(0, alpha(RED, 0)); f.addColorStop(1, alpha(RED, 0.55 * this.red)); g.fillStyle = f; g.fillRect(0, 0, w, h); this.red = Math.max(0, this.red - dt * 1.8); }
    if (visible > 0.01) {
      g.globalAlpha = visible * ease.out(this.seen / 0.5);
      if (!mission.over) {
        if (st instanceof Checklist || st instanceof Repair) this.console(g, st, u, font); else if (st instanceof Throttle) this.throttle(g, st, u, font, dt, phone); else if (st instanceof Staging || st instanceof Clamps) this.countdown(g, st, u, font);
        else if (st instanceof Field) this.field(g, st, u, font); else if (st instanceof Giant) this.grid(g, 0.3); else if (st instanceof Chord) this.chord(g, st, u, font); else if (st instanceof Tunnel) this.tunnel(g, st, u, font); else if (st instanceof Dock) this.dock(g, st, u, font, dt, phone); else if (st instanceof Shield) this.shield(g, st, u, font);
        if (st instanceof Giant || st instanceof Repair) this.turn(g, st, u, font);
      }
      g.globalAlpha = visible; this.gauge(g, s.x + (phone ? 12 : 26), phone ? s.y + s.h - 30 : s.y + 30, u, font, dt);
    }
    for (const p of this.pops) { p.age += dt; const k = p.age / p.life; if (k >= 1) continue; g.globalAlpha = clamp((1 - k) * 2.4); label(g, p.text, p.x, p.y - 26 * ease.out(k), p.size * (0.7 + 0.3 * ease.back(p.age / 0.16)), { font, weight: 850, color: p.color }); }
    this.pops = this.pops.filter((p) => p.age < p.life); g.globalAlpha = 1;  }
  private gauge(g: CanvasRenderingContext2D, x: number, y: number, u: number, font: string, dt: number): void {
    this.hull = damp(this.hull, this.mission.hull, 7, dt); const k = this.hull / 100, c = k > 0.65 ? BLUE : k > 0.35 ? GOLD : RED, n = 10, w = 13 * u;
    label(g, 'Hull ' + Math.ceil(this.mission.hull) + '%', x, y, 16 * Math.max(0.85, u), { font, align: 'left', weight: 750, color: c });
    for (let i = 0; i < n; i++) { g.fillStyle = i / n < k - 0.001 ? c : 'rgb(255 255 255 / 0.16)'; g.beginPath(); g.moveTo(x + i * w + 4 * u, y + 14 * u); g.lineTo(x + (i + 1) * w + 1 * u, y + 14 * u); g.lineTo(x + (i + 1) * w - 3 * u, y + 24 * u); g.lineTo(x + i * w, y + 24 * u); g.fill(); }
  }
  private panel(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r = 14): void { g.fillStyle = 'rgb(6 12 34 / 0.62)'; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.strokeStyle = alpha(BLUE, 0.35); g.lineWidth = 1.5; g.stroke(); }
  /** Eight systems, laid out as the two lower rows of pads. */
  private console(g: CanvasRenderingContext2D, s: Checklist | Repair, u: number, font: string): void {
    const W = this.scene.window, w = Math.min(W.half * 1.9, 560 * u), cw = w / 4, ch = Math.min(cw * 0.62, 84 * u), x = W.x - w / 2, y = W.y + W.half * 0.62 - ch * 1.6, list = s instanceof Checklist, next = list ? (s.help ? s.next : -1) : s.help;
    this.panel(g, x - 10, y - 10, w + 20, ch * 2 + 20);
    for (let i = 0; i < 8; i++) {
      const px = x + (i % 4) * cw + 4, py = y + (1 - Math.floor(i / 4)) * ch + 4, on = list && s.on.includes(i), hot = this.hot[i], bad = this.bad[i], want = i === next, c = bad > 0.05 ? RED : want ? GOLD : on ? GREEN : BLUE;
      g.fillStyle = alpha(c, 0.1 + 0.7 * Math.max(hot, bad) + (on ? 0.16 : 0) + (want ? 0.18 + 0.12 * Math.sin(this.host.time * 7) : 0)); g.beginPath(); g.roundRect(px, py, cw - 8, ch - 8, 9); g.fill(); g.strokeStyle = alpha(c, want ? 1 : 0.5); g.lineWidth = want ? 3 : 1.5; g.stroke();
      label(g, SYSTEMS[i], px + cw / 2 - 4, py + ch / 2 - 4 - (on ? 7 * u : 0), Math.min(20 * u, cw * 0.19), { font, weight: 750, color: hot > 0.4 ? '#ffffff' : c === BLUE ? SOFT : c }); if (on) label(g, 'on', px + cw / 2 - 4, py + ch / 2 + 11 * u, 12.5 * Math.max(0.85, u), { font, weight: 700, color: GREEN });
    }
  }
  private turn(g: CanvasRenderingContext2D, s: Giant | Repair, u: number, font: string): void {
    const W = this.scene.window, you = s.turn === 'you', n = s.run.length, y = W.y - W.half * (s instanceof Giant ? (u < 0.7 ? 0.86 : 0.98) : 0.2), done = you ? s.got : s.shown;
    label(g, you ? 'Your turn' : 'Listen', W.x, y, 30 * u, { font, weight: 850, color: you ? GOLD : BLUE });
    for (let i = 0; i < n; i++) { g.beginPath(); g.arc(W.x + (i - (n - 1) / 2) * 22 * u, y + 30 * u, 6 * u, 0, 7); g.fillStyle = i < done ? (you ? GOLD : BLUE) : 'rgb(6 12 34 / 0.7)'; g.fill(); g.strokeStyle = you ? GOLD : BLUE; g.lineWidth = 2; g.stroke(); }
    if (s instanceof Giant && s.help >= 0) { const [x, y2] = this.cell(s.help); g.strokeStyle = GOLD; g.lineWidth = 3; g.beginPath(); g.arc(x, y2, W.half * 0.2 + 4 * Math.sin(this.host.time * 7), 0, 7); g.stroke(); }
    for (let i = 0; i < 16; i++) if (this.bad[i] > 0.05 && s instanceof Giant) { const [x, y2] = this.cell(i), r = W.half * 0.1; g.strokeStyle = alpha(RED, this.bad[i]); g.lineWidth = 5; g.beginPath(); g.moveTo(x - r, y2 - r); g.lineTo(x + r, y2 + r); g.moveTo(x + r, y2 - r); g.lineTo(x - r, y2 + r); g.stroke(); }
  }
  private cell(p: number): [number, number] { const W = this.scene.window, q = W.half / 2; return [W.x - W.half + ((p % 4) + 0.5) * q, W.y + W.half - (Math.floor(p / 4) + 0.5) * q]; }
  private grid(g: CanvasRenderingContext2D, a: number): void {
    const W = this.scene.window, h = W.half; g.strokeStyle = alpha(BLUE, a); g.lineWidth = 1.2; g.beginPath(); for (let i = 1; i < 4; i++) { const k = -h + (i * h) / 2; g.moveTo(W.x + k, W.y - h); g.lineTo(W.x + k, W.y + h); g.moveTo(W.x - h, W.y + k); g.lineTo(W.x + h, W.y + k); } g.stroke();
    g.lineWidth = 3; g.strokeStyle = alpha(BLUE, a * 2.2); const c = h * 0.1; for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.beginPath(); g.moveTo(W.x + sx * h, W.y + sy * (h - c)); g.lineTo(W.x + sx * h, W.y + sy * h); g.lineTo(W.x + sx * (h - c), W.y + sy * h); g.stroke(); }
  }
  private field(g: CanvasRenderingContext2D, s: Field, u: number, font: string): void {
    const phone = u < 0.7, W = this.scene.window, q = W.half / 2, rocks = [...s.rocks].sort((a, b) => b.z - a.z), first = rocks.filter((r) => r.kind === 'rock' && s.cell(r) >= 0).at(-1); this.grid(g, 0.24);
    for (let i = 0; i < 16; i++) if (this.bad[i] > 0.05) { const [x, y] = this.cell(i); g.fillStyle = alpha(RED, 0.25 * this.bad[i]); g.fillRect(x - q / 2, y - q / 2, q, q); }
    for (const r of rocks) {
      if (r.z < 3) continue; const [x, y] = this.scene.project({ x: r.x, y: r.y, z: -r.z } as Parameters<Scene['project']>[0]), rad = clamp((5.4 / SPREAD / r.z) * W.half, 9, q * 0.62), near = clamp(1 - r.z / 130);
      if (r.kind === 'rock') { const c = s.cell(r); if (c < 0) continue; const [cx, cy] = this.cell(c), main = r === first; g.fillStyle = alpha(GOLD, main ? 0.17 : 0.06); g.fillRect(cx - q / 2 + 2, cy - q / 2 + 2, q - 4, q - 4); g.strokeStyle = alpha(GOLD, main ? 1 : 0.5); g.lineWidth = main ? 3 : 1.6; if (main) g.strokeRect(cx - q / 2 + 2, cy - q / 2 + 2, q - 4, q - 4); g.beginPath(); g.arc(x, y, rad + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * near); g.stroke(); }
      else if (r.kind === 'iron') { const danger = Math.hypot(r.x + (r.x1 - r.x0) * (r.z / 130), r.y + (r.y1 - r.y0) * (r.z / 130)) < 6, c = danger ? RED : GREEN; g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; g.lineTo(x + Math.cos(a) * (rad + 10), y + Math.sin(a) * (rad + 10)); } g.closePath(); g.stroke(); label(g, danger ? 'Iron: steer away' : 'Clear', x, y - rad - 22 * u, 16 * u, { font, color: c, weight: 800 }); }
      else { g.strokeStyle = '#8dfcff'; g.lineWidth = 2; g.setLineDash([5, 5]); g.beginPath(); g.arc(x, y, rad + 7, 0, 7); g.stroke(); g.setLineDash([]); if (s.crystals < 2) label(g, 'Fly into it', x, y - rad - 18 * u, 13.5 * u, { font, color: '#8dfcff', weight: 750 }); }
    }
    // The course marker shows where the ship itself is going.
    g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.moveTo(W.x - 15 * u, W.y); g.lineTo(W.x - 5 * u, W.y); g.moveTo(W.x + 5 * u, W.y); g.lineTo(W.x + 15 * u, W.y); g.moveTo(W.x, W.y - 5 * u); g.lineTo(W.x, W.y - 12 * u); g.stroke();
    const w = 20 * u, y = phone ? W.y + W.half + 6 : W.y - W.half - 16 * u, ready = s.power >= 8; for (let i = 0; i < 8; i++) { const x = W.x + (i - 4) * w; g.fillStyle = i < s.power ? (ready ? '#ffffff' : GOLD) : 'rgb(120 150 220 / 0.25)'; g.beginPath(); g.roundRect(x + 2, y, w - 4, 7 * u, 3); g.fill(); }
    if (ready) { glow(g, W.x, y + 3, 100 * u, GOLD, 0.4 + 0.2 * Math.sin(this.host.time * 6)); label(g, 'Nova ready: button A', W.x, y + (phone ? 20 : -15 * u), 18 * u, { font, color: GOLD }); }
  }
  /** Two waves that become one when the engine finds its note. */
  private throttle(g: CanvasRenderingContext2D, s: Throttle, u: number, font: string, dt: number, phone: boolean): void {
    const W = this.scene.window, h = W.half * 1.35, w = 34 * u, x = W.x + W.half * (phone ? 0.72 : 0.95), y0 = W.y + h / 2, at = (v: number) => y0 - v * h;
    this.panel(g, x - 10, y0 - h - 12, w + 20, h + 24); g.fillStyle = 'rgb(255 255 255 / 0.08)'; g.fillRect(x, y0 - h, w, h);
    g.fillStyle = alpha(GREEN, s.inside ? 0.75 : 0.38); g.fillRect(x, at(clamp(s.target + s.width)), w, at(clamp(s.target - s.width)) - at(clamp(s.target + s.width))); const c = s.inside ? '#ffffff' : s.rpm > s.target ? RED : GOLD; g.fillStyle = c; g.fillRect(x - 8, at(s.rpm) - 2.5, w + 16, 5); g.beginPath(); g.moveTo(x - 9, at(s.rpm)); g.lineTo(x - 21, at(s.rpm) - 9); g.lineTo(x - 21, at(s.rpm) + 9); g.fill();
    label(g, 'F1', x + w / 2, y0 + 25 * u, 17 * u, { font, color: SOFT });
    this.phase += dt * 6; const ww = W.half * (phone ? 1.05 : 1.3), wx = W.x - ww * (phone ? 0.68 : 0.56), wy = W.y + W.half * 0.12, amp = 30 * u, off = s.rpm - s.target, line = (f: number, color: string, width: number, ph: number) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); for (let i = 0; i <= 90; i++) { const q = i / 90; g.lineTo(wx + q * ww, wy + Math.sin(q * f + this.phase + ph) * amp * Math.sin(Math.PI * q)); } g.stroke(); };
    line(20, alpha(GREEN, 0.75), 6, 0); line(20 * (1 + off * 1.4), c, 2.5, s.inside ? 0 : off * 5);
    label(g, s.inside ? 'In tune, hold it' : off < 0 ? 'Too low: push F1 up' : 'Too high: ease F1 down', W.x - (phone ? ww * 0.15 : 0), wy - amp - 24 * u, 24 * u, { font, color: s.inside ? GREEN : c });
    const bw = ww * 0.8, bx = W.x - (phone ? ww * 0.15 : 0) - bw / 2, by = wy + amp + 22 * u; g.fillStyle = 'rgb(255 255 255 / 0.14)'; g.beginPath(); g.roundRect(bx, by, bw, 11 * u, 6); g.fill(); g.fillStyle = GOLD; g.beginPath(); g.roundRect(bx, by, Math.max(11 * u, bw * s.charge), 11 * u, 6); g.fill(); label(g, 'Thrust ' + Math.round(s.charge * 100) + '%', bx + bw / 2, by + 28 * u, 16 * u, { font, color: SOFT, weight: 700 });
    if (s.heat > 0.3) label(g, 'Engine hot', bx + bw / 2, by + 52 * u, 18 * u, { font, color: RED });
  }
  private countdown(g: CanvasRenderingContext2D, s: Staging | Clamps, u: number, font: string): void {
    const W = this.scene.window, left = s.next ? s.next - this.host.music.beat : 9, r = 58 * u, cx = W.x, cy = W.y;
    if (s instanceof Clamps) { for (let i = 0; i < 4; i++) { const x = W.x + (i - 1.5) * W.half * 0.42, y = W.y + W.half * 0.62, due = s.next + (i - s.n) - this.host.music.beat, on = i < s.n; g.strokeStyle = on ? GREEN : i === s.n ? GOLD : alpha(BLUE, 0.6); g.lineWidth = 4 * u; g.beginPath(); g.arc(x, y, 26 * u, 0, 7); g.stroke(); if (on) { g.fillStyle = alpha(GREEN, 0.4); g.fill(); } else if (due > 0 && due < 3) { g.lineWidth = 2.5 * u; g.beginPath(); g.arc(x, y, 26 * u + due * 26 * u, 0, 7); g.stroke(); } label(g, String(i + 1), x, y, 22 * u, { font }); } if (left > 0 && left <= 3 && s.n === 0) label(g, String(Math.ceil(left)), cx, W.y - W.half * 0.2, 90 * u, { font, weight: 900, color: GOLD }); return; }
    if (left > 4 || left < -0.6) { label(g, left > 4 ? 'Stage ' + (s.n + 1) + ' of 3: wait for the count' : '', cx, cy + W.half * 0.12, 22 * u, { font, color: SOFT, weight: 750 }); return; }
    g.strokeStyle = GOLD; g.lineWidth = 6 * u; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); if (left > 0) { g.strokeStyle = '#ffffff'; g.lineWidth = 3 * u; g.beginPath(); g.arc(cx, cy, r + left * 44 * u, 0, 7); g.stroke(); }
    const now = left < 0.18, k = 1 + 0.35 * Math.max(0, 1 - this.count.age * 4); if (left <= 3.01) label(g, now ? 'Now!' : String(Math.ceil(left - 0.01)), cx, cy, (now ? 46 : 74) * u * k, { font, weight: 900, color: now ? GOLD : '#ffffff' }); if (now) glow(g, cx, cy, r * 2.4, GOLD, 0.5);
  }
  /** A ladder of sixteen steps, low on the left as on the pads. Missing notes are only a haze. */
  private chord(g: CanvasRenderingContext2D, s: Chord, u: number, font: string): void {
    const W = this.scene.window, w = Math.min(W.half * 1.95, 620 * u), h = W.half * 1.05, x = W.x - w / 2, y = W.y - h * 0.58, cw = w / 16, at = (p: number) => y + h - 26 * u - (p / 15) * (h - 60 * u), haze = { chill: 0.6, normal: 1.4, expert: 2.4 }[this.host.difficulty]; this.panel(g, x - 14, y - 14, w + 28, h + 28);
    for (let p = 0; p < 16; p++) { g.fillStyle = p % 4 ? 'rgb(140 170 240 / 0.09)' : 'rgb(140 170 240 / 0.2)'; g.fillRect(x + p * cw + cw * 0.44, y + 6, 1.5, h - 14); }
    const known = [...s.target].sort((a, b) => a - b);
    known.forEach((p, i) => { const on = s.locked.includes(p), hot = this.chordHot[p], cx = x + (p + 0.5) * cw, cy = at(p); if (on) { glow(g, cx, cy, 46 * u, GREEN, 0.5 + hot * 0.5); g.fillStyle = GREEN; g.beginPath(); g.roundRect(cx - cw * 0.42, cy - 8 * u, cw * 0.84, 16 * u, 8 * u); g.fill(); return; }
      const fake = haze * 0.5 * Math.sin(i * 2.7 + s.target[0]), rw = cw * (haze + 0.6), c = p === s.help ? GOLD : BLUE; g.fillStyle = alpha(c, 0.14 + 0.55 * hot); g.beginPath(); g.roundRect(clamp(cx + fake * cw - rw, x, x + w), cy - 15 * u - fake * 5, rw * 2, 30 * u, 15 * u); g.fill(); g.strokeStyle = alpha(c, 0.55 + 0.45 * hot); g.lineWidth = 1.8; g.setLineDash([6, 5]); g.stroke(); g.setLineDash([]); label(g, '?', clamp(cx + fake * cw, x + 10, x + w - 10), cy - fake * 5, 18 * u, { font, color: c === GOLD ? GOLD : SOFT }); });
    for (let p = 0; p < 16; p++) if (this.bad[p] > 0.03) { g.fillStyle = alpha(RED, this.bad[p]); g.beginPath(); g.roundRect(x + p * cw, at(p) - 8 * u, cw, 16 * u, 8 * u); g.fill(); }
    label(g, 'low', x + 4, y + h - 4 * u, 13 * u, { font, align: 'left', color: SOFT, weight: 650 }); label(g, 'high', x + w - 4, y + h - 4 * u, 13 * u, { font, align: 'right', color: SOFT, weight: 650 });
    label(g, s.rest.length + (s.rest.length === 1 ? ' note missing' : ' notes missing'), W.x, y + 4 * u, 19 * u, { font, color: GOLD });
  }
  private tunnel(g: CanvasRenderingContext2D, s: Tunnel, u: number, font: string): void {
    const W = this.scene.window;
    if (s.ride < 0) { const r = 92 * u; g.lineWidth = 13 * u; g.lineCap = 'round'; g.strokeStyle = 'rgb(130 160 240 / 0.25)'; g.beginPath(); g.arc(W.x, W.y, r, 0.75 * Math.PI, 2.25 * Math.PI); g.stroke(); if (s.charge > 0.01) { g.strokeStyle = GOLD; g.beginPath(); g.arc(W.x, W.y, r, 0.75 * Math.PI, (0.75 + 1.5 * s.charge) * Math.PI); g.stroke(); glow(g, W.x, W.y, r * 2, GOLD, 0.5 * s.charge); } g.lineCap = 'butt'; label(g, s.blocked ? 'F1 down first' : 'Push F1 up', W.x, W.y - 8 * u, 25 * u, { font, color: s.blocked ? BLUE : GOLD }); label(g, s.blocked ? '↓' : '↑', W.x, W.y + 26 * u, 34 * u, { font, color: s.blocked ? BLUE : GOLD }); return; }
    const dx = s.cx - s.x, dy = s.cy - s.y, ok = s.off < s.width, c = ok ? GREEN : s.off < s.width * 1.6 ? GOLD : RED, r = 26 * u, tx = W.x + dx * W.half * 0.6, ty = W.y - dy * W.half * 0.6;
    g.strokeStyle = c; g.lineWidth = 3 * u; g.beginPath(); g.arc(W.x, W.y, s.width * W.half * 0.6, 0, 7); g.stroke(); g.fillStyle = c; g.beginPath(); g.arc(tx, ty, 8 * u, 0, 7); g.fill(); g.strokeStyle = alpha(c, 0.7); g.setLineDash([5, 6]); g.beginPath(); g.moveTo(W.x, W.y); g.lineTo(tx, ty); g.stroke(); g.setLineDash([]);
    if (!ok) { const a = Math.atan2(-dy, dx), ax = W.x + Math.cos(a) * (s.width * W.half * 0.6 + r), ay = W.y + Math.sin(a) * (s.width * W.half * 0.6 + r); g.save(); g.translate(ax, ay); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(18 * u, 0); g.lineTo(-10 * u, -15 * u); g.lineTo(-10 * u, 15 * u); g.fill(); g.restore(); label(g, 'Steer to the dot', W.x, W.y + W.half * 0.78, 20 * u, { font, color: c }); }
    const w = W.half * 1.1, y = W.y - W.half * 0.92; g.fillStyle = 'rgb(255 255 255 / 0.2)'; g.beginPath(); g.roundRect(W.x - w / 2, y, w, 7 * u, 4); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(W.x - w / 2, y, Math.max(7 * u, w * clamp(s.ride / s.beats)), 7 * u, 4); g.fill();
  }
  private dock(g: CanvasRenderingContext2D, s: Dock, u: number, font: string, dt: number, phone: boolean): void {
    const W = this.scene.window, R = W.half * 0.62, k = R / 1.15, ex = (s.px - s.x) * k, ey = -(s.py - s.y) * k, c = s.aligned ? GREEN : GOLD, roll = s.axes > 2 ? s.pr - s.roll : 0; this.wave = (this.wave + dt * Math.min(3, s.throb)) % 1;
    g.strokeStyle = alpha(BLUE, 0.35); g.lineWidth = 1.5; g.beginPath(); g.arc(W.x, W.y, R, 0, 7); g.stroke();
    // Throbbing ring: as fast as the two tones beat, still when they agree.
    if (s.throb > 0) { g.strokeStyle = alpha(GOLD, 1 - this.wave); g.lineWidth = 5 * u; g.beginPath(); g.arc(W.x, W.y, s.tolerance * k + this.wave * 60 * u, 0, 7); g.stroke(); } else glow(g, W.x, W.y, s.tolerance * k * 2.4, GREEN, 0.45);
    g.strokeStyle = c; g.lineWidth = 3 * u; g.beginPath(); g.arc(W.x, W.y, s.tolerance * k, 0, 7); g.stroke();
    g.save(); g.translate(W.x + clamp(ex, -R, R), W.y + clamp(ey, -R, R)); g.rotate(-roll * 1.1); g.strokeStyle = c; g.lineWidth = 4 * u; const q = 24 * u; g.beginPath(); g.moveTo(-q, 0); g.lineTo(q, 0); g.moveTo(0, -q * 1.5); g.lineTo(0, q); g.stroke(); g.fillStyle = c; g.beginPath(); g.arc(0, -q * 1.5, 5 * u, 0, 7); g.fill(); g.restore();
    const tips: string[] = []; if (Math.abs(s.px - s.x) > s.tolerance * 0.7) tips.push(s.px > s.x ? 'K1 right' : 'K1 left'); if (s.axes > 1 && Math.abs(s.py - s.y) > s.tolerance * 0.7) tips.push(s.py > s.y ? 'K2 up' : 'K2 down'); if (s.axes > 2 && Math.abs(roll) > s.tolerance * 0.7) tips.push(roll > 0 ? 'F2 up' : 'F2 down');
    label(g, s.aligned ? 'Still: come closer with F1' : 'Throbbing' + (this.host.difficulty === 'expert' ? '' : ': ' + tips.join(', ')), W.x, W.y - R - 20 * u, 22 * u, { font, color: c });
    const w = R * 2, y = W.y + R + 24 * u; g.fillStyle = 'rgb(255 255 255 / 0.18)'; g.beginPath(); g.roundRect(W.x - w / 2, y, w, 9 * u, 5); g.fill(); g.fillStyle = BLUE; g.beginPath(); g.roundRect(W.x - w / 2, y, Math.max(9 * u, w * (1 - s.dist)), 9 * u, 5); g.fill();
    MARKERS.forEach((m, i) => { const x = W.x - w / 2 + w * m; g.fillStyle = i < s.marker ? GREEN : i === s.marker ? GOLD : SOFT; g.beginPath(); g.moveTo(x, y - 6 * u); g.lineTo(x + 7 * u, y + 4.5 * u); g.lineTo(x, y + 15 * u); g.lineTo(x - 7 * u, y + 4.5 * u); g.fill(); }); label(g, Math.max(0, Math.round(s.dist * 240)) + ' m', W.x + w / 2 - (phone ? 6 : 0), y + 28 * u, 17 * u, { font, align: 'right', color: SOFT, weight: 700 });
  }
  private shield(g: CanvasRenderingContext2D, s: Shield, u: number, font: string): void {
    const W = this.scene.window, k = W.half / SPREAD, beat = this.host.music.beat, y = W.y + (0.4 / 12) * k;
    for (let c = 0; c < 4; c++) {
      const x = W.x + (c - 1.5) * 0.31 * k, r = 0.115 * k, hot = this.hot[c], bad = this.bad[c], bolt = s.bolts.find((b) => !b.state && b.column === c && b.beat > beat - 0.2), left = bolt ? bolt.beat - beat : 9;
      g.strokeStyle = bad > 0.05 ? RED : COLUMN[c]; g.fillStyle = alpha(bad > 0.05 ? RED : COLUMN[c], 0.1 + 0.6 * Math.max(hot, bad)); g.lineWidth = 3 * u; g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(x + Math.cos((i * Math.PI) / 3) * r, y + Math.sin((i * Math.PI) / 3) * r); g.closePath(); g.fill(); g.stroke(); label(g, String(c + 1), x, y + r + 20 * u, 19 * u, { font, color: COLUMN[c] });
      if (left < 2) { const q = r * (1 + Math.max(0, left) * 0.75); g.strokeStyle = alpha('#ffffff', clamp(1.25 - left / 2)); g.lineWidth = (left < 0.2 ? 5 : 2.5) * u; g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(x + Math.cos((i * Math.PI) / 3) * q, y + Math.sin((i * Math.PI) / 3) * q); g.closePath(); g.stroke(); }
    }
  }
}
