/** The rune stone under the scene: the rhythm and the tune to play, as something to read. Left to right is time, a glowing line is now. */
import { alpha, clamp, ease, glow, label, mixHex } from '../../kit/draw';
import { DRUMS, ITEMS, RELICS, type Crypt, type ItemId, type RelicId, type Rune } from './logic';
import { noteName, SING_SCALE, SPELLS, type SpellId } from './tunes';

type G = CanvasRenderingContext2D;
export interface Rect { x: number; y: number; w: number; h: number }
export const DRUM_COLORS = ['#c084ff', '#ff8f5c', '#ffe14d', '#5ce1ff'];
export const DRUM_SHAPES = ['●', '◆', '▲', '■'];
export const NOTE_COLORS = ['#7b8cff', '#4db8ff', '#3fe0d0', '#4be38a', '#b6e84f', '#ffd84d', '#ff9d5c', '#ff6f9f'];
export const padColor = (pad: number): string => (pad < 4 ? DRUM_COLORS[pad] : NOTE_COLORS[(pad - 4) % 8]);
export function shape(g: G, x: number, y: number, r: number, pad: number): void {
  g.beginPath();
  if (pad === 0 || pad > 3) g.arc(x, y, r, 0, 7);
  else if (pad === 1) { g.moveTo(x, y - r * 1.25); g.lineTo(x + r * 1.1, y); g.lineTo(x, y + r * 1.25); g.lineTo(x - r * 1.1, y); g.closePath(); }
  else if (pad === 2) { g.moveTo(x, y - r * 1.15); g.lineTo(x + r * 1.15, y + r * 0.85); g.lineTo(x - r * 1.15, y + r * 0.85); g.closePath(); }
  else g.roundRect(x - r * 0.92, y - r * 0.92, r * 1.84, r * 1.84, r * 0.25);
}
function slab(g: G, q: Rect, accent: string, live: number): void {
  g.fillStyle = 'rgb(6 4 14 / 0.55)'; g.beginPath(); g.roundRect(q.x - 3, q.y + 4, q.w + 6, q.h + 3, 20); g.fill();
  const f = g.createLinearGradient(0, q.y, 0, q.y + q.h); f.addColorStop(0, '#3a3454'); f.addColorStop(0.12, '#241f3a'); f.addColorStop(1, '#15112a');
  g.fillStyle = f; g.beginPath(); g.roundRect(q.x, q.y, q.w, q.h, 17); g.fill();
  g.strokeStyle = mixHex('#5a5180', accent, live); g.lineWidth = 2.5; g.stroke();
  g.strokeStyle = 'rgb(255 255 255 / 0.05)'; g.lineWidth = 1; g.beginPath(); g.roundRect(q.x + 6, q.y + 6, q.w - 12, q.h - 12, 12); g.stroke();
}
function tag(g: G, q: Rect, text: string, color: string, font: string, narrow: boolean, sub = ''): void {
  const size = narrow ? 13 : 17; g.font = '850 ' + size + 'px ' + font; const w = g.measureText(text).width + size * 1.6, x = q.x + 14, y = q.y - size * 0.72;
  g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, size * 1.62, size * 0.5); g.fill();
  g.fillStyle = '#120c22'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(text, x + size * 0.8, y + size * 0.86);
  if (sub) label(g, sub, x + w + 10, y + size * 0.86, size * 0.86, { color: '#ece6ff', font, align: 'left', weight: 700 });
}
interface View { beat: number; font: string; accent: string; shift: number; narrow: boolean; calm: boolean; expert: boolean }

