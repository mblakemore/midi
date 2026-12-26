/** The instruments: sonar scope, echo marks, phrase board, and the sleeper's eye. The written and drawn side of every sound. */
import { alpha, clamp, glow, label, stageCanvas } from '../../kit/draw';
import type { GameHost } from '../../types';
import { PINGS, SPEED, dist, rudder, wrap, type P2, type Sub } from './logic';

const FONT = 'var(--font-display)', SCOPE_RANGE = 125;
export interface Overlay {
  ping(row: number, from: P2): void;
  /** A mark on the scope at a true place. above: -1 below you, 1 above you. */
  blip(at: P2, color: string, main: boolean, above?: number): void;
  /** Sound came from there. */
  mark(id: string, color: string): void;
  /** A soft beat on the side it comes from. */
  pulse(rel: number, strength: number, color: string): void;
  /** How far the way is free: left, ahead, right. */
  ways(heading: number, free: number[]): void;
  arrow(to: P2 | null, seconds?: number): void;
  board: { show: boolean; lit: number; next: number; done: number; total: number; title: string };
  sleeper: { show: boolean; wake: number; hidden: boolean; breath: number };
  /** One turn of the pulse: a hand, and a mark for each beat. */
  tap: { show: boolean; hand: number; beats: number[]; glow: number; done: number; total: number };
  frame(dt: number, sub: Sub, project: (id: string) => { x: number; y: number; front: boolean } | null): void;
  flash(color: string): void;
}
export function createOverlay(host: GameHost): Overlay {
  const view = stageCanvas(host), font = getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim() || FONT;
  const rings: { row: number; from: P2; age: number }[] = [], blips: { at: P2; color: string; main: boolean; above: number; age: number }[] = [], marks: { id: string; color: string; age: number }[] = [], pulses: { rel: number; strength: number; color: string; age: number }[] = [];
  let ways: { heading: number; free: number[]; age: number } | null = null, arrow: { to: P2; left: number } | null = null, wash = { color: '#ffffff', left: 0 };
  view.canvas.style.pointerEvents = 'none';
  const o: Overlay = {
    board: { show: false, lit: -1, next: -1, done: 0, total: 0, title: '' }, sleeper: { show: false, wake: 0, hidden: false, breath: 0 }, tap: { show: false, hand: 0, beats: [], glow: 0, done: 0, total: 1 },
    ping(row, from) { rings.push({ row, from: { ...from }, age: 0 }); if (rings.length > 6) rings.shift(); },
    blip(at, color, main, above = 0) { blips.push({ at: { ...at }, color, main, above, age: 0 }); if (blips.length > 40) blips.shift(); },
    mark(id, color) { marks.push({ id, color, age: 0 }); if (marks.length > 12) marks.shift(); },
    pulse(rel, strength, color) { pulses.push({ rel, strength, color, age: 0 }); if (pulses.length > 6) pulses.shift(); },
    ways(heading, free) { ways = { heading, free, age: 0 }; },
    arrow(to, seconds = 5) { arrow = to && { to, left: seconds }; },
    flash(color) { wash = { color, left: 1 }; },
    frame(dt, sub, project) {
      const g = view.begin(), { w, h } = host.size, s = host.safe, tall = h > w, R = tall ? 46 : Math.min(88, s.h * 0.13), cx = s.x + R + (tall ? 10 : 24), cy = s.y + s.h - R - (tall ? 10 : 30);
      for (const list of [rings, blips, marks, pulses]) for (let i = list.length - 1; i >= 0; i--) { const x = list[i]; x.age += dt; if (x.age > (list === blips ? 6 : list === rings ? 3.2 : 1.6)) list.splice(i, 1); }
      // Dark corners keep the eye on the light.
      const v = g.createRadialGradient(s.w / 2, h * 0.5, h * 0.35, s.w / 2, h * 0.5, Math.max(w, h) * 0.75); v.addColorStop(0, 'rgb(0 0 8 / 0)'); v.addColorStop(1, 'rgb(0 0 8 / 0.62)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
      if (wash.left > 0) { wash.left -= dt * 1.1; g.fillStyle = alpha(wash.color, clamp(wash.left) * 0.28); g.fillRect(0, 0, w, h); }

      g.globalCompositeOperation = 'lighter';
      for (const p of pulses) {
        const k = 1 - p.age / 1.6, a = clamp(p.rel / 1.5, -1, 1), x = s.x + s.w / 2 + a * s.w * 0.48, back = Math.abs(p.rel) > 1.9, y = s.y + s.h * (back ? 0.92 : 0.45);
        glow(g, x, y, (90 + 200 * p.strength) * (0.8 + p.age * 0.5), p.color, k * k * p.strength * 0.75);
      }
      for (const m of marks) {
        const p = project(m.id); if (!p) continue;
        const k = m.age / 1.6, pad = 34, inside = p.front && p.x > s.x + pad && p.x < s.x + s.w - pad && p.y > s.y && p.y < s.y + s.h;
        if (inside) { g.strokeStyle = alpha(m.color, 1 - k); for (let i = 0; i < 2; i++) { g.lineWidth = 3 - i; g.beginPath(); g.arc(p.x, p.y, 12 + (k + i * 0.18) * 62, 0, 7); g.stroke(); } }
        else {
          const side = (p.front ? p.x > s.x + s.w / 2 : p.x < s.x + s.w / 2) ? 1 : -1, x = side > 0 ? s.x + s.w - 26 : s.x + 26, y = clamp(p.front ? p.y : s.y + s.h * 0.6, s.y + 40, s.y + s.h - 40);
          g.strokeStyle = alpha(m.color, 1 - k); g.lineWidth = 4; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(x - side * (26 + i * 11), y, 20 + i * 11, side > 0 ? -0.7 : Math.PI - 0.7, side > 0 ? 0.7 : Math.PI + 0.7); g.stroke(); }
          glow(g, x, y, 70, m.color, 1 - k);
        }
      }
      g.globalCompositeOperation = 'source-over';

      /* scope */
      g.save(); g.translate(cx, cy);
      const face = g.createRadialGradient(0, 0, 0, 0, 0, R); face.addColorStop(0, 'rgb(6 34 58 / 0.86)'); face.addColorStop(1, 'rgb(2 11 27 / 0.9)');
      g.fillStyle = face; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.strokeStyle = 'rgb(130 230 240 / 0.45)'; g.lineWidth = 1.5; g.stroke();
      g.save(); g.clip(); g.strokeStyle = 'rgb(130 230 240 / 0.14)'; g.lineWidth = 1; for (const k of [0.33, 0.66]) { g.beginPath(); g.arc(0, 0, R * k, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(-R, 0); g.lineTo(R, 0); g.moveTo(0, -R); g.lineTo(0, R); g.stroke();
      const put = (p: P2) => { const d = dist(sub, p), rel = wrap(Math.atan2(p.x - sub.x, -(p.z - sub.z)) - sub.heading), r = Math.min(R - 6, (d / SCOPE_RANGE) * R); return { x: Math.sin(rel) * r, y: -Math.cos(rel) * r }; };
      if (ways) { ways.age += dt; if (ways.age > 5) ways = null; else ways.free.forEach((d, i) => { const a = wrap((ways?.heading ?? 0) + (i - 1) * (Math.PI / 2) - sub.heading), open = d > 24, k = 1 - (ways?.age ?? 0) / 5; g.save(); g.rotate(a); g.fillStyle = alpha(open ? '#6affd0' : '#ff9d5c', k * 0.4); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, open ? R : R * 0.4, -Math.PI / 2 - 0.32, -Math.PI / 2 + 0.32); g.fill(); if (!open) { g.strokeStyle = alpha('#ff9d5c', k); g.lineWidth = 3; g.beginPath(); g.arc(0, 0, R * 0.4, -Math.PI / 2 - 0.32, -Math.PI / 2 + 0.32); g.stroke(); } g.restore(); }); }
      for (const r of rings) { const p = put(r.from), k = PINGS[r.row], reach = r.age * SPEED; if (reach < k.range) { g.strokeStyle = alpha(k.color, 1 - reach / k.range); g.lineWidth = 1 + 2 * (1 - k.sharp) + 0.6; g.beginPath(); g.arc(p.x, p.y, (reach / SCOPE_RANGE) * R, 0, 7); g.stroke(); } }
      for (const b of blips) {
        const p = put(b.at), k = 1 - b.age / 6, size = b.main ? 5.5 : 2.6;
        g.fillStyle = alpha(b.color, k); g.beginPath(); if (b.main) { g.moveTo(p.x, p.y - size); g.lineTo(p.x + size, p.y); g.lineTo(p.x, p.y + size); g.lineTo(p.x - size, p.y); } else g.arc(p.x, p.y, size, 0, 7); g.fill();
        if (b.main && b.age < 0.6) { g.strokeStyle = alpha(b.color, 1 - b.age / 0.6); g.lineWidth = 1.5; g.beginPath(); g.arc(p.x, p.y, 5 + b.age * 22, 0, 7); g.stroke(); }
        if (b.above) { g.beginPath(); const y = p.y - b.above * 10; g.moveTo(p.x - 3.5, y); g.lineTo(p.x + 3.5, y); g.lineTo(p.x, y - b.above * 4.5); g.fill(); }
      }
      g.restore();
      if (arrow) { arrow.left -= dt; const p = put(arrow.to), a = Math.atan2(p.x, -p.y); g.save(); g.rotate(a); g.fillStyle = alpha('#ffe27a', clamp(arrow.left)); g.beginPath(); g.moveTo(0, -R - 13); g.lineTo(9, -R + 3); g.lineTo(-9, -R + 3); g.fill(); g.restore(); if (arrow.left <= 0) arrow = null; }
      g.fillStyle = '#ffc847'; g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 6); g.lineTo(0, 3); g.lineTo(-5, 6); g.fill();
      // Rudder on the rim: straight on is a calm dot at the top.
      const turn = rudder(host.axis('K1')); g.lineCap = 'round'; g.lineWidth = 4; g.strokeStyle = turn === 0 ? '#7ffcec' : '#ffc847'; g.beginPath(); g.arc(0, 0, R + 5, -Math.PI / 2 + Math.min(0, turn * 1.1) - 0.03, -Math.PI / 2 + Math.max(0, turn * 1.1) + 0.03); g.stroke();
      g.restore();

      if (o.board.show) {
        const b = o.board, cell = tall ? 25 : 38, W = cell * 4 + 26, x = s.x + s.w / 2 - W / 2, y = s.y + (tall ? Math.max(62, s.h - cell * 2 - 62) : 14), H = cell * 2 + (tall ? 34 : 42);
        g.fillStyle = 'rgb(5 9 32 / 0.74)'; g.beginPath(); g.roundRect(x, y, W, H, 16); g.fill(); g.strokeStyle = 'rgb(160 190 255 / 0.28)'; g.lineWidth = 1; g.stroke();
        for (let i = 0; i < 8; i++) { const px = x + 13 + ((i % 4) + 0.5) * cell, py = y + 11 + (1 - Math.floor(i / 4) + 0.5) * cell, c = i < 4 ? '#69e2ff' : '#ffb4f2', on = b.lit === i + 8, r = cell * 0.31; if (on) { g.globalCompositeOperation = 'lighter'; glow(g, px, py, cell * 1.1, c); g.globalCompositeOperation = 'source-over'; } g.fillStyle = alpha(c, on ? 1 : 0.2); g.beginPath(); g.arc(px, py, on ? r * 1.2 : r, 0, 7); g.fill(); if (b.next === i + 8) { g.strokeStyle = '#ffffff'; g.lineWidth = 2.5; g.beginPath(); g.arc(px, py, r * 1.35, 0, 7); g.stroke(); } }
        for (let i = 0; i < b.total; i++) { g.fillStyle = i < b.done ? '#ffe27a' : 'rgb(255 255 255 / 0.22)'; g.beginPath(); g.arc(x + W / 2 + (i - (b.total - 1) / 2) * 15, y + H - (tall ? 11 : 13), 4.2, 0, 7); g.fill(); }
        if (b.title && !tall) label(g, b.title, x + W / 2, y + H + 16, 14, { font, weight: 650 });
      }
      if (o.sleeper.show) {
        const q = o.sleeper, x = tall ? s.x + s.w - 48 : cx, y = tall ? cy + 6 : cy - R - 62, W = tall ? 34 : 46, open = 0.06 + clamp(q.wake) * 0.62, hot = q.wake > 0.65 ? '#ff8a4a' : '#b79bff';
        g.save(); g.translate(x, y); g.beginPath(); g.moveTo(-W, 0); g.quadraticCurveTo(0, -W * open * 1.7, W, 0); g.quadraticCurveTo(0, W * open * 1.7, -W, 0); g.fillStyle = 'rgb(8 4 26 / 0.85)'; g.fill(); g.lineWidth = 3; g.strokeStyle = hot; g.stroke(); g.clip(); g.fillStyle = hot; g.beginPath(); g.arc(0, 0, W * 0.36, 0, 7); g.fill(); g.fillStyle = '#0b0420'; g.beginPath(); g.ellipse(0, 0, W * 0.08, W * 0.34, 0, 0, 7); g.fill(); g.restore();
        // Its breath: a wave that rolls while sounds are hidden.
        g.strokeStyle = q.hidden ? '#7ffcec' : 'rgb(190 170 255 / 0.4)'; g.lineWidth = q.hidden ? 3 : 1.5; g.beginPath(); for (let i = 0; i <= 24; i++) g.lineTo(x - W + (i / 24) * W * 2, y + W * 0.78 + Math.sin(i * 0.8 - host.time * 5) * (q.hidden ? 5 : 1.2)); g.stroke();
        label(g, q.hidden ? 'breathing out' : q.wake > 0.65 ? 'stirring' : 'asleep', x, y + W * 0.78 + (tall ? 15 : 19), tall ? 11 : 13, { font, weight: 650, color: q.hidden ? '#7ffcec' : '#d9ccff' });
      }
      if (o.tap.show) {
        const q = o.tap, x = s.x + s.w / 2, y = s.y + s.h * (tall ? 0.6 : 0.36), r = tall ? 46 : 74, point = (k: number, d: number) => ({ x: x + Math.sin(k * Math.PI * 2) * d, y: y - Math.cos(k * Math.PI * 2) * d });
        g.globalCompositeOperation = 'lighter'; glow(g, x, y, r * (1.9 + q.glow * 0.5), '#ff4d5e', 0.3 + 0.7 * q.glow); g.globalCompositeOperation = 'source-over';
        g.fillStyle = 'rgb(30 5 14 / 0.6)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgb(255 138 148 / 0.55)'; g.stroke();
        const tip = point(q.hand, r); g.lineWidth = 3; g.strokeStyle = '#ffffff'; g.beginPath(); g.moveTo(x, y); g.lineTo(tip.x, tip.y); g.stroke();
        for (const b of q.beats) { const m = point(b, r), away = Math.abs(((q.hand - b + 1.5) % 1) - 0.5); g.fillStyle = away < 0.06 ? '#ffffff' : '#ff4d5e'; g.beginPath(); g.arc(m.x, m.y, away < 0.06 ? 13 : 9, 0, 7); g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#ffd0d4'; g.stroke(); }
        for (let i = 0; i < q.total; i++) { const a = -Math.PI / 2 + (i / q.total) * Math.PI * 2; g.fillStyle = i < q.done ? '#ffe27a' : 'rgb(255 255 255 / 0.25)'; g.beginPath(); g.arc(x + Math.cos(a) * r * 0.52, y + Math.sin(a) * r * 0.52, 4.5, 0, 7); g.fill(); }
      }
    },
  };
  return o;
}
