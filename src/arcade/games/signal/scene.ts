/** The room: window, lamp, radio, oscilloscope, paper tape and notebook. Still things are painted once, living things every frame. */
import { alpha, clamp, damp, glow, lerp, mixHex, stageCanvas } from '../../kit/draw';
import type { GameHost } from '../../types';
import { BAND } from './logic';

export interface Box { x: number; y: number; w: number; h: number }
type G = CanvasRenderingContext2D;
export type Sheet = (g: G, b: Box, t: number) => void;
export const INK = '#2c2436', PENCIL = '#6d6272', RED = '#b3382c', GREEN = '#8dffaa', AMBER = '#ffbf69';
export const HAND = "Georgia, 'Iowan Old Style', 'Palatino Linotype', serif", MONO = "'Courier New', ui-monospace, monospace";
export interface View {
  freq: number; clear: number; filter: number; gain: number; k1: number; k2: number;
  /** Pencil marks on the dial. */
  marks: { f: number; text: string }[];
  scope: { mode: 'wave' | 'figure' | 'beam'; /** Loudness of what is playing now, 0..1. */ hum: number; pitch: number; ratio: number; phase: number; still: number; side: number; letter: boolean; title: string };
  page: { lines: string[]; born: number }; sheet: Sheet | null; /** A pencil drawing for pages without a puzzle. */ doodle: Sheet | null;
  power: number; lamp: number; snow: number; aurora: number; dawn: number;
  lighthouse: number; plane: { show: number; x: number; near: number; landed: number };
  dialLit: boolean;
}
export interface Scene {
  view: View;
  /** Prints on the tape: a tone of some length, or a note at a height 0..1. */
  print(kind: 'tone' | 'note' | 'gap', long?: number, height?: number, color?: string): void;
  frame(dt: number): void; resize(): void;
}
const paper = (g: G, b: Box, r = 4) => { g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, r); };
export function text(g: G, s: string, x: number, y: number, size: number, o: { color?: string; font?: string; align?: CanvasTextAlign; style?: string } = {}): void {
  g.font = (o.style ?? '') + ' ' + size + 'px ' + (o.font ?? HAND); g.fillStyle = o.color ?? INK; g.textAlign = o.align ?? 'left'; g.textBaseline = 'middle'; g.fillText(s, x, y);
}
/** Writes words into a width and returns the height used. */
export function wrapText(g: G, s: string, x: number, y: number, width: number, size: number, color = INK, style = 'italic'): number {
  g.font = style + ' ' + size + 'px ' + HAND; g.fillStyle = color; g.textAlign = 'left'; g.textBaseline = 'middle';
  let line = '', at = y;
  for (const word of s.split(' ')) { const next = line ? line + ' ' + word : word; if (line && g.measureText(next).width > width) { g.fillText(line, x, at); line = word; at += size * 1.36; } else line = next; }
  g.fillText(line, x, at);
  return at + size * 1.36 - y;
}

