/** Canvas drawing for the lesson stage: the note highway and the approach rings on the pads. Called once per frame. */
import type { RunNote, Verdict } from '../../learn/judge';
import type { LessonSession } from '../../learn/session';

export interface Lane { pad: number; label: string; emoji: string; color: string; key: string }
export interface Palette { bg: string; surface: string; line: string; text: string; dim: string; good: string; warn: string; bad: string; font: string }
export interface Rect { x: number; y: number; w: number; h: number }

export const VERDICT_TEXT: Record<Verdict, string> = { perfect: 'Perfect!', good: 'Good', early: 'Early', late: 'Late', miss: 'Miss' };

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string) => css.getPropertyValue(n).trim();
  return { bg: v('--bg'), surface: v('--surface'), line: v('--line'), text: v('--text'), dim: v('--text-dim'), good: v('--good'), warn: v('--warn'), bad: v('--bad'), font: v('--font-display') || 'sans-serif' };
}
export const verdictColor = (v: Verdict, p: Palette) => (v === 'perfect' ? p.good : v === 'good' ? p.text : v === 'miss' ? p.bad : p.warn);

/** Short-lived feedback, timed with performance.now(). */
export class Feedback {
  pops: { pad: number; text: string; color: string; at: number; big: boolean }[] = [];
  private sparks: { pad: number; x: number; y: number; vx: number; vy: number; at: number; color: string }[] = [];
  private presses = new Map<number, number>();
  calm = false;
  press(pad: number) { this.presses.set(pad, performance.now()); }
  pressed(pad: number, now: number) { return Math.max(0, 1 - (now - (this.presses.get(pad) ?? -1e6)) / 180); }
  pop(pad: number, text: string, color: string, big = false) { this.pops = [...this.pops.filter((p) => p.pad !== pad).slice(-7), { pad, text, color, at: performance.now(), big }]; }
  burst(pad: number, color: string, count: number) {
    if (this.calm) return;
    const at = performance.now();
    for (let i = 0; i < count; i++) {
      const a = Math.PI * (1.15 + 0.7 * Math.random()), v = 90 + Math.random() * 220;
      this.sparks.push({ pad, x: (Math.random() - 0.5) * 0.6, y: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, at, color });
    }
    this.sparks = this.sparks.slice(-160);
  }
  draw(g: CanvasRenderingContext2D, now: number, at: (pad: number) => { x: number; y: number; w: number } | null, font: string, size: number) {
    this.sparks = this.sparks.filter((s) => now - s.at < 650);
    for (const s of this.sparks) {
      const o = at(s.pad); if (!o) continue;
      const t = (now - s.at) / 1000;
      g.globalAlpha = 1 - t / 0.65; g.fillStyle = s.color;
      g.beginPath(); g.arc(o.x + s.x * o.w + s.vx * t, o.y + s.vy * t + 380 * t * t, 3.2 * (1 - t), 0, 7); g.fill();
    }
    this.pops = this.pops.filter((p) => now - p.at < 750);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const p of this.pops) {
      const o = at(p.pad); if (!o) continue;
      const t = (now - p.at) / 750, grow = this.calm ? 1 : Math.min(1, 0.7 + t * 3);
      g.globalAlpha = Math.min(1, (1 - t) * 2.2);
      g.font = '800 ' + size * (p.big ? 1.2 : 1) * grow + 'px ' + font;
      const half = g.measureText(p.text).width / 2 + 6, x = Math.min(g.canvas.clientWidth - half, Math.max(half, o.x)), y = o.y - 26 - (this.calm ? 0 : t * 26);
      g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = 'rgb(8 6 22 / 0.75)'; g.strokeText(p.text, x, y);
      g.fillStyle = p.color; g.fillText(p.text, x, y);
    }
    g.globalAlpha = 1;
  }
}

/** Match the canvas to its box at up to 2x density; returns a cleared context in css pixels. */
export function prepare(canvas: HTMLCanvasElement): { g: CanvasRenderingContext2D; w: number; h: number } | null {
  const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
  const g = canvas.getContext('2d');
  if (!g || !w || !h) return null;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  return { g, w, h };
}

const alpha = (color: string, a: number) => 'color-mix(in srgb, ' + color + ' ' + Math.round(a * 100) + '%, transparent)';
const mix = (a: string, b: string, share: number) => 'color-mix(in srgb, ' + a + ' ' + Math.round(share * 100) + '%, ' + b + ')';

const SECONDS_IN_VIEW = 2.7;

