/** Room four. A lock strung like a harp. Put the strings in order, low on the left. */
import { alpha, clamp, damp, ease, glow, label } from '../../kit/draw';
import type { PadLook } from '../../types';
import { NOIR, POSES, thief } from './figures';
import { byLevel, fewestSwaps, helpfulSwap, isSorted, makeHarps, swap } from './logic';
import { sneak } from './music';
import { key, moon, night, Patrol, rivet, shaft, skyline, UI, type Area, type Ctx, type Room } from './scene';

type G = CanvasRenderingContext2D;
export const HUES = ['#ff7a59', '#ffd23f', '#3ddc97', '#48c9e0', '#7f9cff', '#c084fc', '#ff8fc7', '#c8e06b'];
export interface Str { note: number; hue: string; /** Drawn place, glides after a swap. */ x: number; ring: number; phase: number }

/** Strings that answer to pads, with a memory of the last two you touched. Used here and on the big door. */
export class Strings {
  list: Str[]; picked: number[] = []; swaps = 0; gold = 0;
  constructor(private c: Ctx, notes: number[], hues: string[]) { this.list = notes.map((note, i) => ({ note, hue: hues[i % hues.length], x: i, ring: 0, phase: 0 })); }
  get notes(): number[] { return this.list.map((s) => s.note); }
  get sorted(): boolean { return isSorted(this.notes); }
  /** Rings a string. The pad has already made the sound when by hand. */
  touch(i: number, sound: boolean): void { const s = this.list[i]; if (!s) return; s.ring = 1; if (sound) this.c.host.audio.play('synth:koto', { note: s.note, gain: 0.7, duration: 0.8, reverb: 0.2 }); }
  pick(i: number): void { this.touch(i, false); this.picked = [...this.picked.filter((p) => p !== i), i].slice(-2); }
  swap(): boolean {
    if (this.picked.length < 2) return false;
    const [a, b] = this.picked, l = [...this.list]; [l[a], l[b]] = [l[b], l[a]]; this.list = l; this.swaps++; this.picked = [];
    l[a].ring = l[b].ring = 0.6; return true;
  }
  strum(gap = 0.13): number { this.list.forEach((_, i) => { this.c.host.after(i * gap, () => this.touch(i, true)); }); return this.list.length * gap; }
  update(dt: number): void { this.list.forEach((s, i) => { s.x = damp(s.x, i, 9, dt); s.ring = Math.max(0, s.ring - dt * 0.75); s.phase += dt; }); }
  /** Waves show the pitch: the higher the note, the more waves on the string. */
  draw(g: G, x: number, y: number, w: number, h: number, small: boolean, first: number): void {
    const n = this.list.length, cell = w / n, low = 48;
    this.list.forEach((s, i) => {
      const at = x + cell * (s.x + 0.5), waves = 1 + (s.note - low) * 0.3, moving = Math.abs(s.x - i), top = y + Math.sin(moving * 3) * -6, picked = this.picked.includes(i), amp = s.ring * cell * 0.2, col = this.gold > 0 ? NOIR.gold : s.hue;
      if (picked) { g.fillStyle = alpha(s.hue, 0.16); g.beginPath(); g.roundRect(at - cell * 0.42, top - 6, cell * 0.84, h + 12, cell * 0.2); g.fill(); g.strokeStyle = alpha(s.hue, 0.9); g.lineWidth = 2; g.stroke(); }
      g.save(); g.lineCap = 'round';
      const path = (sign: number) => { g.beginPath(); for (let k = 0; k <= 48; k++) { const q = k / 48, dx = Math.sin(q * Math.PI * waves) * Math.sin(Math.PI * clamp(q * 8, 0, 0.5)) * Math.sin(Math.PI * clamp((1 - q) * 8, 0, 0.5)) * amp * sign; g.lineTo(at + dx, top + h * q); } g.stroke(); };
      g.globalCompositeOperation = 'lighter';
      if (s.ring > 0.02 || this.gold > 0) { g.strokeStyle = alpha(col, 0.2 * Math.max(s.ring, this.gold)); g.lineWidth = small ? 7 : 12; path(1); path(-1); g.strokeStyle = alpha(col, 0.55 * s.ring); g.lineWidth = 1.6; path(-1); }
      g.globalCompositeOperation = 'source-over';
      g.strokeStyle = col; g.lineWidth = small ? 2.4 : 3.6; path(Math.cos(s.phase * 34)); g.strokeStyle = 'rgb(255 255 255 / 0.65)'; g.lineWidth = small ? 0.8 : 1.2; path(Math.cos(s.phase * 34));
      g.restore();
      const r = Math.min(cell * 0.26, small ? 9 : 17);
      for (const py of [top, top + h]) { g.fillStyle = '#2b1a0c'; g.beginPath(); g.arc(at + 1.5, py + 2.5, r, 0, 7); g.fill(); const f = g.createRadialGradient(at - r * 0.4, py - r * 0.5, 0, at, py, r); f.addColorStop(0, '#fff0c4'); f.addColorStop(0.5, '#c08a3a'); f.addColorStop(1, '#5a3a18'); g.fillStyle = f; g.beginPath(); g.arc(at, py, r, 0, 7); g.fill(); }
      g.fillStyle = s.hue; g.beginPath(); g.arc(at, top, r * 0.5, 0, 7); g.fill();
      g.fillStyle = NOIR.pale; g.font = '800 ' + (small ? 12 : 18) + 'px ' + UI; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(first + i), x + cell * (i + 0.5), y + h + r + (small ? 9 : 17));
    });
  }
}