function rune(g: G, r: Rune, x: number, y: number, size: number, v: View, hidden: boolean, text = ''): void {
  const c = padColor(r.pad), to = r.at - v.beat;
  if (r.judged) {
    const age = clamp((v.beat - Math.max(r.when, r.at - 0.5)) / 0.9);
    if (r.judged === 'miss') { if (r.use === 'spell') { g.globalAlpha = 0.25; g.strokeStyle = c; } else { g.globalAlpha = 0.7; g.strokeStyle = '#8f86a8'; } g.lineWidth = 2; shape(g, x, y, size * 0.8, r.pad); g.stroke(); if (r.use !== 'spell') { g.beginPath(); g.moveTo(x - size * 0.5, y - size * 0.5); g.lineTo(x + size * 0.5, y + size * 0.5); g.stroke(); } g.globalAlpha = 1; return; }
    g.globalCompositeOperation = 'lighter'; glow(g, x, y, size * (2.2 + age * 1.6), c, (1 - age) * 0.9 + 0.18); g.globalCompositeOperation = 'source-over';
    g.fillStyle = r.judged === 'perfect' ? '#ffffff' : c; shape(g, x, y, size * (1 + ease.bump(age * 1.6) * 0.35), r.pad); g.fill(); g.strokeStyle = c; g.lineWidth = 3; g.stroke();
    if (r.judged === 'perfect' && age < 1) { g.globalAlpha = 1 - age; g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, size * (1.4 + age * 1.5), 0, 7); g.stroke(); g.globalAlpha = 1; }
    return;
  }
  if (hidden) { g.globalAlpha = 0.5; g.fillStyle = '#6d628f'; g.font = '800 ' + size * 1.3 + 'px ' + v.font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', x, y); g.globalAlpha = 1; return; }
  const near = clamp(1 - to / 1.1);
  if (near > 0 && to > -0.3) { g.globalCompositeOperation = 'lighter'; glow(g, x, y, size * 2.6, c, near * 0.6); g.globalCompositeOperation = 'source-over'; g.strokeStyle = c; g.globalAlpha = near; g.lineWidth = 2.6; shape(g, x, y, size * (1.12 + Math.max(0, to) * 1.7), r.pad); g.stroke(); g.globalAlpha = 1; }
  g.fillStyle = mixHex(mixHex(c, '#1a1530', 0.42), c, near); shape(g, x, y, size, r.pad); g.fill(); g.strokeStyle = 'rgb(255 255 255 / 0.55)'; g.lineWidth = 1.6; g.stroke();
  if (text && size > 8) { g.fillStyle = '#140d26'; g.font = '850 ' + size * 1.02 + 'px ' + v.font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y + 0.5); }
}
function grid(g: G, x0: number, w: number, y: number, h: number, beats: number): void { for (let i = 0; i <= beats * 2; i++) { g.fillStyle = 'rgb(255 255 255 / ' + (i % 2 ? 0.05 : i % 8 === 0 ? 0.2 : 0.12) + ')'; g.fillRect(x0 + (i / (beats * 2)) * w - 0.75, y, 1.5, h); } }
function playhead(g: G, x: number, y: number, h: number, c: string): void { g.globalCompositeOperation = 'lighter'; for (let k = 0; k < 4; k++) glow(g, x, y + (k + 0.5) * h / 4, h * 0.26, c, 0.3); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(x - 1.7, y, 3.4, h, 2); g.fill(); g.beginPath(); g.moveTo(x - 7, y - 4); g.lineTo(x + 7, y - 4); g.lineTo(x, y + 6); g.fill(); }