/** Edda drew in the margins. One pencil drawing for each night, drawn line by line. */
export function doodle(night: number, since: () => number): Sheet {
  const circle = (x: number, y: number, r: number, from = 0, to = 6.4) => Array.from({ length: 25 }, (_, i) => { const a = from + ((to - from) * i) / 24; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
  const lines: number[][][][] = [
    [circle(0.7, 0.24, 0.13, 0.9, 5.4), circle(0.76, 0.21, 0.1, 1.5, 4.8), [[0.2, 0.92], [0.32, 0.1], [0.44, 0.92]], [[0.23, 0.72], [0.4, 0.62], [0.26, 0.5], [0.37, 0.4], [0.29, 0.3], [0.33, 0.18]], [[0, 0.93], [0.3, 0.9], [0.65, 0.95], [1, 0.9]], circle(0.32, 0.1, 0.09, -0.9, 0.9), circle(0.32, 0.1, 0.16, -0.9, 0.9), circle(0.32, 0.1, 0.23, -0.8, 0.8)],
    [[[0.12, 0.5], [0.72, 0.5], [0.72, 0.88], [0.12, 0.88], [0.12, 0.5]], [[0.12, 0.5], [0.24, 0.36], [0.84, 0.36], [0.72, 0.5]], [[0.84, 0.36], [0.84, 0.72], [0.72, 0.88]], [[0.78, 0.6], [0.93, 0.6], [0.93, 0.46]], circle(0.93, 0.43, 0.03), circle(0.4, 0.69, 0.1), [[0.3, 0.27], [0.3, 0.08], [0.38, 0.12]], circle(0.275, 0.27, 0.027), [[0.55, 0.22], [0.55, 0.02], [0.63, 0.06]], circle(0.525, 0.22, 0.027)],
    [[[0.06, 0.84], [0.94, 0.84], [0.94, 0.93], [0.06, 0.93], [0.06, 0.84]], [[0.14, 0.56], [0.86, 0.48]], [[0.14, 0.6], [0.86, 0.52]], circle(0.14, 0.5, 0.075), [[0.5, 0.52], [0.44, 0.84]], [[0.52, 0.52], [0.58, 0.84]], [[0.8, 0.53], [0.8, 0.84]], [[0.86, 0.5], [0.97, 0.36], [0.9, 0.2], [1, 0.05]]],
    [[[0.1, 0.5], [0.3, 0.4], [0.78, 0.42], [0.9, 0.5], [0.78, 0.58], [0.3, 0.58], [0.1, 0.5]], [[0.36, 0.42], [0.3, 0.16], [0.42, 0.16], [0.55, 0.42]], [[0.4, 0.58], [0.42, 0.86], [0.54, 0.86], [0.58, 0.58]], [[0.12, 0.48], [0.05, 0.3], [0.13, 0.3], [0.22, 0.43]], [[0.94, 0.3], [0.9, 0.5], [0.94, 0.7]], circle(0.7, 0.48, 0.03), circle(0.62, 0.48, 0.03)],
    [Array.from({ length: 70 }, (_, i) => { const a = i * 0.3, r = 0.02 + i * 0.0055; return [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r]; }), circle(0.14, 0.2, 0.02), circle(0.88, 0.14, 0.02), circle(0.92, 0.78, 0.02), circle(0.1, 0.84, 0.02), [[0.14, 0.2], [0.88, 0.14], [0.92, 0.78], [0.1, 0.84], [0.14, 0.2]]],
  ];
  return (g, b) => {
    const s = Math.min(b.w, b.h) * 0.8, ox = b.x + (b.w - s) / 2, oy = b.y + (b.h - s) / 2; let left = since() * 26; g.lineCap = g.lineJoin = 'round';
    for (const line of lines[night]) { if (left <= 0) return; for (const o of [0, 0.7]) { g.strokeStyle = o ? 'rgb(90 80 100 / 0.22)' : 'rgb(90 80 100 / 0.62)'; g.lineWidth = o ? 2.6 : 1.4; g.beginPath(); line.slice(0, Math.ceil(left) + 1).forEach(([x, y]) => g.lineTo(ox + x * s + o, oy + y * s + o)); g.stroke(); } left -= line.length; }
  };
}

export function createScene(host: GameHost): Scene {
  const canvas = stageCanvas(host), still = document.createElement('canvas');
  const view: View = {
    freq: 5, clear: 0, filter: 0.5, gain: 0.5, k1: 0.5, k2: 0.5, marks: [], scope: { mode: 'wave', hum: 0, pitch: 1, ratio: 1, phase: 0, still: 0, side: 0, letter: false, title: '' },
    page: { lines: [], born: 0 }, sheet: null, doodle: null, power: 0, lamp: 1, snow: 1, aurora: 0, dawn: 0, lighthouse: 0, plane: { show: 0, x: 0, near: 0, landed: 0 }, dialLit: true,
  };
  const tape: { at: number; long: number; height: number; kind: 'tone' | 'note' | 'gap'; color: string }[] = [];
  const odd = (n: number) => { const v = Math.sin(n * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); }, flakes = Array.from({ length: 170 }, (_, i) => ({ x: odd(i), y: odd(i + 500), d: 0.3 + odd(i + 900) ** 1.6 * 0.7 })), dust = Array.from({ length: 22 }, (_, i) => ({ x: (i * 0.381) % 1, y: (i * 0.618) % 1 }));
  let L = { tall: false, win: { x: 0, y: 0, w: 0, h: 0 }, radio: { x: 0, y: 0, w: 0, h: 0 }, scope: { x: 0, y: 0, w: 0, h: 0 }, dial: { x: 0, y: 0, w: 0, h: 0 }, book: { x: 0, y: 0, w: 0, h: 0 }, lamp: { x: 0, y: 0, s: 1 }, tape: { x: 0, y: 0, w: 0, h: 0 }, knobs: { x: 0, y: 0, w: 0, h: 0 }, desk: 0 };
  let flicker = 1, needle = 0, wind = 0, grain = 0;
  /** Hiss for the scope: new every frame, still while paused. */
  const fuzz = (i: number) => odd(i + grain * 173) - 0.5;

  const wood = (g: G, b: Box, a: string, c: string, seed: number, lines: number) => {
    g.save(); paper(g, b, Math.min(18, b.h * 0.06)); g.clip(); const f = g.createLinearGradient(0, b.y, 0, b.y + b.h); f.addColorStop(0, a); f.addColorStop(1, c); g.fillStyle = f; g.fillRect(b.x, b.y, b.w, b.h);
    for (let i = 0; i < lines; i++) { const y = b.y + ((i + 0.5) / lines) * b.h, k = Math.sin(i * 12.9 + seed) * 0.5 + 0.5; g.strokeStyle = 'rgb(20 8 2 / ' + (0.05 + k * 0.14) + ')'; g.lineWidth = 0.6 + k * 1.6; g.beginPath(); for (let j = 0; j <= 14; j++) g.lineTo(b.x + (j / 14) * b.w, y + Math.sin(j * 0.7 + i * 0.4 + seed) * (2 + k * 4)); g.stroke(); }
    g.restore();
  };
  const place = () => {
    const s = host.safe, tall = host.size.h > host.size.w, W = s.w, H = s.h;
    if (tall) {
      const top = s.y + 76, rh = Math.min(200, (H - 90) * 0.48), radio = { x: 8, y: top, w: W - 16, h: rh };
      L = { tall, win: { x: 0, y: 0, w: W, h: top + 40 }, radio, scope: { x: radio.x + 10, y: radio.y + 10, w: radio.w * 0.47, h: rh - 20 }, dial: { x: radio.x + radio.w * 0.53, y: radio.y + 10, w: radio.w * 0.44, h: rh * 0.34 }, knobs: { x: radio.x + radio.w * 0.53, y: radio.y + 10 + rh * 0.38, w: radio.w * 0.44, h: rh * 0.52 }, book: { x: 10, y: radio.y + rh + 32, w: W - 20, h: s.y + H - (radio.y + rh + 32) - 8 }, lamp: { x: W * 0.9, y: s.y + 26, s: 0.5 }, tape: { x: 8, y: radio.y + rh + 3, w: W - 16, h: 25 }, desk: radio.y + rh * 0.72 };
    } else {
      const radio = { x: s.x + W * 0.035, y: s.y + H * 0.405, w: W * 0.605, h: H * 0.435 }, p = radio.h * 0.075;
      L = { tall, win: { x: s.x + W * 0.05, y: s.y + 8, w: W * 0.44, h: H * 0.335 }, radio, scope: { x: radio.x + p, y: radio.y + p * 1.2, w: radio.w * 0.47, h: radio.h - p * 2.5 }, dial: { x: radio.x + radio.w * 0.525, y: radio.y + p * 1.2, w: radio.w * 0.44, h: radio.h * 0.31 }, knobs: { x: radio.x + radio.w * 0.525, y: radio.y + radio.h * 0.46, w: radio.w * 0.44, h: radio.h * 0.45 }, book: { x: s.x + W * 0.67, y: s.y + H * 0.045, w: W * 0.315, h: H * 0.8 }, lamp: { x: s.x + W * 0.575, y: s.y + H * 0.13, s: Math.min(1.15, H / 760) }, tape: { x: radio.x + radio.w * 0.05, y: radio.y - 31, w: radio.w * 0.72, h: 31 }, desk: s.y + H * 0.79 };
    }
    const { w, h, dpr } = host.size; still.width = Math.round(w * dpr); still.height = Math.round(h * dpr);
    const g = still.getContext('2d') as G; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); paint(g, w, h);
  };
  const paint = (g: G, w: number, h: number) => {
    const { win, radio, scope, dial, desk, tall } = L;
    // Wall of boards with a hole where the window is.
    g.fillStyle = '#2a1c1c'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 84) { g.fillStyle = (x / 84) % 2 ? 'rgb(255 190 140 / 0.018)' : 'rgb(0 0 0 / 0.1)'; g.fillRect(x, 0, 84, h); g.fillStyle = 'rgb(0 0 0 / 0.35)'; g.fillRect(x, 0, 2, h); }
    g.clearRect(win.x, win.y, win.w, win.h);
    if (!tall) {
      g.strokeStyle = '#4a2f22'; g.lineWidth = 16; g.strokeRect(win.x - 4, win.y - 4, win.w + 8, win.h + 8); g.strokeStyle = '#6b4630'; g.lineWidth = 3; g.strokeRect(win.x - 10, win.y - 10, win.w + 20, win.h + 20);
      g.fillStyle = '#4a2f22'; g.fillRect(win.x + win.w / 2 - 5, win.y, 10, win.h); g.fillRect(win.x, win.y + win.h * 0.5 - 4, win.w, 8); g.fillStyle = '#5b3a28'; g.fillRect(win.x - 24, win.y + win.h + 4, win.w + 48, 13);
      // Pinned things.
      g.save(); g.translate(win.x + win.w + 58, win.y + win.h * 0.72); g.rotate(-0.06); g.fillStyle = '#d8c9a4'; g.fillRect(-38, -28, 76, 56); g.strokeStyle = '#8d7a55'; g.lineWidth = 1; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(-6 + i * 2, 2, 26 - i * 6, 17 - i * 4, 0.4, 0, 7); g.stroke(); } g.fillStyle = RED; g.beginPath(); g.arc(0, -24, 3.4, 0, 7); g.fill(); g.restore();
    }
    wood(g, { x: -20, y: desk, w: w + 40, h: h - desk + 30 }, '#6a4128', '#2a160d', 3, 16);
    g.fillStyle = 'rgb(255 210 150 / 0.2)'; g.fillRect(0, desk, w, 2);
    // Radio.
    g.save(); g.shadowColor = 'rgb(0 0 0 / 0.65)'; g.shadowBlur = 34; g.shadowOffsetY = 18; g.fillStyle = '#3a2015'; paper(g, radio, 18); g.fill(); g.restore();
    wood(g, radio, '#955a35', '#4d2816', 9, 20); g.strokeStyle = 'rgb(255 214 160 / 0.35)'; g.lineWidth = 1.5; paper(g, { x: radio.x + 1, y: radio.y + 1, w: radio.w - 2, h: radio.h - 2 }, 17); g.stroke();
    const m = tall ? 5 : 13, plate = { x: radio.x + m, y: radio.y + m, w: radio.w - m * 2, h: radio.h - m * 2 }, f = g.createLinearGradient(0, plate.y, 0, plate.y + plate.h); f.addColorStop(0, '#39403c'); f.addColorStop(0.5, '#2b312f'); f.addColorStop(1, '#1e2322'); g.fillStyle = f; paper(g, plate, 9); g.fill(); g.strokeStyle = 'rgb(0 0 0 / 0.6)'; g.lineWidth = 2; g.stroke();
    if (!tall) for (const [x, y] of [[plate.x + 11, plate.y + 11], [plate.x + plate.w - 11, plate.y + 11], [plate.x + 11, plate.y + plate.h - 11], [plate.x + plate.w - 11, plate.y + plate.h - 11]]) { g.fillStyle = '#8a8f84'; g.beginPath(); g.arc(x, y, 3.6, 0, 7); g.fill(); g.strokeStyle = '#33383a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - 2.4, y - 1.6); g.lineTo(x + 2.4, y + 1.6); g.stroke(); }
    g.fillStyle = '#0b0f0d'; paper(g, { x: scope.x - 6, y: scope.y - 6, w: scope.w + 12, h: scope.h + 12 }, 22); g.fill(); g.strokeStyle = '#767c70'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#15100b'; paper(g, { x: dial.x - 5, y: dial.y - 5, w: dial.w + 10, h: dial.h + 10 }, 8); g.fill(); g.strokeStyle = '#b08d57'; g.lineWidth = 2; g.stroke();
    if (!tall) text(g, 'KESTREL POINT  ·  RECEIVER 7', radio.x + radio.w * 0.745, radio.y + radio.h * 0.945, 9.5, { color: 'rgb(230 220 190 / 0.45)', font: MONO, align: 'center' });
    if (!tall) { // A mug, half on its own ring.
      const x = host.safe.x + host.safe.w * 0.075, y = host.safe.y + host.safe.h * 0.925; g.save(); g.translate(host.safe.x + host.safe.w * 0.6, y + 6); g.rotate(-0.09); g.fillStyle = 'rgb(0 0 0 / 0.3)'; g.fillRect(4, 6, 150, 8); g.fillStyle = '#d9a441'; g.fillRect(0, 0, 132, 8); g.fillStyle = '#b8862c'; g.fillRect(0, 5, 132, 3); g.fillStyle = '#e8d2ac'; g.beginPath(); g.moveTo(132, 0); g.lineTo(150, 4); g.lineTo(132, 8); g.fill(); g.fillStyle = INK; g.beginPath(); g.moveTo(145, 2.8); g.lineTo(150, 4); g.lineTo(145, 5.2); g.fill(); g.fillStyle = '#c4574c'; g.fillRect(-10, 0, 10, 8); g.restore(); g.fillStyle = 'rgb(0 0 0 / 0.3)'; g.beginPath(); g.ellipse(x + 5, y + 24, 30, 8, 0, 0, 7); g.fill(); g.strokeStyle = '#41605a'; g.lineWidth = 6; g.beginPath(); g.arc(x + 24, y, 11, -1.4, 1.5); g.stroke(); const mug = g.createLinearGradient(x - 23, 0, x + 23, 0); mug.addColorStop(0, '#7fa89a'); mug.addColorStop(1, '#34544c'); g.fillStyle = mug; g.beginPath(); g.moveTo(x - 23, y - 22); g.lineTo(x + 23, y - 22); g.lineTo(x + 20, y + 24); g.lineTo(x - 20, y + 24); g.fill(); g.fillStyle = '#21120b'; g.beginPath(); g.ellipse(x, y - 22, 23, 6, 0, 0, 7); g.fill();
    }
  };

  /* ---- outside ---- */
  const outside = (g: G, t: number, dt: number) => {
    const { win } = L, { x, y, w, h } = win; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    const sky = g.createLinearGradient(0, y, 0, y + h), d = view.dawn; sky.addColorStop(0, mixHex('#071028', '#3a4f8c', d)); sky.addColorStop(0.6, mixHex('#16305c', '#d98a7a', d)); sky.addColorStop(1, mixHex('#2c4d7c', '#ffd9a0', d)); g.fillStyle = sky; g.fillRect(x, y, w, h);
    const stars = clamp(1 - view.snow * 1.2); if (stars > 0) for (let i = 0; i < 60; i++) { g.fillStyle = alpha('#ffffff', stars * (1 - d) * (0.35 + 0.5 * Math.abs(Math.sin(t * 0.6 + i)))); g.fillRect(x + ((i * 0.618) % 1) * w, y + ((i * 0.7548) % 1) * h * 0.7, 1.6, 1.6); }
    if (view.aurora > 0.01) { g.globalCompositeOperation = 'lighter'; for (let b = 0; b < 3; b++) for (let i = 0; i < 46; i++) { const k = i / 45, px = x + k * w, wave = Math.sin(k * 5 + t * 0.35 + b * 1.9) * 0.1 + Math.sin(k * 11 - t * 0.25 + b) * 0.05, base = y + h * (0.52 + b * 0.07 + wave), tall = h * (0.32 + 0.14 * Math.sin(k * 9 + t * 0.7 + b * 2)), a = view.aurora * (0.17 + 0.12 * Math.sin(k * 23 + t * 1.1)); const c = g.createLinearGradient(0, base - tall, 0, base); c.addColorStop(0, alpha(['#9a5cff', '#4d8dff', '#ff7ac8'][b], 0)); c.addColorStop(0.55, alpha(['#58ffb0', '#3be0ff', '#a26bff'][b], a)); c.addColorStop(1, alpha('#7bffb8', 0)); g.fillStyle = c; g.fillRect(px, base - tall, w / 44 + 1, tall); } g.globalCompositeOperation = 'source-over'; }
    if (d > 0) { g.globalCompositeOperation = 'lighter'; glow(g, x + w * 0.68, y + h * 0.78, h * 0.75, '#ffb066', d * 0.9); g.globalCompositeOperation = 'source-over'; }
    // Far hills, the mast, the shore.
    g.fillStyle = mixHex('#0d1a36', '#6d5f8c', d); g.beginPath(); g.moveTo(x, y + h); for (let i = 0; i <= 30; i++) g.lineTo(x + (i / 30) * w, y + h * (0.74 - 0.09 * Math.sin(i * 0.5 + 1) - 0.04 * Math.sin(i * 1.3))); g.lineTo(x + w, y + h); g.fill();
    if (view.lighthouse > 0) { const lx = x + w * 0.16, ly = y + h * 0.56, a = t * 0.8; g.globalAlpha = view.lighthouse; g.fillStyle = '#c9d3e6'; g.beginPath(); g.moveTo(lx - 5, ly + h * 0.2); g.lineTo(lx + 5, ly + h * 0.2); g.lineTo(lx + 3, ly); g.lineTo(lx - 3, ly); g.fill(); g.globalCompositeOperation = 'lighter'; const c = Math.cos(a), beam = g.createLinearGradient(lx, 0, lx + c * w * 0.7, 0); beam.addColorStop(0, 'rgb(255 240 190 / 0.5)'); beam.addColorStop(1, 'rgb(255 240 190 / 0)'); g.fillStyle = beam; g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + c * w * 0.7, ly - h * 0.12); g.lineTo(lx + c * w * 0.7, ly + h * 0.1); g.fill(); glow(g, lx, ly, 22, '#ffe9a8', 0.5 + 0.5 * Math.max(0, Math.sin(a))); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
    g.fillStyle = mixHex('#b8cbe8', '#ffe6d6', d); g.beginPath(); g.moveTo(x, y + h); for (let i = 0; i <= 20; i++) g.lineTo(x + (i / 20) * w, y + h * (0.86 + 0.03 * Math.sin(i * 0.8))); g.lineTo(x + w, y + h); g.fill();
    const mx = x + w * 0.83; g.strokeStyle = mixHex('#050a16', '#3d3350', d); g.lineWidth = 2; g.beginPath(); g.moveTo(mx - 9, y + h * 0.88); g.lineTo(mx, y + h * 0.24); g.lineTo(mx + 9, y + h * 0.88); for (let i = 0; i < 7; i++) { const k = i / 7, k2 = (i + 1) / 7, yy = (v: number) => y + h * (0.88 - v * 0.64); g.moveTo(mx - 9 * (1 - k), yy(k)); g.lineTo(mx + 9 * (1 - k2), yy(k2)); } g.stroke();
    g.globalCompositeOperation = 'lighter'; glow(g, mx, y + h * 0.24, 20, '#ff5340', 0.35 + 0.65 * Math.max(0, Math.sin(t * 1.6))); g.globalCompositeOperation = 'source-over';
    const p = view.plane;
    if (p.show > 0.01) {
      const run = y + h * 0.9; g.globalAlpha = p.show; g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const k = i / 6; glow(g, x + w * 0.5 + s * lerp(w * 0.17, w * 0.025, k), lerp(y + h * 0.98, y + h * 0.8, k), lerp(9, 4, k), '#ffcf7a', 0.6 + p.landed * 0.4); }
      g.strokeStyle = alpha('#8dffaa', 0.2 + 0.25 * p.near); g.lineWidth = 2; g.setLineDash([5, 8]); g.beginPath(); g.moveTo(x + w * 0.5, y + h * 0.8); g.lineTo(x + w * 0.5, y + h * 0.06); g.stroke(); g.setLineDash([]);
      const px = x + w * (0.5 + clamp(p.x, -1.2, 1.2) * 0.36 * (1 - p.landed)), py = lerp(y + h * (0.12 + p.near * 0.45), run - 6, p.landed), z = 5 + p.near * 9 + p.landed * 3; g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#060a14'; g.beginPath(); g.ellipse(px, py, z * 0.42, z * 0.42, 0, 0, 7); g.fill(); g.fillRect(px - z * 2.2, py - z * 0.12, z * 4.4, z * 0.22); g.fillRect(px - z * 0.08, py - z, z * 0.16, z); g.fillRect(px - z * 0.7, py - z, z * 1.4, z * 0.14);
      g.globalCompositeOperation = 'lighter'; glow(g, px - z * 2.2, py, z * 1.2, '#ff5340', 0.8); glow(g, px + z * 2.2, py, z * 1.2, '#58ff9a', 0.8); glow(g, px, py, z * 2.4, '#fff0c4', 0.75); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    wind += dt * (0.03 + view.snow * 0.07);
    g.fillStyle = mixHex('#eef5ff', '#ffe9d9', d); const many = flakes.length * clamp(0.12 + view.snow);
    for (let i = 0; i < many; i++) { const f = flakes[i], fx = (((f.x + wind * f.d + Math.sin(t * 0.7 + i) * 0.01) % 1) + 1) % 1, fy = (f.y + t * 0.06 * f.d * (0.6 + view.snow * 0.8)) % 1, r = f.d * (w > 500 ? 2.5 : 1.8); g.globalAlpha = 0.25 + f.d * 0.6; g.beginPath(); g.arc(x + fx * w, y + fy * h, r, 0, 7); g.fill(); }
    g.globalAlpha = 1; // Frost in the corners.
    for (const [cx, cy] of [[x, y + h], [x + w, y + h], [x, y], [x + w, y]]) glow(g, cx, cy, h * 0.42, '#cfe4ff', 0.28);
    g.restore();
  };

  /* ---- the radio's living parts ---- */
  const drawScope = (g: G, t: number) => {
    const b = L.scope, s = view.scope, cx = b.x + b.w / 2, cy = b.y + b.h / 2, on = view.power; g.save(); paper(g, b, 18); g.clip();
    const face = g.createRadialGradient(cx, cy, 0, cx, cy, b.w * 0.7); face.addColorStop(0, '#0d2f1e'); face.addColorStop(1, '#03100a'); g.fillStyle = face; g.fillRect(b.x, b.y, b.w, b.h);
    g.strokeStyle = 'rgb(120 255 170 / 0.13)'; g.lineWidth = 1; g.beginPath(); for (let i = 1; i < 10; i++) { g.moveTo(b.x + (b.w * i) / 10, b.y); g.lineTo(b.x + (b.w * i) / 10, b.y + b.h); } for (let i = 1; i < 8; i++) { g.moveTo(b.x, b.y + (b.h * i) / 8); g.lineTo(b.x + b.w, b.y + (b.h * i) / 8); } g.stroke(); g.strokeStyle = 'rgb(120 255 170 / 0.3)'; g.beginPath(); g.moveTo(cx, b.y); g.lineTo(cx, b.y + b.h); g.moveTo(b.x, cy); g.lineTo(b.x + b.w, cy); g.stroke();
    if (on > 0.05) {
      const path = new Path2D();
      if (s.mode === 'figure') {
        const r = Math.min(b.w, b.h) * 0.4, jit = (1 - s.still) * 0.012;
        for (let i = 0; i <= 320; i++) { const a = (i / 320) * Math.PI * 2 * 4, x = Math.sin(a + s.phase) + fuzz(i) * jit, y = Math.sin(a * s.ratio); path.lineTo(cx + x * r, cy - y * r); }
      } else if (s.mode === 'beam') {
        // Two hands on two keys. On the beam their marks close up into one line.
        for (let i = 0; i <= 120; i++) { const k = i / 120, u = (t * 4 - (1 - k) * 16) % 8, v = ((u % 8) + 8) % 8, a = v < 1.6 || (v >= 3.2 && v < 7.2), heard = Math.abs(s.side) < 0.02 ? true : s.side > 0 ? a : !a, h = heard ? -b.h * 0.2 * (s.side < -0.02 ? -1 : s.side > 0.02 ? 1 : 0) : 0, amp = heard ? 1 : 0.06; path.lineTo(b.x + k * b.w, cy + h + Math.sin(i * 2.4) * b.h * 0.055 * amp); }
      } else {
        const gain = 0.35 + view.gain * 0.8, n = 1 - view.clear;
        for (let i = 0; i <= 170; i++) { const k = i / 170, edge = Math.sin(Math.PI * k) ** 0.4, hiss = fuzz(i) * 1.5 * n * (0.35 + view.filter * 0.75), sig = Math.sin(k * 22 * s.pitch + t * 9) * (0.16 + s.hum * 0.75) * view.clear + Math.sin(k * 41 * s.pitch - t * 5) * s.hum * 0.25 * view.clear; path.lineTo(b.x + k * b.w, cy - (sig + hiss * 0.5) * edge * gain * b.h * 0.42); }
      }
      g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round'; for (const [lw, a] of [[11, 0.09], [5, 0.24], [2, 1]]) { g.lineWidth = L.tall ? lw * 0.75 : lw; g.strokeStyle = alpha(GREEN, a * on); g.stroke(path); } g.globalCompositeOperation = 'source-over';
      if (s.mode === 'beam') { const x = cx + clamp(s.side * 1.6, -1, 1) * b.w * 0.42, y = b.y + b.h * 0.86; g.fillStyle = 'rgb(120 255 170 / 0.25)'; g.fillRect(cx - b.w * 0.05, y - 7, b.w * 0.1, 14); g.fillStyle = GREEN; g.beginPath(); g.moveTo(x, y - 9); g.lineTo(x + 7, y); g.lineTo(x, y + 9); g.lineTo(x - 7, y); g.fill(); text(g, 'N', b.x + b.w * 0.07, y, 15, { color: s.side < -0.02 ? GREEN : 'rgb(120 255 170 / 0.4)', font: MONO, align: 'center', style: 'bold' }); text(g, 'A', b.x + b.w * 0.93, y, 15, { color: s.side > 0.02 ? GREEN : 'rgb(120 255 170 / 0.4)', font: MONO, align: 'center', style: 'bold' }); }
      if (s.title) text(g, s.title, b.x + 12, b.y + 16, L.tall ? 10 : 13, { color: 'rgb(150 255 185 / 0.85)', font: MONO });
    }
    const shine = g.createLinearGradient(b.x, b.y, b.x + b.w * 0.5, b.y + b.h); shine.addColorStop(0, 'rgb(255 255 255 / 0.13)'); shine.addColorStop(0.35, 'rgb(255 255 255 / 0)'); g.fillStyle = shine; g.fillRect(b.x, b.y, b.w, b.h); g.restore();
  };
  const knob = (g: G, x: number, y: number, r: number, v: number, name: string, labelY: number) => {
    g.fillStyle = 'rgb(0 0 0 / 0.5)'; g.beginPath(); g.arc(x + 2, y + 4, r * 1.06, 0, 7); g.fill(); g.strokeStyle = 'rgb(230 220 190 / 0.5)'; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= 10; i++) { const a = -2.36 + (i / 10) * 4.72; g.moveTo(x + Math.sin(a) * r * 1.14, y - Math.cos(a) * r * 1.14); g.lineTo(x + Math.sin(a) * r * 1.27, y - Math.cos(a) * r * 1.27); } g.stroke();
    const f = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); f.addColorStop(0, '#6b5546'); f.addColorStop(0.7, '#2a1d17'); f.addColorStop(1, '#120b08'); g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.save(); g.translate(x, y); g.rotate(-2.36 + v * 4.72); g.strokeStyle = 'rgb(255 235 200 / 0.09)'; for (let i = 0; i < 18; i++) { g.rotate(Math.PI / 9); g.beginPath(); g.moveTo(0, -r * 0.84); g.lineTo(0, -r); g.stroke(); } g.fillStyle = '#c9a05e'; g.beginPath(); g.arc(0, 0, r * 0.62, 0, 7); g.fill(); const br = g.createLinearGradient(-r, -r, r, r); br.addColorStop(0, 'rgb(255 245 210 / 0.55)'); br.addColorStop(0.5, 'rgb(255 245 210 / 0)'); br.addColorStop(1, 'rgb(60 30 0 / 0.4)'); g.fillStyle = br; g.fill(); g.strokeStyle = '#fff4d8'; g.lineWidth = Math.max(2, r * 0.09); g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -r * 0.3); g.lineTo(0, -r * 0.88); g.stroke(); g.restore();
    if (!L.tall) text(g, name, x, labelY, 10.5, { color: 'rgb(235 225 195 / 0.7)', font: MONO, align: 'center' });
  };
  const drawRadio = (g: G, t: number, dt: number) => {
    drawScope(g, t);
    const d = L.dial, on = view.power * (view.dialLit ? 1 : 0.25), px = (f: number) => d.x + d.w * (0.05 + 0.9 * ((f - BAND.lo) / (BAND.hi - BAND.lo)));
    const lit = g.createLinearGradient(0, d.y, 0, d.y + d.h); lit.addColorStop(0, mixHex('#2b2014', '#ffdf9e', on)); lit.addColorStop(1, mixHex('#1d150d', '#e79a45', on)); g.fillStyle = lit; paper(g, d, 5); g.fill();
    g.fillStyle = '#4a2a12'; const small = L.tall ? 9 : 13; for (let i = 0; i <= 60; i++) { const f = BAND.lo + i / 10, big = i % 10 === 0, x = px(f), l = big ? 0.3 : i % 5 === 0 ? 0.2 : 0.12; g.fillRect(x - (big ? 1 : 0.5), d.y + d.h * 0.46 - (d.h * l) / 2, big ? 2 : 1, d.h * l); if (big) text(g, String(f), x, d.y + d.h * 0.17, small, { color: '#4a2a12', font: MONO, align: 'center', style: 'bold' }); }
    for (const m of view.marks) { const x = px(m.f); g.strokeStyle = '#2b4f9a'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, d.y + d.h * 0.46, L.tall ? 9 : 13, d.h * 0.24, -0.15, 0, 6.6); g.stroke(); }
    text(g, view.freq.toFixed(2) + ' MHz', d.x + d.w / 2, d.y + d.h * 0.81, L.tall ? 12 : 17, { color: '#5a2f10', font: MONO, align: 'center', style: 'bold' });
    const nx = px(view.freq); g.fillStyle = 'rgb(0 0 0 / 0.25)'; g.fillRect(nx + 2, d.y, 2, d.h); g.fillStyle = '#d5321f'; g.fillRect(nx - 1.5, d.y, 3, d.h);
    if (on > 0.5) { g.globalCompositeOperation = 'lighter'; glow(g, d.x + d.w / 2, d.y + d.h / 2, d.w * 0.62, '#ff9d3c', 0.22 * on); g.globalCompositeOperation = 'source-over'; }
    const k = L.knobs, r = Math.min(k.h * 0.36, k.w * 0.17), ky = k.y + k.h * (L.tall ? 0.5 : 0.42); knob(g, k.x + k.w * 0.17, ky, r, view.k1, 'TUNE', ky + r * 1.55); knob(g, k.x + k.w * 0.49, ky, r * 0.72, view.k2, 'FINE', ky + r * 1.55);
    for (const [x, v, name] of [[0.68, view.filter, 'FILTER'], [0.79, view.gain, 'GAIN']] as const) { const sx = k.x + k.w * x, top = ky - r, len = r * 2; g.fillStyle = '#080a09'; paper(g, { x: sx - 3, y: top, w: 6, h: len }, 3); g.fill(); g.fillStyle = '#e9dfc4'; paper(g, { x: sx - 8, y: top + (1 - v) * (len - 9), w: 16, h: 9 }, 2); g.fill(); g.fillStyle = '#a33'; g.fillRect(sx - 8, top + (1 - v) * (len - 9) + 4, 16, 1.5); if (!L.tall) text(g, name, sx, ky + r * 1.55, 9.5, { color: 'rgb(235 225 195 / 0.7)', font: MONO, align: 'center' }); }
    // Signal meter.
    needle = damp(needle, view.clear * (0.86 + 0.1 * Math.sin(t * 9)) * view.power, 7, dt); const mx = k.x + k.w * 0.92, mr = Math.min(k.w * 0.062, r * 0.6); g.fillStyle = '#efe3c2'; g.beginPath(); g.arc(mx, ky, mr * 1.15, Math.PI, 0); g.lineTo(mx + mr * 1.15, ky + mr * 0.45); g.lineTo(mx - mr * 1.15, ky + mr * 0.45); g.fill(); g.strokeStyle = RED; g.lineWidth = 3; g.beginPath(); g.arc(mx, ky, mr * 0.9, -Math.PI * 0.32, 0); g.stroke(); const a = -Math.PI * (1 - needle); g.strokeStyle = '#21180f'; g.lineWidth = 1.7; g.beginPath(); g.moveTo(mx, ky + mr * 0.2); g.lineTo(mx + Math.cos(a) * mr, ky + Math.sin(a) * mr); g.stroke(); if (!L.tall) text(g, 'SIGNAL', mx, ky + r * 1.55, 9.5, { color: 'rgb(235 225 195 / 0.7)', font: MONO, align: 'center' });
  };
  const drawTape = (g: G, t: number) => {
    const b = L.tape, speed = L.tall ? 42 : 66; g.save(); g.fillStyle = 'rgb(0 0 0 / 0.35)'; g.fillRect(b.x + 3, b.y + 4, b.w, b.h); g.fillStyle = '#efe4c8'; g.fillRect(b.x, b.y, b.w, b.h); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip();
    g.fillStyle = 'rgb(120 90 60 / 0.35)'; for (let i = 0; i < b.w / 13 + 2; i++) { const x = b.x + b.w - ((i * 13 + ((t * speed) % 13)) % (b.w + 13)); g.fillRect(x, b.y + 2, 3, 2); g.fillRect(x, b.y + b.h - 4, 3, 2); }
    while (tape.length && (t - tape[0].at) * speed > b.w + 60) tape.shift();
    for (const m of tape) { const x = b.x + b.w - 26 - (t - m.at) * speed; if (m.kind === 'gap') { g.fillStyle = 'rgb(179 56 44 / 0.6)'; g.fillRect(x, b.y + 5, 1.5, b.h - 10); continue; } const y = m.kind === 'tone' ? b.y + b.h / 2 : b.y + b.h - 7 - m.height * (b.h - 14), shown = Math.min(m.long, t - m.at) * speed; g.fillStyle = m.color; g.beginPath(); g.roundRect(x - 2, y - 3, Math.max(6, shown), 6, 3); g.fill(); }
    g.fillStyle = '#5c4a33'; g.fillRect(b.x + b.w - 20, b.y, 20, b.h); g.fillStyle = '#c9a05e'; g.fillRect(b.x + b.w - 23, b.y, 3, b.h); g.restore();
  };
  const drawBook = (g: G, t: number) => {
    const b = L.book, wide = b.w > b.h * 1.2, pages = view.page.lines; g.save();
    if (!L.tall) { g.translate(b.x + b.w / 2, b.y + b.h / 2); g.rotate(0.014); g.translate(-b.x - b.w / 2, -b.y - b.h / 2); }
    g.save(); g.shadowColor = 'rgb(0 0 0 / 0.55)'; g.shadowBlur = 24; g.shadowOffsetY = 10; g.fillStyle = '#5d2b24'; paper(g, { x: b.x - 6, y: b.y - 5, w: b.w + 12, h: b.h + 11 }, 8); g.fill(); g.restore();
    const f = g.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h); f.addColorStop(0, '#f6ebcf'); f.addColorStop(1, '#dfcda2'); g.fillStyle = f; paper(g, b, 4); g.fill(); g.save(); g.clip();
    g.strokeStyle = 'rgb(70 110 160 / 0.17)'; g.lineWidth = 1; g.beginPath(); for (let y = b.y + (wide ? 22 : 52); y < b.y + b.h; y += wide ? 18 : 25) { g.moveTo(b.x, y); g.lineTo(b.x + b.w, y); } g.stroke();
    if (!wide) { g.strokeStyle = 'rgb(190 60 50 / 0.3)'; g.beginPath(); g.moveTo(b.x + 30, b.y); g.lineTo(b.x + 30, b.y + b.h); g.stroke(); g.strokeStyle = 'rgb(120 70 30 / 0.13)'; g.lineWidth = 5; g.beginPath(); g.arc(b.x + b.w * 0.86, b.y + b.h * 0.95, 34, 0, 7); g.stroke(); }
    else if (view.sheet) { const c = g.createLinearGradient(b.x + b.w * 0.4, 0, b.x + b.w * 0.46, 0); c.addColorStop(0, 'rgb(90 50 20 / 0)'); c.addColorStop(0.5, 'rgb(90 50 20 / 0.3)'); c.addColorStop(1, 'rgb(90 50 20 / 0)'); g.fillStyle = c; g.fillRect(b.x + b.w * 0.4, b.y, b.w * 0.06, b.h); }
    // Words appear as if written.
    const size = wide ? 13.5 : clamp(b.w * 0.051, 16, 21), left = b.x + (wide ? 12 : 42), width = (wide && view.sheet ? b.w * 0.4 : b.w) - (wide ? 20 : 58); let y = b.y + (wide ? 19 : 38), letters = (t - view.page.born) * 38;
    for (const line of pages) { const shown = line.slice(0, Math.max(0, Math.floor(letters))); letters -= line.length + 8; if (!shown) break; y += wrapText(g, shown, left, y, width, size, INK) + size * 0.45; }
    if (!view.sheet && view.doodle && !wide) view.doodle(g, { x: b.x + 42, y: b.y + b.h * 0.42, w: b.w - 62, h: b.h * 0.42 }, t);
    if (view.sheet) view.sheet(g, wide ? { x: b.x + b.w * 0.45, y: b.y + 6, w: b.w * 0.55 - 10, h: b.h - 12 } : { x: b.x + 42, y: b.y + b.h * 0.42, w: b.w - 62, h: b.h * 0.55 }, t);
    g.restore(); g.restore();
  };
  const drawLamp = (g: G) => {
    const { x, y, s } = L.lamp, v = view.lamp * flicker; if (!L.tall) {
      const base = L.radio.y + 4; g.strokeStyle = '#a07a3e'; g.lineWidth = 7 * s; g.beginPath(); g.moveTo(x, y + 34 * s); g.lineTo(x, base); g.stroke(); g.strokeStyle = 'rgb(255 236 180 / 0.6)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - 2, y + 34 * s); g.lineTo(x - 2, base); g.stroke();
      g.fillStyle = mixHex('#13241b', '#2f6b4a', v); g.beginPath(); g.moveTo(x - 44 * s, y - 6 * s); g.quadraticCurveTo(x, y - 40 * s, x + 44 * s, y - 6 * s); g.lineTo(x + 76 * s, y + 40 * s); g.lineTo(x - 76 * s, y + 40 * s); g.fill(); const sh = g.createLinearGradient(0, y - 30 * s, 0, y + 40 * s); sh.addColorStop(0, 'rgb(255 255 255 / 0.18)'); sh.addColorStop(1, alpha('#ffe08a', 0.55 * v)); g.fillStyle = sh; g.fill();
      g.fillStyle = mixHex('#3b3020', '#fff3cf', v); g.beginPath(); g.ellipse(x, y + 40 * s, 76 * s, 7 * s, 0, 0, 7); g.fill();
    }
    g.globalCompositeOperation = 'lighter'; glow(g, x, y + 50 * s, 330 * s, '#ff9a42', 0.42 * v); glow(g, x, y + 44 * s, 130 * s, '#ffd998', 0.5 * v); if (!L.tall) glow(g, x + 60, L.desk + 40, 420 * s, '#ff8a36', 0.2 * v);
    g.globalCompositeOperation = 'source-over';
  };
  place();
  return {
    view, resize: place,
    print(kind, long = 0.1, height = 0.5, color = INK) { tape.push({ kind, long, height, color, at: host.time }); if (tape.length > 160) tape.shift(); },
    frame(dt) {
      const g = canvas.begin(), { w, h } = host.size, t = host.time; if (dt > 0) grain = (grain + 1) % 997;
      flicker = damp(flicker, 0.95 + Math.sin(t * 2.1) * 0.02 + (Math.sin(t * 0.7) > 0.985 && !host.calm ? -0.15 : 0), 12, dt);
      outside(g, t, dt); g.drawImage(still, 0, 0, w, h);
      // Night shade: everything far from the lamp sinks into the dark.
      const { lamp } = L, shade = g.createRadialGradient(lamp.x, lamp.y + 160 * lamp.s, 40, lamp.x, lamp.y + 200 * lamp.s, Math.max(w, h) * 0.8), dark = 1 - view.lamp * 0.32 - view.dawn * 0.35;
      if (!L.tall) { g.save(); g.beginPath(); g.rect(0, 0, w, h); g.rect(L.win.x, L.win.y, L.win.w, L.win.h); g.clip('evenodd'); shade.addColorStop(0, 'rgb(10 4 12 / ' + (1 - view.lamp) * 0.6 + ')'); shade.addColorStop(1, 'rgb(6 3 14 / ' + clamp(dark) + ')'); g.fillStyle = shade; g.fillRect(0, 0, w, h); g.restore(); if (view.aurora > 0.01 || view.dawn > 0.01) { g.globalCompositeOperation = 'lighter'; glow(g, L.win.x + L.win.w / 2, L.win.y + L.win.h, L.win.w * 0.9, view.dawn > 0.01 ? '#ff9c6a' : '#3dffa8', Math.max(view.aurora, view.dawn) * 0.3); g.globalCompositeOperation = 'source-over'; } }
      drawLamp(g); drawRadio(g, t, dt); drawTape(g, t); drawBook(g, t);
      if (view.lamp < 0.98) { g.fillStyle = 'rgb(6 6 22 / ' + (1 - view.lamp) * 0.5 * (1 - view.dawn * 0.8) + ')'; g.fillRect(0, 0, w, h); }
      g.globalCompositeOperation = 'lighter'; for (const [i, d] of dust.entries()) { const a = i * 2.4, x = lamp.x + Math.sin(t * 0.11 + a) * 210 * d.x * 1.6, y = lamp.y + 70 + ((d.y * 260 + t * 5 * (0.4 + d.x)) % 260); g.globalAlpha = 0.28 * view.lamp * Math.sin((Math.PI * (y - lamp.y - 70)) / 260); g.fillStyle = '#ffd9a0'; g.fillRect(x, y, 1.8, 1.8); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    },
  };
}