export function drawHighway(canvas: HTMLCanvasElement, s: LessonSession, lanes: Lane[], tick: number, fb: Feedback, p: Palette, now: number): void {
  const c = prepare(canvas); if (!c) return;
  const { g, w, h } = c;
  const small = w < 520;
  const road = Math.min(w - (small ? 12 : 48), lanes.length * (small ? 104 : 132));
  const lane = road / lanes.length;
  const targetH = Math.max(48, Math.min(small ? 60 : 84, h * 0.19));
  const hitY = h - targetH - (small ? 8 : 18);
  const topY = small ? 6 : 14, cx = w / 2;
  const depth = small ? 0.75 : 1.35;
  const view = SECONDS_IN_VIEW / s.secondsPerTick;
  const scale = (z: number) => 1 / (1 + depth * z);
  const far = scale(1);
  const yAt = (z: number) => hitY - ((hitY - topY) * (1 - scale(z))) / (1 - far);
  const xAt = (l: number, z: number) => cx + (l * lane - road / 2) * scale(z);
  const zOf = (t: number) => (t - tick) / view;

  // Road surface, one tinted strip per pad.
  lanes.forEach((l, i) => {
    const grad = g.createLinearGradient(0, topY, 0, hitY);
    const hot = fb.pressed(l.pad, now);
    grad.addColorStop(0, alpha(l.color, 0)); grad.addColorStop(1, alpha(l.color, 0.2 + 0.35 * hot));
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(xAt(i, 1), topY); g.lineTo(xAt(i + 1, 1), topY); g.lineTo(xAt(i + 1, 0), hitY); g.lineTo(xAt(i, 0), hitY); g.fill();
  });
  g.lineWidth = 1;
  for (let i = 0; i <= lanes.length; i++) {
    g.strokeStyle = alpha(p.text, i === 0 || i === lanes.length ? 0.3 : 0.12);
    g.beginPath(); g.moveTo(xAt(i, 1), topY); g.lineTo(xAt(i, 0), hitY); g.stroke();
  }

  // Beat and bar lines.
  for (let b = Math.max(0, Math.ceil(tick / s.beatTicks)); b * s.beatTicks <= tick + view && b * s.beatTicks <= s.totalTicks; b++) {
    const z = zOf(b * s.beatTicks), bar = (b * s.beatTicks) % s.barTicks === 0, y = yAt(z);
    g.strokeStyle = alpha(p.text, (bar ? 0.4 : 0.13) * (1 - z * 0.8)); g.lineWidth = bar ? 2 : 1;
    g.beginPath(); g.moveTo(xAt(0, z), y); g.lineTo(xAt(lanes.length, z), y); g.stroke();
    if (bar && !small && b * s.beatTicks < s.totalTicks) {
      g.font = '700 ' + 13 * Math.max(0.7, scale(z)) + 'px ' + p.font; g.fillStyle = alpha(p.text, 0.55 * (1 - z)); g.textAlign = 'right'; g.textBaseline = 'middle';
      g.fillText(String((b * s.beatTicks) / s.barTicks + 1), xAt(0, z) - 10, y);
    }
  }

  // Glowing hit line.
  g.fillStyle = alpha(p.text, 0.85); g.fillRect(cx - road / 2, hitY - 2, road, 4);

  // Notes, far to near.
  const laneOf = new Map(lanes.map((l, i) => [l.pad, i]));
  const gemH = small ? 26 : 34;
  const gone = 0.14 / s.secondsPerTick;
  for (let i = s.notes.length - 1; i >= 0; i--) {
    const n = s.notes[i];
    if (n.t > tick + view || n.t + Math.max(n.d ?? 0, 0) < tick - gone * 2) continue;
    const played = n.verdict && n.verdict !== 'miss';
    if (played && s.options.mode !== 'watch') continue;
    if (played && n.t < tick) continue;
    drawNote(g, n, laneOf.get(n.pad) ?? 0);
  }
  function drawNote(ctx: CanvasRenderingContext2D, n: RunNote, li: number) {
    const l = lanes[li], z = zOf(n.t), zz = Math.max(-0.05, z);
    const missed = n.verdict === 'miss';
    const fade = missed ? 0.3 : Math.min(1, (1 - z) * 5);
    if (z < -0.05) return;
    const y = yAt(zz), k = scale(zz), x0 = xAt(li, zz), lw = lane * k, gap = lw * 0.09;
    const gh = gemH * k;
    if ((n.d ?? 0) > s.beatTicks) {
      const z1 = Math.min(1, zOf(n.t + (n.d ?? 0) - s.beatTicks * 0.4)), y1 = yAt(z1), k1 = scale(z1), m0 = x0 + lw / 2, m1 = xAt(li, z1) + (lane * k1) / 2;
      ctx.globalAlpha = 0.4 * fade; ctx.fillStyle = l.color;
      ctx.beginPath(); ctx.moveTo(m0 - lw * 0.16, y); ctx.lineTo(m1 - lane * k1 * 0.16, y1); ctx.lineTo(m1 + lane * k1 * 0.16, y1); ctx.lineTo(m0 + lw * 0.16, y); ctx.fill();
    }
    ctx.globalAlpha = fade;
    const body = missed ? mix(l.color, p.bg, 0.4) : l.color;
    // A thick, slightly glossy tile.
    ctx.fillStyle = mix(body, '#000000', 0.6);
    ctx.beginPath(); ctx.roundRect(x0 + gap, y - gh * 0.62, lw - gap * 2, gh * 1.12, 9 * k); ctx.fill();
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.roundRect(x0 + gap, y - gh * 0.72, lw - gap * 2, gh, 9 * k); ctx.fill();
    ctx.fillStyle = 'rgb(255 255 255 / 0.38)';
    ctx.beginPath(); ctx.roundRect(x0 + gap + 4 * k, y - gh * 0.67, lw - gap * 2 - 8 * k, gh * 0.2, 5 * k); ctx.fill();
    if (k > 0.5) {
      const text = n.hint ? n.hint : shortLabel(l.label, lw);
      ctx.font = '800 ' + Math.round(Math.min(gh * 0.58, 19)) + 'px ' + p.font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#140d28'; ctx.fillText(text, x0 + lw / 2, y - gh * 0.17, lw - gap * 2 - 6);
    }
    ctx.globalAlpha = 1;
  }

  // Landing pads, drawn like the real ones and labelled with their pad number.
  const waiting = s.waitingAt !== null ? new Set(s.upcoming().map((n) => n.pad)) : null;
  lanes.forEach((l, i) => {
    const hot = fb.pressed(l.pad, now), call = waiting?.has(l.pad) ? (fb.calm ? 1 : 0.55 + 0.45 * Math.sin(now / 170)) : 0;
    const x = xAt(i, 0) + lane * 0.05, y = hitY + 8 + (fb.calm ? 0 : hot * 3), bw = lane * 0.9, bh = targetH - 4;
    g.fillStyle = mix(l.color, p.bg, 0.16 + 0.6 * Math.max(hot, call * 0.6));
    g.beginPath(); g.roundRect(x, y, bw, bh, 12); g.fill();
    g.strokeStyle = l.color; g.lineWidth = 2 + 2 * Math.max(hot, call); g.stroke();
    const mid = x + bw / 2;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = p.text;
    g.font = Math.round(bh * 0.36) + 'px ' + p.font; g.fillText(l.emoji, mid, y + bh * 0.33);
    g.font = '750 ' + (small ? 11 : 13) + 'px ' + p.font; g.fillText(shortLabel(l.label, bw), mid, y + bh * 0.76, bw - 8);
    if (bw > 58) { g.font = '700 11px ' + p.font; g.fillStyle = p.dim; g.textAlign = 'left'; g.fillText(String(l.pad + 1), x + 8, y + 12); if (l.key && !small) { g.textAlign = 'right'; g.fillText(l.key, x + bw - 8, y + 12); } }
  });

  const pos = (pad: number) => { const i = laneOf.get(pad); return i === undefined ? null : { x: xAt(i + 0.5, 0), y: hitY - 12, w: lane }; };
  fb.draw(g, now, pos, p.font, small ? 17 : 22);
}
const shortLabel = (label: string, width: number) => (width < 62 ? label.replace(/^(Open|Closed) /, '$1 ').split(' ').map((x, i, a) => (a.length > 1 && i === 0 && x.length > 3 ? x.slice(0, 2) + '.' : x)).join(' ') : label);