/** The contour of a tune, for demonstrations and lessons. */
function song(g: G, q: Rect, id: SpellId, v: View, done: number, at: number | null): void {
  const s = SPELLS[id], pad = v.narrow ? 16 : 34, x = (b: number) => q.x + pad + (b / 8) * (q.w - pad * 1.6) + 6, y = (d: number) => q.y + q.h - (v.narrow ? 16 : 24) - (d / 7) * (q.h - (v.narrow ? 34 : 50)), size = v.narrow ? 9.5 : 14.5;
  g.strokeStyle = 'rgb(255 255 255 / 0.13)'; g.lineWidth = 2; g.beginPath(); s.notes.forEach((n, i) => { if (i) g.lineTo(x(n.at), y(n.deg)); else g.moveTo(x(n.at), y(n.deg)); }); g.stroke();
  s.notes.forEach((n, i) => {
    const c = NOTE_COLORS[n.deg], lit = at === null ? i < done : at >= n.at, next = at === null && i === done, now = at !== null && at >= n.at && at < n.at + n.d, X = x(n.at), Y = y(n.deg);
    g.fillStyle = alpha(c, lit ? 0.55 : 0.2); g.beginPath(); g.roundRect(X, Y - 3, x(n.at + n.d * 0.86) - X, 6, 3); g.fill();
    if (next || now) { const k = next ? 0.5 + 0.5 * Math.cos(v.beat * Math.PI * 2) : 1; g.globalCompositeOperation = 'lighter'; glow(g, X, Y, size * 3.4, c, 0.55 + k * 0.45); g.globalCompositeOperation = 'source-over'; g.strokeStyle = '#ffffff'; g.lineWidth = 2.5; g.beginPath(); g.arc(X, Y, size * (1.35 + k * 0.3), 0, 7); g.stroke(); }
    g.fillStyle = lit || next || now ? c : mixHex(c, '#1a1530', 0.6); g.beginPath(); g.arc(X, Y, size * (next || now ? 1.12 : 1), 0, 7); g.fill();
    g.fillStyle = lit || next || now ? '#140d26' : 'rgb(255 255 255 / 0.65)'; g.font = '850 ' + size * 1.02 + 'px ' + v.font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(noteName(n.n + v.shift), X, Y + 0.5);
  });
}
function cards(g: G, q: Rect, list: { emoji: string; name: string; does: string; price?: number; off?: boolean; poor?: boolean }[], v: View): void {
  const gap = v.narrow ? 6 : 12, w = (q.w - gap * (list.length - 1)) / list.length;
  list.forEach((c, i) => {
    const x = q.x + i * (w + gap), col = NOTE_COLORS[i], bob = v.calm || c.off ? 0 : Math.sin(v.beat * Math.PI + i) * 2, y = q.y + bob;
    g.globalAlpha = c.off ? 0.32 : 1; g.fillStyle = '#1d1834'; g.beginPath(); g.roundRect(x, y, w, q.h, 14); g.fill(); g.strokeStyle = col; g.lineWidth = 2.5; g.stroke(); g.fillStyle = alpha(col, 0.16); g.fill();
    g.textAlign = 'center'; g.textBaseline = 'middle'; const big = v.narrow ? 25 : 42; g.font = big + 'px system-ui'; g.fillStyle = '#fff'; g.fillText(c.emoji, x + w / 2, y + q.h * 0.25);
    const n = v.narrow ? 11.5 : 17; g.font = '800 ' + n + 'px ' + v.font; g.fillText(c.name, x + w / 2, y + q.h * 0.5, w - 8);
    g.font = '600 ' + (v.narrow ? 10 : 13.5) + 'px ' + v.font; g.fillStyle = '#d3cbea'; const words = c.does.split(' '), lines = ['']; for (const word of words) { const k = lines.length - 1, next = (lines[k] + ' ' + word).trim(); if (g.measureText(next).width > w - 14 && lines[k]) lines.push(word); else lines[k] = next; } lines.slice(0, 3).forEach((l, k) => g.fillText(l, x + w / 2, y + q.h * 0.64 + k * (v.narrow ? 11 : 16)));
    if (c.price !== undefined) { const bw = v.narrow ? 38 : 56, bh = v.narrow ? 17 : 24; g.fillStyle = c.poor ? '#6a3346' : '#3ddc97'; g.beginPath(); g.roundRect(x + w / 2 - bw / 2, y + q.h - bh * 0.62, bw, bh, 9); g.fill(); g.fillStyle = c.poor ? '#ffd3dc' : '#0d2a1d'; g.font = '850 ' + (v.narrow ? 12 : 15) + 'px ' + v.font; g.fillText(c.off ? 'sold' : '◆ ' + c.price, x + w / 2, y + q.h - bh * 0.1); }
    g.globalAlpha = 1;
  });
}