export function harpLock(c: Ctx): Room {
  const { host, bits } = c, d = host.difficulty, harps = makeHarps(host.rng, d), hues = [...HUES].sort(() => host.rng() - 0.5), patrol = new Patrol(c, 14, byLevel<[number, number]>(d, [22, 30], [16, 22], [11, 16]));
  let at = 0, strings = new Strings(c, harps[0].strings, hues), since = 0, hint: [number, number] | null = null, turn = 0, open = 0, busy = false, extra = 0, plucks = 0, sweep = -1;
  void host.audio.preload(['kit:acoustic', 'kit:industrial', 'kit:lofi', 'fx:suspense', 'fx:door-creak']);
  host.setAxes([]); host.setButtons({ A: 'Swap', B: 'Strum all' });
  host.music.play(sneak(76)); for (const id of ['vibes', 'pad']) host.music.level(id, 0); host.music.level('bass', 0.6);
  const pads = () => {
    const out: Record<number, PadLook> = {}; strings.list.forEach((s, i) => { out[i] = { label: 'String ' + (i + 1), emoji: strings.picked.includes(i) ? '◆' : '〰️', color: s.hue, glow: strings.picked.includes(i) || !!hint?.includes(i), sound: { type: 'note', instrumentId: 'synth:koto', note: s.note }, volume: 0.9 }; });
    const two = strings.picked.length === 2; for (const n of [12, 13]) out[n] = { label: 'Swap', emoji: '🔁', color: NOIR.gold, off: !two, glow: two }; for (const n of [14, 15]) out[n] = { label: 'Strum all', emoji: '🎶', color: '#6f8fd8' };
    host.setPads(out);
  };
  const begin = () => {
    since = 0; hint = null; busy = false; pads(); host.hud({ goal: 'Lock ' + (at + 1) + ' of ' + harps.length + ': low to high', progress: at / harps.length });
    host.prompt(at === 0 ? 'Hit two strings and compare. Low belongs on the left.' : 'More strings, closer together. Low on the left.', { pads: strings.list.map((_, i) => i) });
  };
  begin();
  const doSwap = () => {
    if (busy) return;
    if (strings.picked.length < 2) { host.prompt('Hit two strings first. Then Swap.'); return; }
    if (patrol.disturb(0.16)) return;
    const before = fewestSwaps(strings.notes), a = c.area(); strings.swap(); const after = fewestSwaps(strings.notes);
    host.audio.play('fx:zip', { gain: 0.18, pitch: -5 }); host.audio.play('kit:acoustic', { note: 37, gain: 0.35 });
    hint = null; since = 0;
    if (after >= before) { extra++; const over = strings.swaps - harps[at].par, free = byLevel(d, 5, 2, 1); if (over > free) { host.caption('A peg creaks'); c.slip(0.1, 'It creaks'); } } else c.good(60, a.cx, a.y + a.h * 0.3);
    pads(); if (at === 0 && strings.swaps === 1) host.prompt('Strum all plays them left to right. Listen for a dip.', { pads: [14, 15], button: 'B' }); else host.prompt(null);
    if (strings.sorted) solved();
  };
  const solved = () => {
    busy = true; host.prompt(null); host.caption('A rising run. Every string in place'); const time = strings.strum(0.1);
    host.after(time + 0.15, () => {
      strings.gold = 1; const a = c.area(); host.audio.chord('synth:vibraphone', [50, 57, 62, 65, 69], { gain: 0.9, strum: 0.05, duration: 1.4 }); host.audio.play('kit:industrial', { note: 36, gain: 0.5 }); c.shake.add(0.3);
      const best = strings.swaps <= harps[at].par; c.good(200 + (best ? 150 : 0), a.cx, a.cy, best ? 'Not one swap wasted.' : 'In tune.'); if (best && strings.list.length === 8) host.achieve('tuner');
      for (let i = 0; i < 40; i++) bits.add({ x: a.cx + (i / 40 - 0.5) * a.w * 0.5, y: a.cy, vx: (i / 40 - 0.5) * 220, vy: -90 - (i % 7) * 26, gravity: 240, life: 1.2, size: 4, color: i % 3 ? NOIR.pale : NOIR.gold, shape: 'spark' });
      at++; open = at / harps.length; host.music.level('vibes', at > 0 ? 1 : 0); host.music.level('pad', at * 0.7); host.hud({ progress: at / harps.length });
      host.after(1.3, () => { if (at >= harps.length) { c.open([{ label: 'Spare swaps', value: String(extra) }, { label: 'Plucks', value: String(plucks) }], 'Find the lowest string first, then the next lowest.'); return; } strings = new Strings(c, harps[at].strings, hues); begin(); });
    });
  };
  const strum = () => { if (busy || sweep >= 0) return; if (patrol.disturb(0.16)) return; sweep = 0; host.caption('Left to right, all strings'); const time = strings.strum(0.2); host.after(time, () => { sweep = -1; }); };

  const back = (g: G, w: number, h: number, a: Area, r: number) => {
    const wall = g.createLinearGradient(0, 0, w, h); wall.addColorStop(0, '#1d2747'); wall.addColorStop(1, '#0d1226'); g.fillStyle = wall; g.fillRect(0, 0, w, h);
    // striped silk wallpaper above dark panelling
    for (let x = -20; x < w; x += 46) { g.fillStyle = 'rgb(130 155 220 / 0.05)'; g.fillRect(x, 0, 23, h); g.fillStyle = 'rgb(232 176 74 / 0.09)'; for (let y = 30; y < h; y += 92) { g.beginPath(); g.moveTo(x + 11, y - 9); g.quadraticCurveTo(x + 20, y, x + 11, y + 9); g.quadraticCurveTo(x + 2, y, x + 11, y - 9); g.fill(); } }
    { const y = a.y + a.h * 0.86; g.fillStyle = '#0a0e1d'; g.fillRect(0, y, w, h - y); g.fillStyle = 'rgb(200 215 255 / 0.16)'; g.fillRect(0, y, w, 3); for (let x = 20; x < w; x += 190) { g.strokeStyle = 'rgb(150 175 235 / 0.1)'; g.lineWidth = 2; g.strokeRect(x, y + 22, 160, h - y - 44); } }
    // tall windows left and right with the city in them
    for (const s of [-1, 1]) { const ww = a.w * 0.15, x = a.cx + s * a.w * 0.4 - ww / 2, y = a.y - 30, hh = a.h * 0.74; if (a.phone || (s > 0)) continue; g.save(); g.beginPath(); g.roundRect(x, y, ww, hh, [ww / 2, ww / 2, 0, 0]); g.clip(); g.translate(x, y); night(g, ww, hh, '#101a40', '#4b66ab'); moon(g, ww * 0.55, hh * 0.24, ww * 0.16); skyline(g, 0, hh, ww, hh * 0.45, 51, '#0d1430', 0.3); g.restore(); g.strokeStyle = '#070a14'; g.lineWidth = 9; g.beginPath(); g.roundRect(x, y, ww, hh, [ww / 2, ww / 2, 0, 0]); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(x + ww / 2, y); g.lineTo(x + ww / 2, y + hh); g.moveTo(x, y + hh * 0.45); g.lineTo(x + ww, y + hh * 0.45); g.stroke(); }
    g.globalCompositeOperation = 'lighter'; shaft(g, a.x + a.w * 0.03, a.x + a.w * 0.17, a.y + 20, a.x + a.w * 0.5, a.x + a.w * 0.86, h, NOIR.moon, 0.22); g.globalCompositeOperation = 'source-over';
    // the frame: gilded oval with scrolls
    g.fillStyle = 'rgb(0 0 0 / 0.5)'; g.beginPath(); g.ellipse(a.cx + 8, a.cy + 14, r * 1.52, r * 1.2, 0, 0, 7); g.fill();
    const f = g.createLinearGradient(a.cx - r * 1.4, a.cy - r, a.cx + r * 1.4, a.cy + r); f.addColorStop(0, '#ffe2a3'); f.addColorStop(0.25, '#a9752c'); f.addColorStop(0.5, '#4d3114'); f.addColorStop(0.75, '#c08a3a'); f.addColorStop(1, '#6a4519');
    g.fillStyle = f; g.beginPath(); g.ellipse(a.cx, a.cy, r * 1.5, r * 1.18, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgb(40 22 8 / 0.7)'; g.lineWidth = r * 0.012; g.beginPath(); g.ellipse(a.cx, a.cy, r * 1.44, r * 1.12, 0, 0, 7); g.stroke();
    for (let i = 0; i < 28; i++) { const q = (i / 28) * Math.PI * 2, x = a.cx + Math.cos(q) * r * 1.435, y = a.cy + Math.sin(q) * r * 1.115; g.save(); g.translate(x, y); g.rotate(q); g.strokeStyle = 'rgb(60 34 10 / 0.8)'; g.lineWidth = r * 0.014; g.beginPath(); g.arc(0, 0, r * 0.034, 0, 5); g.stroke(); g.restore(); }
    for (let i = 0; i < 4; i++) { const q = Math.PI / 4 + (i * Math.PI) / 2; rivet(g, a.cx + Math.cos(q) * r * 1.43, a.cy + Math.sin(q) * r * 1.12, r * 0.045); }
    const m = g.createRadialGradient(a.cx, a.cy - r * 0.2, 0, a.cx, a.cy, r * 1.4); m.addColorStop(0, '#23305c'); m.addColorStop(1, '#080b18'); g.fillStyle = m; g.beginPath(); g.ellipse(a.cx, a.cy, r * 1.36, r * 1.04, 0, 0, 7); g.fill();
    // sound board inlay
    g.strokeStyle = 'rgb(232 176 74 / 0.14)'; g.lineWidth = 1.5; for (let i = 1; i < 7; i++) { g.beginPath(); g.ellipse(a.cx, a.cy, r * 1.3 * (i / 7), r * 0.98 * (i / 7), 0, 0, 7); g.stroke(); }
  };
  return {
    par: byLevel(d, 130, 130, 140),
    pad(hit) {
      if (hit.pad < strings.list.length) { if (busy) return; plucks++; patrol.disturb(0.12); strings.pick(hit.pad); pads(); if (strings.picked.length === 2 && at === 0 && strings.swaps === 0) host.prompt('Is the left one higher? Then Swap.', { pads: [12, 13], button: 'A' }); }
      else if (hit.pad === 12 || hit.pad === 13) doSwap(); else if (hit.pad > 13) strum();
    },
    button(id, down) { if (down) { if (id === 'A') doSwap(); else strum(); } },
    frame(g, dt) {
      const a = c.area(), { w, h } = host.size, r = Math.min(a.h * 0.44, a.w * 0.31), t = host.time;
      if (dt) { since += dt; if (!busy) patrol.update(dt); if (!hint && !busy && since > byLevel(d, 12, 32, 999)) { hint = helpfulSwap(strings.notes); if (hint) { host.prompt('Those two look homesick for each other.', { pads: hint }); pads(); } } }
      strings.update(dt); turn = damp(turn, open, 3, dt); strings.gold = Math.max(0, strings.gold - dt * 0.35);
      g.drawImage(c.layer('harp' + [a.x, a.y, a.w, a.h].map(Math.round).join(), w, h, (k) => back(k, w, h, a, r)), 0, 0, w, h);
      const ww = a.phone ? a.w * 0.12 : a.w * 0.12, wh = ww * 1.8, wx = a.x + a.w - ww - (a.phone ? 6 : a.w * 0.015), wy = a.y + (a.phone ? 0 : a.h * 0.03); patrol.window(g, wx, wy, ww, wh, t);
      // three seals that light one by one
      for (let i = 0; i < harps.length; i++) { const x = a.cx + (i - (harps.length - 1) / 2) * r * 0.24, y = a.cy - r * 1.11, on = i < at; g.fillStyle = on ? NOIR.pale : '#1a1020'; g.beginPath(); g.arc(x, y, r * 0.05, 0, 7); g.fill(); g.strokeStyle = '#5a3a18'; g.lineWidth = 2; g.stroke(); if (on) { g.globalCompositeOperation = 'lighter'; glow(g, x, y, r * 0.24, NOIR.gold, 0.9); g.globalCompositeOperation = 'source-over'; } }
      if (strings.gold > 0) { g.globalCompositeOperation = 'lighter'; glow(g, a.cx, a.cy, r * 1.7, NOIR.gold, ease.out(strings.gold) * 0.6); g.globalCompositeOperation = 'source-over'; }
      const n = strings.list.length, sw = r * Math.min(2.1, 0.3 * n), sh = r * 1.22; strings.draw(g, a.cx - sw / 2, a.cy - sh / 2, sw, sh, a.phone, 1);
      if (!a.phone) { const ly = a.cy - sh / 2 - r * 0.15, lw = r * 0.62; g.fillStyle = g.strokeStyle = alpha(NOIR.pale, 0.8); g.lineWidth = 2; g.font = '700 17px ' + UI; g.textBaseline = 'middle'; g.textAlign = 'right'; g.fillText('low', a.cx - lw - 10, ly); g.textAlign = 'left'; g.fillText('high', a.cx + lw + 14, ly); g.beginPath(); g.moveTo(a.cx - lw, ly); g.lineTo(a.cx + lw, ly); g.moveTo(a.cx + lw - 9, ly - 6); g.lineTo(a.cx + lw, ly); g.lineTo(a.cx + lw - 9, ly + 6); g.stroke(); }
      if (!a.phone) thief(g, a.x + a.w * 0.075, a.y + a.h + 90, a.h * 0.52, { pose: strings.list.some((s) => s.ring > 0.7) ? POSES.hold : POSES.listen, t, wind: 0.14 });
      patrol.light(g, wx + ww / 2, wy + wh * 0.4, a);
      if (patrol.state === 'coming') { g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 8); label(g, '!', wx - 14, wy + wh * 0.3, a.phone ? 22 : 40, { color: NOIR.hot }); g.globalAlpha = 1; }
    },
    peek: () => ({ lock: at, of: harps.length, strings: strings.notes, picked: strings.picked, busy, danger: patrol.danger, coming: patrol.state === 'coming', swaps: strings.swaps, best: harps[at]?.par ?? 0 }),
  };
}