/** Rings that shrink onto a pad and touch its edge exactly when it should be hit. */
export function drawRings(canvas: HTMLCanvasElement, s: LessonSession, lanes: Lane[], rects: Map<number, Rect>, tick: number, fb: Feedback, p: Palette, now: number, active: boolean): void {
  const c = prepare(canvas); if (!c) return;
  const { g } = c;
  const colors = new Map(lanes.map((l) => [l.pad, l.color]));
  const box = (r: Rect, grow: number) => { g.beginPath(); g.roundRect(r.x - grow, r.y - grow, r.w + grow * 2, r.h + grow * 2, Math.min(18, r.w * 0.16) + grow * 0.4); };
  if (active) {
    const lead = Math.min(1, s.beatTicks * 2 * s.secondsPerTick) / s.secondsPerTick;
    const count = new Map<number, number>();
    for (const n of s.notes) {
      if (n.t > tick + lead) break;
      if (n.verdict || n.t < tick - 0.15 / s.secondsPerTick) continue;
      const seen = count.get(n.pad) ?? 0; if (seen > 1) continue;
      count.set(n.pad, seen + 1);
      const r = rects.get(n.pad); if (!r) continue;
      const u = Math.max(0, (n.t - tick) / lead), color = colors.get(n.pad) ?? p.text;
      if (seen === 0) { g.fillStyle = alpha(color, 0.28 * (1 - u) ** 2); box(r, 0); g.fill(); }
      g.strokeStyle = alpha(seen ? color : mix(color, '#ffffff', 0.55), 1 - u * 0.75); g.lineWidth = 2 + 4 * (1 - u);
      box(r, u * r.w * 0.42); g.stroke();
    }
    if (s.waitingAt !== null) for (const n of s.upcoming()) {
      const r = rects.get(n.pad); if (!r) continue;
      const beat = fb.calm ? 0.5 : 0.5 + 0.5 * Math.sin(now / 170), color = colors.get(n.pad) ?? p.text;
      g.fillStyle = alpha(color, 0.12 + 0.2 * beat); box(r, 0); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 4; box(r, fb.calm ? 2 : 2 + 5 * beat); g.stroke();
    }
  }
  fb.draw(g, now, (pad) => { const r = rects.get(pad); return r ? { x: r.x + r.w / 2, y: r.y + r.h / 2 + 10, w: r.w } : null; }, p.font, 18);
}