export function drawTablet(g: G, q: Rect, run: Crypt, v: View): void {
  const { phase } = run, { beat } = v, room = run.here, x0 = q.x + (v.narrow ? 14 : 38), W = q.w - (v.narrow ? 24 : 58), size = v.narrow ? 9.5 : 15;
  if (phase === 'demo' && room.type === 'learn') { slab(g, q, SPELLS[room.spell].color, 0.7); song(g, q, room.spell, v, 0, beat - run.from); tag(g, q, 'LISTEN', '#cbb8ff', v.font, v.narrow, SPELLS[room.spell].tune); return; }
  if (phase === 'learn' && room.type === 'learn') { slab(g, q, SPELLS[room.spell].color, 1); song(g, q, room.spell, v, run.step, null); tag(g, q, 'YOUR HANDS', SPELLS[room.spell].color, v.font, v.narrow, run.step > 3 || room.demo ? SPELLS[room.spell].tune : ''); return; }
  if (phase === 'shop' && room.type === 'shop') { cards(g, q, room.offers.map((o) => (o.what === 'item' ? { ...ITEMS[o.id as ItemId], price: o.price, off: o.sold, poor: o.price > run.gems } : o.what === 'relic' ? { ...RELICS[o.id as RelicId], price: o.price, off: o.sold, poor: o.price > run.gems } : { emoji: '❤️', name: 'New Heart', does: 'One more heart', price: o.price, off: o.sold, poor: o.price > run.gems })), v); return; }
  if (phase === 'chest' && room.type === 'chest') { cards(g, q, room.relics.map((r) => ({ ...RELICS[r], off: run.relics.length > 0 && run.to < Infinity && !run.relics.includes(r) })), v); return; }
  if (phase === 'attack' && run.attack) {
    const { segs } = run.attack; let i = 0; while (i < segs.length - 1 && beat >= segs[i + 1].call - 0.02) i++;
    const s = segs[i], listen = beat < s.echo - 0.12, base = listen ? s.call : s.echo, x = (b: number) => x0 + ((b - base) / s.len) * W, mine = run.runes.filter((r) => r.seg === i && r.use === 'echo'), drums = mine.some((r) => r.pad < 4), notes = mine.some((r) => r.pad > 3), split = drums && notes;
    slab(g, q, listen ? '#ff7a9c' : v.accent, 1); grid(g, x0, W, q.y + 14, q.h - 26, s.len);
    const low = q.y + q.h - (v.narrow ? 22 : 32), top = q.y + (v.narrow ? 26 : 36), y = (pad: number) => (pad < 4 ? low - (pad / 3) * (split ? (low - top) * 0.3 : low - top) : (split ? low - (low - top) * 0.48 : low) - ((pad - 4) / 7) * (split ? (low - top) * 0.52 : low - top)), sz = split && v.narrow ? 7.5 : size;
    if (drums && !v.narrow) for (let p = 0; p < 4; p++) { g.globalAlpha = 0.35; g.fillStyle = DRUM_COLORS[p]; shape(g, q.x + 18, y(p), 6, p); g.fill(); g.globalAlpha = 1; }
    for (const r of mine) {
      const sound = r.at - s.len;
      if (listen) { if (beat < sound - 0.02) continue; const age = clamp((beat - sound) / 0.6), c = padColor(r.pad), X = x(sound), Y = y(r.pad); if (run.dark && age >= 1) continue; g.globalAlpha = run.dark ? 1 - age : 1; g.globalCompositeOperation = 'lighter'; glow(g, X, Y, sz * 3.6, c, (1 - age) * 0.95 + 0.1); g.globalCompositeOperation = 'source-over'; g.fillStyle = mixHex('#ffffff', c, clamp(age * 1.4)); shape(g, X, Y, sz * (1.45 - age * 0.45), r.pad); g.fill(); if (r.pad > 3) { g.fillStyle = '#140d26'; g.font = '850 ' + sz + 'px ' + v.font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(noteName(SING(r.pad - 4) + v.shift), X, Y); } g.globalAlpha = 1; }
      else rune(g, r, x(r.at), y(r.pad), sz, v, run.dark, r.pad > 3 ? noteName(SING(r.pad - 4) + v.shift) : '');
    }
    playhead(g, clamp(x(beat), x0 - 8, x0 + W), q.y + 10, q.h - 18, listen ? '#ff7a9c' : v.accent);
    tag(g, q, listen ? 'LISTEN' : 'ECHO IT', listen ? '#ff9db5' : v.accent, v.font, v.narrow, run.dark && !listen ? 'Too dark to read: play from memory' : '');
    return;
  }
  if (phase === 'turn') {
    const len = v.narrow ? 4 : 8, page = Math.floor(clamp((beat - run.from + 0.12) / len, 0, 8 / len - 0.01)), base = run.from + page * len, x = (b: number) => x0 + ((b - base) / len) * W, spell = run.spells.length ? SPELLS[run.spell] : null, split = q.y + q.h * (spell ? 0.66 : 0.1);
    slab(g, q, spell?.color ?? v.accent, 1); grid(g, x0, W, q.y + 14, q.h - 26, len);
    if (spell) { g.fillStyle = 'rgb(255 255 255 / 0.13)'; g.fillRect(q.x + 12, split, q.w - 24, 1.5); }
    const low = split - (v.narrow ? 13 : 20), top = q.y + (v.narrow ? 24 : 34), sy = spell ? (split + q.y + q.h) / 2 : q.y + q.h / 2; let last: [number, number] | null = null;
    for (const r of run.runes) if (r.use === 'spell' && r.at >= base - 0.01 && r.at < base + len) { const X = x(r.at), Y = low - ((r.pad - 4) / 7) * (low - top); if (last) { g.strokeStyle = alpha(spell!.color, 0.3); g.lineWidth = 2; g.beginPath(); g.moveTo(...last); g.lineTo(X, Y); g.stroke(); } last = [X, Y]; }
    for (const r of run.runes) if (r.at >= base - 0.01 && r.at < base + len - 0.01) { if (r.use === 'strike') rune(g, r, x(r.at), sy, size * (spell ? 0.92 : 1.3), v, false); else if (r.use === 'spell') rune(g, r, x(r.at), low - ((r.pad - 4) / 7) * (low - top), size * 0.95, v, false, noteName(spell!.scale[r.pad - 4] + v.shift)); }
    playhead(g, clamp(x(beat), x0 - 8, x0 + W), q.y + 10, q.h - 18, spell?.color ?? v.accent);
    tag(g, q, 'YOUR TURN', v.accent, v.font, v.narrow, spell ? (v.narrow ? spell.emoji + ' ' + spell.name : 'Strike the beat, or play ' + spell.tune + ' ' + spell.emoji + ' ' + spell.name) : 'Strike the beat');
  }
}
const SING = (deg: number): number => SING_SCALE[deg];
export const spoken = (pads: number[], shift: number): string => pads.map((p) => (p < 4 ? DRUMS[p] : noteName(SING(p - 4) + shift))).join(' ');
