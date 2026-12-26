/** The puzzles. A chapter is a row of these; each one plays its sound, prints it on the tape, and draws its sheet in the notebook. */
import type { AxisSpec, GameHost, PadHit, PadLook, Tone } from '../../types';
import { alpha, clamp } from '../../kit/draw';
import { INTERVALS, LOCK, MORSE, NAMES, PARTIES, SCALE, SHAPES, TUNE, beamSide, beamWidth, cents, codeLength, fits, freqOf, gust, hard, holdCents, keyed, letterA, oscillator, read, toFreq, type Night, type Station } from './logic';
import { INK, MONO, PENCIL, RED, text, wrapText, type Box, type Scene } from './scene';

type G = CanvasRenderingContext2D;
export interface Phase {
  goal: string;
  start(): void; frame?(dt: number): void; pad?(hit: PadHit): void; end?(): void;
  again?(): void; hint(): void;
  peek(): Record<string, unknown>;
}
export interface Desk {
  host: GameHost; night: Night; scene: Scene;
  slips: number; hints: number;
  slip(words: string): void; good(points?: number): void;
  say(words: string): void;
  /** Starts a page of the notebook. */
  write(...lines: string[]): void;
  /** Wait, then go on to the next puzzle. */
  next(wait?: number): void;
  tone(f: number, seconds: number, gain?: number, pan?: number): void;
  note(id: string, step: number, o?: { gain?: number; pan?: number; duration?: number; up?: number }): void;
  hush(level: number): void;
  /** Runs steps one after another; a new sequence replaces the old one. */
  play(steps: { at: number; go: () => void }[], done?: () => void): void;
  readonly playing: boolean;
  pads(looks: Record<number, PadLook>): void;
}
const ROW = '#7bd88f', WARM = '#f2a65a', COOL = '#6fb7ff', ROSE = '#ff7a6b';
const TUNERS: AxisSpec[] = [{ id: 'K1', label: 'Tune', initial: 0.02 }, { id: 'K2', label: 'Fine', initial: 0.5 }, { id: 'F1', label: 'Filter', initial: 0.8 }, { id: 'F2', label: 'Gain', initial: 0.5 }];
const click = { type: 'sound' as const, instrumentId: 'kit:acoustic', note: 37 };

/* ---------- tuning ---------- */
export interface Programme { id: string; notes: (number | null)[]; step: number; up?: number; name: string; caption: string; color?: string }
export interface Catch { station: Station; programme: Programme; found: () => void }
export const PROGRAMMES: Record<string, Programme> = {
  weather: { id: 'synth:talkbox', notes: [2, 3, 2, 1, null, 2, 4, 3, null, 1, 0, null, null], step: 0.19, up: -24, name: 'Weather service', caption: 'A calm voice reads the weather' },
  whistle: { id: 'synth:whistle', notes: [4, 5, 7, null, 5, 4, null, 2, null, null], step: 0.42, up: 0, name: 'Somebody whistling', caption: 'Somebody whistles, all alone' },
  numbers: { id: 'synth:glockenspiel', notes: [0, null, 0, null, 0, null, null, 4, null, null], step: 0.3, up: 12, name: 'The counting voice', caption: 'A chime, and a voice that counts' },
  call: { id: 'synth:choir', notes: [0, 2, 4, 7, null, 4, null, null], step: 0.5, up: 0, name: 'Good evening', caption: 'Somebody breathes in, close to the microphone' },
  box: { id: 'synth:music-box', notes: [0, 2, 4, 5, 4, 2, 3, 1, 0, null, null], step: 0.4, up: 12, name: 'A music box', caption: 'A music box turns, far out at sea' },
  key: { id: 'tone', notes: [5, null, 5, 5, null, 5, null, null, 5, 5, 5, null, null], step: 0.16, up: 0, name: 'A morse key', caption: 'Slow beeps, sent by hand' },
  pilot: { id: 'synth:talkbox', notes: [4, 4, 3, null, 4, 2, null, null, 3, 3, 1, null, null], step: 0.22, up: -12, name: 'Lark Two', caption: 'A voice under an engine, breaking up' },
  far: { id: 'synth:theremin', notes: [...TUNE, null, null], step: 0.5, up: 0, name: 'Something else', caption: 'Her tune, sung by no kind of voice you know' },
};
/** Find every station of a list, in any order. */
export function tuning(d: Desk, list: Catch[], o: { goal: string; first?: string }): Phase {
  const { host, scene: { view } } = d, open = new Set(list.map((_, i) => i));
  let hiss: Tone | null = null, whistle: Tone | null = null, held = 0, still = true, at = 0, stepAt = 0, near = -1, stuck = 0, told = '', done = false, moved = false;
  const best = (freq: number) => [...open].map((i) => ({ i, r: read(list[i].station, freq, host.axis('F1'), host.axis('F2')) })).sort((a, b) => Math.abs(a.r.off) - Math.abs(b.r.off))[0];
  const tell = (words: string, axes: ('K1' | 'K2' | 'F1' | 'F2')[]) => { if (told !== words) { told = words; host.prompt(words, { axes }); } };
  const now = () => freqOf(host.axis('K1'), host.axis('K2'));
  return {
    goal: o.goal,
    start() {
      const extra = list.some((c) => c.station.cut !== undefined || c.station.weak) || hard(host.difficulty) > 1; if (extra && host.size.w < 480) host.setButtons({ A: '?', B: null }); view.scope.mode = 'wave'; view.scope.title = ''; view.dialLit = true;
      host.setAxes(extra ? TUNERS : TUNERS.slice(0, 2)); d.pads({}); d.hush(0.35);
      hiss = host.audio.tone({ wave: 'noise', gain: 0.03, cutoff: 5000 }); whistle = host.audio.tone({ wave: 'sine', freq: 900, gain: 0 }); tell(o.first ?? 'Turn K1 slowly. Listen for a voice in the hiss.', ['K1']);
      if (hard(host.difficulty) === 0) view.marks = list.map((c) => ({ f: c.station.f, text: '' }));
    },
    frame(dt) {
      const freq = now(), b = best(freq); view.freq = freq; view.k1 = host.axis('K1'); view.k2 = host.axis('K2'); view.filter = host.axis('F1'); view.gain = host.axis('F2');
      if (!b || done) { hiss?.set({ gain: 0.004 }, 0.4); whistle?.set({ gain: 0 }, 0.2); view.clear = Math.min(1, view.clear + dt * 2); return; }
      const { r } = b, c = list[b.i], volume = 0.4 + view.gain * 0.8; view.clear = r.clear; near = b.i;
      if (view.k1 > 0.06) moved = true;
      hiss?.set({ gain: (0.008 + 0.035 * (1 - r.clear)) * volume * (0.45 + view.filter * 0.55), cutoff: 500 + view.filter ** 2 * 8000 }, 0.08);
      // Two waves beating: the whistle sinks to nothing exactly on the station.
      const beat = Math.abs(r.off) / c.station.width; whistle?.set({ freq: 60 + Math.min(2600, beat * 330), gain: r.near * clamp(beat * 1.2) * 0.045 * volume, pan: clamp(r.off * 6, -0.8, 0.8) }, 0.06);
      stepAt -= dt;
      if (stepAt <= 0) {
        const p = c.programme, n = p.notes[at++ % p.notes.length]; stepAt = p.step; view.scope.hum = n === null ? 0 : 1; if (n !== null) view.scope.pitch = 0.7 + n * 0.12;
        if (n !== null && r.near > 0.25) { const g = (0.08 + 0.55 * r.clear) * r.near; if (p.id === 'tone') d.tone(660, p.step * 0.8, g * 0.3); else d.note(p.id, n, { gain: g, up: p.up, duration: p.step * 0.95 }); if (r.clear > 0.3) d.scene.print('note', p.step * 0.7, n / 7, alpha(INK, 0.35 + r.clear * 0.65)); }
        if (at % 14 === 5 && r.near > 0.3) d.say(r.clear > 0.45 ? p.caption : r.off === 0 ? '' : 'A whistle, ' + (beat < 2 ? 'very low: almost there' : beat < 6 ? 'sinking' : 'high'));
      }
      stuck = r.near > 0.35 ? stuck + dt : 0;
      if (r.need === null) { held += dt; if (r.clear < 0.965) still = false; } else { held = Math.max(0, held - dt * 2); still = true; }
      if (r.need && moved && stuck > 1.3) { if (r.need === 'tune') tell('Something is here. Go slowly.', ['K1']); if (r.need === 'fine') tell('Close. K2 for the last bit.', ['K2']); if (r.need === 'filter') tell('Too much hiss. Move F1.', ['F1']); if (r.need === 'gain') tell(view.gain > 0.8 ? 'Too loud, it breaks up. Lower F2.' : 'Faint. Raise F2.', ['F2']); }
      else if (moved && r.near < 0.1 && told !== '') tell('Turn K1. Somebody is out here.', ['K1']);
      if (r.need === null) tell('Hold it there', []);
      if (held > 1.15) {
        held = 0; open.delete(b.i); if (still) host.achieve('zero-beat'); d.good(400); view.marks = [...view.marks.filter((m) => m.f !== c.station.f), { f: c.station.f, text: '' }]; [0, 4, 7].forEach((n, i) => host.after(i * 0.09, () => d.note('synth:glockenspiel', n, { gain: 0.4, up: 12 }))); host.banner(c.programme.name, c.station.f.toFixed(2) + ' MHz', 1.7); c.found(); told = 'x'; stuck = 0;
        if (!open.size) { done = true; host.prompt(null); d.next(2.6); }
      }
    },
    again() { at = 0; },
    hint() { const b = best(now()); if (!b) return; const c = list[b.i]; view.marks = [...view.marks.filter((m) => m.f !== c.station.f), { f: c.station.f, text: '' }]; host.prompt('Blue pencil on the dial: ' + c.station.f.toFixed(1), { axes: ['K1'] }); told = 'x'; },
    end() { host.setButtons({ A: 'Hint', B: 'Again' }); hiss?.stop(0.4); whistle?.stop(0.1); },
    peek() { const b = best(now()), s = b && list[b.i].station; return { kind: 'tune', target: s ? { f: s.f, cut: s.cut ?? 0.8, gain: 0.65 } : null, clear: Math.round(view.clear * 100) / 100, near, left: open.size }; },
  };
}

/* ---------- digits ---------- */
/** Phone order, read from the top: 1 2 3 on the top row. */
export const KEYPAD = [12, 13, 14, 8, 9, 10, 4, 5, 6];
const keypad = (d: Desk, hot = -1) => d.pads(Object.fromEntries(KEYPAD.map((p, i) => [p, { label: String(i + 1), color: [ROW, WARM, COOL][Math.floor(i / 3)], sound: click, glow: hot === i }])));
/** Three numbers: counted in pips, or hidden as the place of a wrong note. */
export function digits(d: Desk, how: 'pips' | 'wrong note'): Phase {
  const { host, night, scene } = d, got: number[] = [], misses = [0, 0, 0], pips = how === 'pips'; let cursor = -1, idle = 0;
  const play = () => {
    const k = got.length; if (k > 2) return; idle = 0; cursor = -1; scene.print('gap'); keypad(d);
    if (pips) { const n = night.code[k], step = [0.36, 0.3, 0.24][hard(host.difficulty)]; d.play(Array.from({ length: n }, (_, i) => ({ at: 0.35 + i * step + (Math.floor(i / 3) * step) / 2, go: () => { d.tone(880, 0.11, 0.22); scene.print('tone', 0.1); scene.view.scope.hum = 1; host.after(0.1, () => { scene.view.scope.hum = 0; }); } })), () => { d.say('Number ' + (k + 1) + ': that was all of it'); host.prompt('How many pips? Hit the number.', { pads: KEYPAD }); }); }
    else { const s = night.spoiled[k], step = [0.5, 0.42, 0.34][hard(host.difficulty)]; d.play(s.map((n, i) => ({ at: 0.35 + i * step, go: () => { cursor = i; d.note('synth:music-box', n, { gain: 0.6, up: 12 }); scene.print('note', step * 0.6, n / 7, INK); scene.view.scope.hum = 1; } })), () => { cursor = -1; scene.view.scope.hum = 0; host.prompt('Which note was wrong? Hit its number.', { pads: KEYPAD }); }); }
    host.prompt(pips ? 'Count the pips' : 'Compare it with the tune in the book');
  };
  const sheet = (g: G, b: Box) => {
    const w = b.w / 3; for (let i = 0; i < 3; i++) { const x = b.x + w * (i + 0.5), y = b.y + Math.min(34, b.h * 0.2), r = Math.min(w * 0.36, b.h * 0.16, 30); g.strokeStyle = i === got.length ? RED : PENCIL; g.lineWidth = i === got.length ? 2.5 : 1.4; g.strokeRect(x - r, y - r, r * 2, r * 2); text(g, got[i] ? String(got[i]) : '?', x, y + 1, r * 1.35, { align: 'center', color: got[i] ? INK : alpha(PENCIL, 0.4) }); }
    if (pips) { wrapText(g, got.length < 3 ? 'The tape prints every pip.' : 'Read as a place on the dial: ' + toFreq(night.code).toFixed(2), b.x, b.y + b.h * 0.52, b.w, Math.min(17, b.h * 0.1), PENCIL); return; }
    staff(g, { x: b.x, y: b.y + b.h * 0.42, w: b.w, h: b.h * 0.42 }, TUNE, { cursor, numbers: true, ghost: misses[got.length] > 1 ? night.spoiled[got.length] : null });
  };
  return {
    goal: pips ? 'Count the numbers' : 'Find the wrong notes',
    start() { host.setAxes([]); d.hush(0.25); scene.view.sheet = sheet; scene.view.clear = 1; scene.view.scope.title = pips ? 'NUMBERS' : 'HER TUNE'; host.after(0.8, play); },
    frame(dt) { idle = d.playing ? 0 : idle + dt; if (idle > 9 && got.length < 3) play(); },
    pad(hit) {
      const n = KEYPAD.indexOf(hit.pad) + 1, k = got.length; if (!n || k > 2 || d.playing) return; idle = 0;
      if (n !== night.code[k]) { misses[k]++; d.slip(pips ? (n > night.code[k] ? 'Fewer than that. Count again' : 'More than that. Count again') : 'That one was right. Listen again'); host.after(1, play); return; }
      got.push(n); d.good(200); d.note('synth:vibraphone', [0, 2, 4][k], { gain: 0.5, up: 12 }); scene.view.sheet = sheet; if (got.length === 3) { keypad(d); host.prompt(null); d.write(...(pips ? ['The voice stops at three.', 'Not numbers. A place: ' + toFreq(night.code).toFixed(2) + '.'] : ['She never made mistakes.', 'So it is a message: ' + toFreq(night.code).toFixed(2) + '.'])); d.next(2.8); } else host.after(0.9, play);
    },
    again: play, hint() { const k = got.length; if (k > 2) return; if (pips) host.prompt('It is ' + night.code[k] + ' or ' + (night.code[k] < 9 ? night.code[k] + 1 : 8)); else { misses[k] = 2; host.prompt('The red rings show what you heard'); } play(); },
    peek: () => ({ kind: 'digits', busy: d.playing, answer: got.length < 3 ? KEYPAD[night.code[got.length] - 1] : null, pool: KEYPAD }),
  };
}
/** Notes as heads on five lines, numbered. */
function staff(g: G, b: Box, notes: number[], o: { cursor?: number; numbers?: boolean; ghost?: number[] | null; done?: number; color?: string } = {}): void {
  const y = (n: number) => b.y + b.h * (0.72 - n * 0.082), x = (i: number) => b.x + b.w * (0.06 + (0.9 * (i + 0.5)) / notes.length), r = Math.min(b.h * 0.07, b.w * 0.034);
  g.strokeStyle = alpha(PENCIL, 0.55); g.lineWidth = 1; g.beginPath(); for (let i = 0; i < 5; i++) { g.moveTo(b.x, y(i * 2 - 0.5)); g.lineTo(b.x + b.w, y(i * 2 - 0.5)); } g.stroke();
  notes.forEach((n, i) => {
    const hot = o.cursor === i, faint = o.done !== undefined && i >= o.done; if (hot) { g.fillStyle = 'rgb(242 166 90 / 0.4)'; g.beginPath(); g.roundRect(x(i) - r * 1.7, b.y, r * 3.4, b.h, 4); g.fill(); }
    g.save(); g.translate(x(i), y(n)); g.rotate(-0.35); g.fillStyle = faint ? alpha(INK, 0.25) : o.color ?? INK; g.beginPath(); g.ellipse(0, 0, r * 1.25, r * 0.92, 0, 0, 7); g.fill(); g.restore(); g.strokeStyle = faint ? alpha(INK, 0.25) : INK; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x(i) + r * 1.15, y(n)); g.lineTo(x(i) + r * 1.15, y(n) - r * 4.4); g.stroke();
    if (o.ghost && o.ghost[i] !== n) { g.strokeStyle = RED; g.lineWidth = 2; g.beginPath(); g.arc(x(i), y(o.ghost[i]), r * 1.4, 0, 7); g.stroke(); }
    if (o.numbers) text(g, String(i + 1), x(i), b.y + b.h * 0.93, Math.min(15, b.h * 0.15), { align: 'center', color: hot ? RED : PENCIL });
  });
}

/* ---------- two tones ---------- */
export function figures(d: Desk): Phase {
  const { host, night, scene: { view } } = d, base = SCALE[0], f0 = 440 * 2 ** ((base - 69) / 12); let k = 0, a: Tone | null = null, b: Tone | null = null, held = 0, wait = 0, said = 0;
  const iv = () => night.ivs[Math.min(k, night.ivs.length - 1)], ask = () => host.prompt(iv().name[0].toUpperCase() + iv().name.slice(1) + '. Make it stand still.', { axes: ['K1', 'K2'] });
  const sheet = (g: G, box: Box, t: number) => {
    const n = night.ivs.length, w = box.w / n, r = Math.min(w * 0.34, box.h * 0.24);
    night.ivs.forEach((v, i) => { const x = box.x + w * (i + 0.5), y = box.y + r + 10; g.strokeStyle = i < k ? '#2f7d46' : i === k ? INK : alpha(PENCIL, 0.45); g.lineWidth = i === k ? 2.6 : 1.5; g.beginPath(); for (let j = 0; j <= 200; j++) { const q = (j / 200) * Math.PI * 2 * v.down; g.lineTo(x + Math.sin(q + 1.2 / v.down) * r, y - Math.sin((q * v.up) / v.down) * r); } g.stroke(); if (i === k) { g.strokeStyle = alpha(RED, 0.5 + 0.4 * Math.sin(t * 4)); g.lineWidth = 2; g.strokeRect(x - r * 1.25, y - r * 1.25, r * 2.5, r * 2.5); } if (i < k) text(g, '✓', x, y + r * 1.25 + 14, 14, { align: 'center', color: '#2f7d46' }); else if (w > 95) text(g, v.name, x, y + r * 1.25 + 14, Math.min(14, w * 0.115), { align: 'center', color: PENCIL, style: 'italic' }); });
    if (w <= 95 && k < n) text(g, iv().name, box.x + box.w / 2, box.y + r * 2.25 + 44, 14, { align: 'center', style: 'italic' });
  };
  return {
    goal: 'Make the figure stand still',
    start() { d.pads({}); host.setAxes([{ id: 'K1', label: 'Your tone' }, { id: 'K2', label: 'Fine' }]); d.hush(0); view.scope.mode = 'figure'; view.sheet = sheet; view.clear = 1; view.scope.title = 'X: THE BOX   Y: YOU'; a = host.audio.tone({ wave: 'triangle', freq: f0, gain: 0.07, pan: -0.35, cutoff: 2200 }); b = host.audio.tone({ wave: 'triangle', freq: f0, gain: 0.07, pan: 0.35, cutoff: 2600 }); ask(); },
    frame(dt) {
      view.k1 = host.axis('K1'); view.k2 = host.axis('K2'); if (k >= night.ivs.length) return;
      const f = oscillator(f0, view.k1, view.k2), off = cents(f, f0, iv()), room = holdCents(host.difficulty); b?.set({ freq: f }, 0.03);
      wait -= dt; view.scope.ratio = Math.abs(off) < room ? iv().up / iv().down : f / f0; view.scope.still = clamp(1 - Math.abs(off) / 60); view.scope.phase += dt * clamp(off / 26, -5, 5) * (Math.abs(off) < room ? 0.35 : 1);
      if (Math.abs(off) < room && wait <= 0) held += dt; else held = Math.max(0, held - dt * 2);
      said -= dt; if (said < 0) { said = 2.2; d.say(Math.abs(off) < room ? 'Still. No beating' : Math.abs(off) < 60 ? 'Slow beating: very close' : off > 0 ? 'Your tone is too high' : 'Your tone is too low'); }
      if (held > 1.2) { held = 0; wait = 0.8; k++; d.good(300); d.note('synth:music-box', [0, 4, 7][(k - 1) % 3], { gain: 0.7, up: 12 }); if (k < night.ivs.length) ask(); else { a?.set({ gain: 0 }, 0.6); b?.set({ gain: 0 }, 0.6); host.prompt(null); host.banner('It opens', 'Paper strips, punched with holes', 2); d.write('It comes apart in the wind.', 'Torn strips, out of order.'); d.next(2.6); } }
    },
    hint() { const f = oscillator(f0, host.axis('K1'), host.axis('K2')), off = cents(f, f0, iv()); host.prompt(Math.abs(off) < 70 ? 'Very near. Only K2 now.' : off > 0 ? 'Turn K1 down a little' : 'Turn K1 up a little', { axes: [Math.abs(off) < 70 ? 'K2' : 'K1'] }); },
    end() { a?.stop(0.3); b?.stop(0.3); view.scope.mode = 'wave'; },
    peek: () => ({ kind: 'figure', ratio: k < night.ivs.length ? iv().up / iv().down : null, k, all: INTERVALS.length }),
  };
}

/* ---------- torn strips ---------- */
export function torn(d: Desk): Phase {
  const { host, night, scene } = d, all = night.torn, chosen: number[] = []; let lit = -1, hot = -1, shake = 0;
  const letter = (i: number) => 'ABCDE'[i], hearPad = (i: number) => (i < 4 ? i : 4), placePad = (i: number) => (i < 4 ? 8 + i : 12), n = all.length;
  const looks = () => d.pads(Object.fromEntries(all.flatMap((_, i) => [[hearPad(i), { label: 'Hear ' + letter(i), color: COOL, glow: lit === i, sound: click, volume: 0.3 }], [placePad(i), { label: 'Place ' + letter(i), color: WARM, off: chosen.includes(i), sound: click }]] as [number, PadLook][])));
  const hear = (i: number, after?: () => void, start = 0) => { const step = 0.3; d.play(all[i].map((s, j) => ({ at: start + j * step, go: () => { lit = i; hot = j; d.note('synth:music-box', s, { gain: 0.6, up: 12 }); scene.print('note', step * 0.6, s / 7); if (j === 0) looks(); } })), () => { lit = hot = -1; looks(); after?.(); }); };
  const strip = (g: G, i: number, b: Box) => {
    g.save(); if (shake > 0 && chosen.includes(i) && !host.calm) g.translate(Math.sin(shake * 60) * 3, 0); g.fillStyle = lit === i ? '#fff6d8' : '#eadcb4'; g.strokeStyle = lit === i ? RED : 'rgb(90 60 30 / 0.55)'; g.lineWidth = lit === i ? 2.2 : 1.2; g.beginPath(); g.moveTo(b.x, b.y); for (let k = 0; k <= 5; k++) g.lineTo(b.x + b.w - (k % 2 ? 3 : 0), b.y + (k / 5) * b.h); for (let k = 5; k >= 0; k--) g.lineTo(b.x + (k % 2 ? 3 : 0), b.y + (k / 5) * b.h); g.closePath(); g.fill(); g.stroke();
    all[i].forEach((s, j) => { const x = b.x + b.w * (0.14 + j * 0.24), y = b.y + b.h * (0.86 - (s / 7) * 0.7), edge = j === 0 || j === 3; g.fillStyle = lit === i && hot === j ? RED : edge ? '#1f4f8f' : INK; g.beginPath(); g.roundRect(x - b.w * 0.075, y - 3, b.w * 0.15, 6, 3); g.fill(); }); text(g, letter(i), b.x + b.w / 2, b.y - 9, 14, { align: 'center', color: PENCIL, style: 'bold' }); g.restore();
  };
  const sheet = (g: G, b: Box) => {
    const w = b.w / n, h = Math.min(b.h * 0.33, 88); g.setLineDash([4, 4]); g.strokeStyle = alpha(PENCIL, 0.6); g.lineWidth = 1.2; for (let i = 0; i < n; i++) g.strokeRect(b.x + i * w + 1, b.y + 16, w - 2, h); g.setLineDash([]);
    chosen.forEach((c, i) => strip(g, c, { x: b.x + i * w + 1, y: b.y + 16, w: w - 2, h })); all.forEach((_, i) => { if (!chosen.includes(i)) strip(g, i, { x: b.x + i * w + 4, y: b.y + h + 48, w: w - 8, h: h * 0.88 }); });
    if (b.h > 230) wrapText(g, 'Each strip starts on the note where the last one ended.', b.x, b.y + h * 2 + 74, b.w, 15, PENCIL);
  };
  const check = () => {
    const right = fits(chosen.map((i) => all[i]), all), run = (k: number) => { if (k < Math.min(n, right + 1) && chosen[k] !== undefined) hear(chosen[k], () => run(k + 1)); else if (right === n) { d.good(700); host.prompt(null); d.write('That is how Edda hummed it.', 'Her daughter told me so.'); host.banner('The lullaby', 'Whole again', 1.8); d.next(2.6); } else { shake = 0.5; chosen.splice(right); d.slip(right ? 'It fits up to ' + 'first second third fourth'.split(' ')[right - 1] + '. Then it jumps' : 'Not the beginning'); host.prompt(right ? 'The first ' + right + ' fit. What comes next?' : 'The first strip follows no other'); looks(); } };
    run(0);
  };
  return {
    goal: 'Mend the lullaby',
    start() { host.setAxes([]); d.hush(0.2); scene.view.sheet = sheet; scene.view.scope.title = 'MUSIC BOX'; looks(); host.prompt('Hear the strips. An end is the next beginning.', { pads: all.map((_, i) => hearPad(i)) }); },
    frame(dt) { shake = Math.max(0, shake - dt); scene.view.scope.hum = lit >= 0 ? 1 : 0; },
    pad(hit) {
      if (chosen.length === n) return;
      const h = all.findIndex((_, i) => hearPad(i) === hit.pad), p = all.findIndex((_, i) => placePad(i) === hit.pad);
      if (h >= 0) { hear(h); d.say('Strip ' + letter(h) + ': starts on ' + NAMES[all[h][0]] + ', ends on ' + NAMES[all[h][3]]); }
      else if (p >= 0 && !chosen.includes(p)) { chosen.push(p); looks(); if (chosen.length === n) { host.prompt('Listen…'); check(); } else { d.note('synth:music-box', all[p][3], { gain: 0.5, up: 12 }); host.prompt('Ends on ' + NAMES[all[p][3]] + '. Which one starts there?', { pads: all.flatMap((_, i) => (chosen.includes(i) ? [] : [hearPad(i)])) }); } }
    },
    again() { if (chosen.length && chosen.length < n) hear(chosen[chosen.length - 1]); },
    hint() { const right = fits(chosen.map((i) => all[i]), all); if (right < chosen.length) { chosen.splice(right); looks(); } const next = all.findIndex((s) => s === night.right[right] || s.join() === night.right[right]?.join()); if (next >= 0) { host.prompt('Try strip ' + letter(next) + ' now', { pads: [placePad(next)] }); hear(next); } },
    peek: () => ({ kind: 'strips', busy: chosen.length === n || d.playing, answer: chosen.length < n ? placePad(all.findIndex((s) => s.join() === night.right[fits(chosen.map((i) => all[i]), all)]?.join())) : null, pool: all.map((_, i) => placePad(i)).filter((_, i) => !chosen.includes(i)), chosen: chosen.length }),
  };
}

/* ---------- call and answer ---------- */
export function answers(d: Desk, list: number[][], o: { goal: string; id: string; up: number; who: string; end: string[]; each?: (i: number) => void }): Phase {
  const { host, scene } = d; let k = 0, at = 0, misses = 0, idle = 0, lit = -1, over = false; const easy = hard(host.difficulty) < 2;
  const looks = () => d.pads(Object.fromEntries(SCALE.map((_, i) => [i, { label: NAMES[i], color: i < 4 ? ROW : WARM, glow: lit === i || (!d.playing && misses > (easy ? 0 : 2) && list[k]?.[at] === i), sound: { type: 'note', instrumentId: 'synth:music-box', note: SCALE[i] + 12 } }])));
  const play = () => { if (over) return; at = 0; idle = 0; const step = [0.52, 0.44, 0.36][hard(host.difficulty)]; scene.print('gap'); host.prompt(o.who + '. Listen…'); d.say(o.who + ': ' + list[k].map((n) => NAMES[n]).join(' ')); d.play(list[k].map((n, i) => ({ at: 0.4 + i * step, go: () => { lit = easy ? n : -1; d.note(o.id, n, { gain: 0.6, up: o.up, duration: step }); scene.print('note', step * 0.6, n / 7); scene.view.scope.hum = 1; scene.view.scope.pitch = 0.7 + n * 0.12; looks(); } })), () => { lit = -1; scene.view.scope.hum = 0; host.prompt('Now you', { pads: misses ? [list[k][0]] : [] }); looks(); }); };
  const sheet = (g: G, b: Box) => { const now = list[Math.min(k, list.length - 1)]; staff(g, { x: b.x, y: b.y + 8, w: b.w, h: Math.min(b.h * 0.6, 150) }, now, { done: d.playing ? now.length : at }); for (let i = 0; i < list.length; i++) { g.fillStyle = i < k ? '#2f7d46' : alpha(PENCIL, 0.3); g.beginPath(); g.arc(b.x + b.w / 2 + (i - (list.length - 1) / 2) * 20, b.y + Math.min(b.h * 0.6, 150) + 26, 5, 0, 7); g.fill(); } };
  return {
    goal: o.goal,
    start() { host.setAxes([]); d.hush(0); scene.view.sheet = sheet; scene.view.scope.mode = 'wave'; scene.view.clear = 1; scene.view.scope.title = o.who.toUpperCase(); looks(); host.after(0.6, play); },
    frame(dt) { idle = d.playing ? 0 : idle + dt; if (idle > 9) play(); },
    pad(hit) {
      if (hit.pad > 7 || d.playing || over) return; idle = 0; scene.view.scope.hum = 1; host.after(0.2, () => { if (!d.playing) scene.view.scope.hum = 0; });
      if (hit.pad !== list[k][at]) { misses++; at = 0; d.slip(hit.pad > (list[k][0] ?? 0) ? 'Not that one. Listen again' : 'Close. Listen again'); looks(); host.after(0.9, play); return; }
      at++; scene.print('note', 0.25, hit.pad / 7, '#2f7d46'); d.good(40);
      if (at === list[k].length) { o.each?.(k); k++; at = 0; misses = 0; d.good(200); if (k === list.length) { over = true; k = list.length - 1; at = list[k].length; host.prompt(null); d.write(...o.end); d.next(2.8); } else host.after(1.1, play); }
      looks();
    },
    again: play, hint() { misses = Math.max(misses, 3); looks(); host.prompt('Follow the light', { pads: [list[k][at] ?? 0] }); },
    peek: () => ({ kind: 'phrase', busy: d.playing || over, answer: over ? null : list[k][at], pool: [0, 1, 2, 3, 4, 5, 6, 7], k }),
  };
}

/* ---------- morse ---------- */
const drawCode = (g: G, code: string, x: number, y: number, u: number, color: string) => { g.fillStyle = color; for (const k of keyed(code)) { g.beginPath(); g.roundRect(x + k.at * u, y - u * 0.55, k.long * u, u * 1.1, u * 0.5); g.fill(); } };
const LETTER_PADS = [12, 13, 14, 15, 8, 9, 10, 11, 4, 5, 6, 7];
const send = (d: Desk, code: string, unit: number, from = 0.3) => keyed(code).map((k) => ({ at: from + k.at * unit, go: () => { d.tone(660, k.long * unit * 0.92, 0.2); d.scene.print('tone', k.long * unit * 0.92); d.scene.view.scope.hum = 1; d.host.after(k.long * unit * 0.9, () => { d.scene.view.scope.hum = 0; }); } }));
export function morse(d: Desk): Phase {
  const { host, night, scene } = d, flat = night.words.join(''); let at = 0, misses = 0, idle = 0, taught = ''; const unit = [0.17, 0.135, 0.1][hard(host.difficulty)];
  const looks = () => d.pads(Object.fromEntries(night.letters.map((c, i) => [LETTER_PADS[i], { label: c, color: [ROW, WARM, COOL][Math.floor(i / 4)], sound: click, glow: misses > 2 && c === flat[at] }])));
  const play = () => { if (at >= flat.length) return; const code = MORSE[flat[at]]; idle = 0; scene.print('gap'); d.play(send(d, code, unit), () => { d.say([...code].map((c) => (c === '-' ? 'long' : 'short')).join(' ')); }); };
  const sheet = (g: G, b: Box) => {
    const cw = b.w / 3, small = b.h < 190, ch = Math.min(b.h * (small ? 0.19 : 0.145), 34), u = Math.min(cw * 0.042, 5.5);
    night.letters.forEach((c, i) => { const x = b.x + (i % 3) * cw, y = b.y + 12 + Math.floor(i / 3) * ch; if (c === taught) { g.fillStyle = 'rgb(242 166 90 / 0.5)'; g.fillRect(x - 3, y - ch * 0.45, cw - 4, ch * 0.9); } text(g, c, x + 2, y, Math.min(19, ch * 0.72), { font: MONO, style: 'bold' }); drawCode(g, MORSE[c], x + Math.min(22, cw * 0.24), y, u, INK); });
    let x = b.x; const y = b.y + ch * 4 + (small ? 14 : 34), size = Math.min(25, b.w / (flat.length + night.words.length) / 0.72); let k = 0;
    for (const w of night.words) { for (const c of w) { text(g, k < at ? c : '·', x + size * 0.36, y, size, { font: MONO, style: 'bold', align: 'center', color: k < at ? '#1f4f8f' : PENCIL }); if (k === at) { g.fillStyle = RED; g.fillRect(x + size * 0.06, y + size * 0.55, size * 0.6, 2.5); } x += size * 0.72; k++; } x += size * 0.5; }
  };
  return {
    goal: 'Read the letters',
    start() { host.setAxes([]); d.hush(0.15); scene.view.sheet = sheet; scene.view.clear = 1; scene.view.scope.title = 'MORSE'; looks(); host.prompt('Match the beeps with the chart', { pads: LETTER_PADS }); host.after(1, play); },
    frame(dt) { idle = d.playing ? 0 : idle + dt; if (idle > 6) play(); },
    pad(hit) {
      const c = night.letters[LETTER_PADS.indexOf(hit.pad)]; if (!c || at >= flat.length) return; idle = 0; taught = '';
      if (c !== flat[at]) { misses++; taught = c; d.slip(c + ' would be ' + [...MORSE[c]].map((x) => (x === '-' ? 'long' : 'short')).join(' ')); looks(); host.after(1.3, play); return; }
      at++; misses = 0; d.good(80); d.note('synth:vibraphone', at % 8, { gain: 0.4, up: 12 }); looks(); if (at === 1) host.prompt(null);
      if (at === flat.length) { host.banner(night.words.join(' '), undefined, 2.4); d.write('It says: ' + night.words.join(' ').toLowerCase() + '.', 'Edda taught it like this. Slowly, twice.'); d.next(3); } else host.after(0.7, play);
    },
    again: play, hint() { const c = flat[at]; if (!c) return; misses = 3; looks(); taught = c; host.prompt('It is ' + (MORSE[c].length === 1 ? 'the shortest kind' : 'the one that glows') + ': ' + c, { pads: [LETTER_PADS[night.letters.indexOf(c)]] }); },
    peek: () => ({ kind: 'morse', busy: at >= flat.length || (d.playing && at === 0), answer: at < flat.length ? LETTER_PADS[night.letters.indexOf(flat[at])] : null, pool: LETTER_PADS, at }),
  };
}
export function reply(d: Desk): Phase {
  const { host, night, scene } = d, word = night.reply; let at = 0, sent = '', slips = 0, helped = false, end = 0;
  const looks = () => { const want = at < word.length ? MORSE[word[at]][sent.length] : ''; d.pads(Object.fromEntries([0, 1, 4, 5].map((p) => [p, { label: 'Short', emoji: '•', color: ROW, glow: helped && want === '.' }]).concat([2, 3, 6, 7].map((p) => [p, { label: 'Long', emoji: '▬', color: WARM, glow: helped && want === '-' }])) as [number, PadLook][])); };
  const sheet = (g: G, b: Box) => { const rows = word.length, h = Math.min(b.h / rows, 46), u = Math.min(9, b.w * 0.034); [...word].forEach((c, i) => { const y = b.y + h * (i + 0.5); if (i === at) { g.fillStyle = 'rgb(242 166 90 / 0.4)'; g.fillRect(b.x - 4, y - h * 0.44, b.w, h * 0.88); } text(g, c, b.x + 4, y, Math.min(26, h * 0.7), { font: MONO, style: 'bold', color: i < at ? '#2f7d46' : INK }); drawCode(g, MORSE[c], b.x + 40, y, u, i < at ? '#2f7d46' : alpha(INK, i === at ? 0.35 : 0.5)); if (i === at) drawCode(g, sent, b.x + 40, y, u, RED); if (i < at) text(g, '✓', b.x + 40 + codeLength(MORSE[c]) * u + 14, y, 16, { color: '#2f7d46' }); }); };
  return {
    goal: 'Send: ' + word,
    start() { host.setAxes([]); d.hush(0.15); scene.view.sheet = sheet; scene.view.scope.title = 'SENDING'; looks(); host.prompt('Your turn on the key: ' + word, { pads: [0, 2] }); },
    frame(dt) { end -= dt; scene.view.scope.hum = end > 0 ? 1 : 0; },
    pad(hit) {
      const c = hit.pad > 7 ? '' : hit.pad % 4 < 2 ? '.' : '-'; if (!c || at >= word.length) return;
      const long = c === '-' ? 0.33 : 0.11; d.tone(740, long, 0.22); scene.print('tone', long, 0.5, '#2f7d46'); end = long;
      if (MORSE[word[at]][sent.length] !== c) { slips++; sent = ''; d.slip(word[at] + ' is ' + [...MORSE[word[at]]].map((x) => (x === '-' ? 'long' : 'short')).join(' ')); if (slips > 3) helped = true; looks(); return; }
      sent += c; if (sent === MORSE[word[at]]) { d.say(word[at] + ' sent'); at++; sent = ''; d.good(120); }
      looks(); if (at === word.length) { if (!slips) host.achieve('good-fist'); d.pads({}); host.prompt(null); d.write('I sent: ' + word.toLowerCase() + '.', 'Three letters came back at once.'); d.next(2.4); }
    },
    again() { if (at < word.length) d.play(send(d, MORSE[word[at]], 0.13, 0.1)); }, hint() { helped = true; looks(); },
    peek: () => ({ kind: 'reply', busy: at >= word.length, answer: at < word.length ? (MORSE[word[at]][sent.length] === '.' ? 0 : 2) : null, pool: [0, 1, 2, 3] }),
  };
}

/* ---------- the switchboard ---------- */
const PARTY_PADS = [[0, 4, 8], [1, 5, 9], [2, 6, 10]], PARTY_COLORS = [WARM, '#ffe27a', COOL];
export function switchboard(d: Desk): Phase {
  const { host, night, scene } = d, voice = ['synth:brass', 'synth:tubular-bells', 'synth:accordion']; let k = 0, part = 0, misses = 0, idle = 0, busy = false, lit = -1, line = '';
  const call = () => night.calls[k], want = () => (part ? call().to : call().from), shape = (p: number) => SHAPES[night.shapes[p]];
  const looks = () => d.pads(Object.fromEntries(PARTY_PADS.flatMap((ps, p) => ps.map((pad) => [pad, { label: ['Pilot', 'Light', 'Ship'][p], color: PARTY_COLORS[p], sound: click, glow: lit === p || (misses > 1 && !d.playing && want() === p) }] as [number, PadLook]))));
  const sign = (p: number, from: number, id: string) => shape(p).notes.map((n, i) => ({ at: from + i * 0.24, go: () => { d.note(id, n, { gain: 0.5, up: 0, duration: 0.2 }); scene.print('note', 0.16, n / 7, part ? '#1f4f8f' : INK); scene.view.scope.hum = 1; scene.view.scope.pitch = 0.8 + n * 0.15; } }));
  const ring = () => { if (k >= night.calls.length) return; idle = 0; busy = false; scene.print('gap'); d.play([...sign(want(), 0.3, 'synth:square-lead'), ...sign(want(), 1.35, 'synth:square-lead')], () => { scene.view.scope.hum = 0; host.prompt(part ? 'Whom do they ask for?' : 'Who is calling?', { pads: PARTY_PADS.map((p) => p[0]) }); }); host.prompt(part ? 'They ask for…' : 'A call comes in…'); d.say((part ? 'They ask for: ' : 'Calling: ') + shape(want()).name); };
  const sheet = (g: G, b: Box) => {
    const small = b.h < 230, h = small ? b.h * 0.185 : Math.min(b.h * 0.25, 58); PARTIES.forEach((name, p) => { const y = b.y + p * (h + 5), w = b.w; g.fillStyle = lit === p ? 'rgb(242 166 90 / 0.5)' : 'rgb(120 90 60 / 0.1)'; g.beginPath(); g.roundRect(b.x - 3, y, w, h, 5); g.fill(); text(g, name, b.x + 6, y + h / 2, Math.min(18, h * 0.42)); const s = shape(p).notes; s.forEach((n, i) => { const x = b.x + w * 0.56 + (i * w * 0.36) / (s.length - 0.4), yy = y + h * (0.78 - (n / 4) * 0.56); g.fillStyle = INK; g.beginPath(); g.roundRect(x, yy - 3, w * 0.085, 6, 3); g.fill(); if (i) { g.strokeStyle = alpha(PENCIL, 0.5); g.lineWidth = 1.3; g.beginPath(); g.moveTo(x - (w * 0.36) / (s.length - 0.4) + w * 0.085, y + h * (0.78 - (s[i - 1] / 4) * 0.56)); g.lineTo(x, yy); g.stroke(); } }); });
    if (line) wrapText(g, '“' + line + '”', b.x, b.y + 3 * (h + 5) + (small ? 9 : 24), b.w, small ? 12 : 17, '#1f4f8f');
  };
  const speak = () => { busy = true; line = call().text; const from = call().from, words = line.split(' ').length; lit = call().to; looks(); d.play(Array.from({ length: words * 2 }, (_, i) => ({ at: 0.2 + i * 0.11 + Math.floor(i / 6) * 0.12, go: () => { d.note(from === 0 ? 'synth:talkbox' : from === 1 ? 'synth:sax' : 'synth:accordion', [2, 3, 1, 4, 2, 0][(i * 7 + k) % 6], { gain: 0.34, up: -24 + from * 5, duration: 0.09, pan: (from - 1) * 0.6 }); scene.view.scope.hum = i % 2; } })), () => { lit = -1; scene.view.scope.hum = 0; k++; part = 0; misses = 0; looks(); if (k >= night.calls.length) { host.prompt(null); d.write('Three voices, one night in 1962.', 'Lark Two never landed. Until now?'); d.next(2.8); } else host.after(0.5, ring); }); };
  return {
    goal: 'Connect the calls',
    start() { host.setAxes([]); d.hush(0); scene.view.sheet = sheet; scene.view.lighthouse = 1; scene.view.scope.title = 'EXCHANGE'; looks(); host.prompt('Every station has its own shape of call'); host.after(1.6, ring); },
    frame(dt) { idle = d.playing || busy ? 0 : idle + dt; if (idle > 7) ring(); },
    pad(hit) {
      const p = PARTY_PADS.findIndex((ps) => ps.includes(hit.pad)); if (p < 0 || busy || k >= night.calls.length) return; idle = 0;
      if (p !== want()) { misses++; d.slip(PARTIES[p] + ' sounds ' + shape(p).name); looks(); host.after(1, ring); return; }
      d.good(120); misses = 0; for (const [i, id] of [voice[p]].entries()) d.note(id, 0, { gain: 0.3 + i }); if (part === 0) { part = 1; busy = true; looks(); host.after(0.5, ring); } else speak();
    },
    again: ring, hint() { misses = 2; looks(); if (!busy) host.prompt('It was ' + shape(want()).name + ': ' + PARTIES[want()], { pads: [PARTY_PADS[want()][0]] }); },
    peek: () => ({ kind: 'board', busy: busy || k >= night.calls.length, answer: k < night.calls.length ? PARTY_PADS[want()][0] : null, pool: [0, 1, 2], k }),
  };
}

/* ---------- the beam ---------- */
export function beam(d: Desk): Phase {
  const { host, night, scene: { view }, scene } = d, width = beamWidth(host.difficulty), need = [6, 9, 11][hard(host.difficulty)]; let leg = 0, on = 0, off = 0, t = 0, was = '', said = 0, done = false, caught = false, tone: Tone | null = null, steady: Tone | null = null, engine: Tone | null = null, sounding = false, hinted = 0;
  const aim = () => host.axis('K1') * 2 - 1, error = () => aim() - night.legs[Math.min(leg, 2)] - gust(leg, t, host.difficulty);
  const sheet = (g: G, b: Box) => {
    const cy = b.y + b.h * 0.3, w = b.w; g.fillStyle = 'rgb(70 140 90 / 0.25)'; g.beginPath(); g.moveTo(b.x + w / 2, b.y + b.h * 0.56); g.lineTo(b.x + w * 0.42, b.y); g.lineTo(b.x + w * 0.58, b.y); g.fill(); text(g, 'N', b.x + w * 0.16, cy - 12, 26, { align: 'center', font: MONO, style: 'bold' }); drawCode(g, '-.', b.x + w * 0.16 - 15, cy + 12, 6, INK); text(g, 'A', b.x + w * 0.84, cy - 12, 26, { align: 'center', font: MONO, style: 'bold' }); drawCode(g, '.-', b.x + w * 0.84 - 15, cy + 12, 6, INK);
    if (b.h > 210) { text(g, 'steady = home', b.x + w / 2, b.y + b.h * 0.63, 16, { align: 'center', color: '#2f7d46', style: 'italic' }); text(g, 'N: turn right', b.x, b.y + b.h * 0.75, 15, { color: PENCIL, style: 'italic' }); text(g, 'A: turn left', b.x + w, b.y + b.h * 0.75, 15, { color: PENCIL, align: 'right', style: 'italic' }); }
    for (let i = 0; i < 3; i++) { const x = b.x + (w * i) / 3 + 2, y = b.y + b.h * 0.88, bw = w / 3 - 6; g.strokeStyle = PENCIL; g.lineWidth = 1.3; g.strokeRect(x, y, bw, 11); g.fillStyle = '#2f7d46'; g.fillRect(x, y, bw * (i < leg ? 1 : i === leg ? on / need : 0), 11); }
  };
  return {
    goal: 'Keep the tone steady',
    start() { d.pads({}); host.setAxes([{ id: 'K1', label: 'His course' }]); d.hush(0); view.scope.mode = 'beam'; view.scope.title = ''; view.clear = 1; view.sheet = sheet; view.plane.show = 1; view.lighthouse = 1; view.snow = 1.25; tone = host.audio.tone({ wave: 'sine', freq: 1020, gain: 0 }); steady = host.audio.tone({ wave: 'sine', freq: 1020, gain: 0, reverb: 0.2 }); engine = host.audio.tone({ wave: 'sawtooth', freq: 74, gain: 0.03, cutoff: 260, detune: 14 }); host.prompt('Turn K1 until the beeps melt into one tone', { axes: ['K1'] }); },
    frame(dt) {
      t += dt; view.k1 = host.axis('K1'); const e = error(), side = done ? 'on' : beamSide(e, width), a = letterA(t * 4), sound = side === 'A' ? a : side === 'N' ? !a : true; view.scope.side = side === 'on' ? 0 : e;
      tone?.set({ gain: !done && side !== 'on' && sound ? 0.09 : 0, pan: side === 'A' ? 0.75 : -0.75 }, 0.012); steady?.set({ gain: done ? 0 : side === 'on' ? 0.075 : 0 }, side === 'on' ? 0.12 : 0.02);
      if (sound && !sounding && side !== 'on') scene.print('tone', 0.12, 0.5, side === 'A' ? '#b3382c' : '#1f4f8f'); if (side === 'on' && Math.floor(t * 8) !== Math.floor((t - dt) * 8)) scene.print('tone', 0.16, 0.5, '#2f7d46'); sounding = sound;
      engine?.set({ freq: 72 + Math.sin(t * 0.8) * 3 + leg * 3, pan: clamp(e, -0.8, 0.8), gain: done ? 0.01 : 0.03 }, 0.2);
      view.plane.x += (e * 1.3 - view.plane.x) * (1 - Math.exp(-dt * 2.2)); view.plane.near += ((leg + on / need) / 3 - view.plane.near) * (1 - Math.exp(-dt * 1.5)); if (done) { view.plane.landed = Math.min(1, view.plane.landed + dt * 0.42); view.snow = Math.max(0.35, view.snow - dt * 0.2); return; }
      said -= dt; if (side !== was || said < 0) { was = side; said = 3.2; d.say(side === 'on' ? 'One steady tone: on the beam' : side === 'A' ? 'Short long, on the right: turn left' : 'Long short, on the left: turn right'); }
      hinted = Math.max(0, hinted - dt);
      if (side === 'on') { if (!caught) { caught = true; host.prompt('That is it. Keep it steady.', { axes: ['K1'] }); } on += dt; d.good(dt * 40); if (on >= need) { leg++; on = 0; caught = false; [0, 4, 7].forEach((n, i) => host.after(i * 0.1, () => d.note('synth:vibraphone', n, { gain: 0.45, up: 12 }))); if (leg === 3) { done = true; if (off < 14) host.achieve('on-the-beam'); d.good(1000); host.prompt(null); host.banner('Lark Two is down', 'Safe, at 02:14', 3.4); d.write('Landed 02:14.', 'The old newspaper on the wall has changed.', 'I read it twice.'); d.next(4.6); } else { host.banner(leg === 1 ? 'Over the coast' : 'Runway in sight', 'The wind turns', 1.6); host.prompt('The beam has moved. Find it again.', { axes: ['K1'] }); } } }
      else off += dt;
    },
    hint() { host.prompt(error() > 0 ? 'Turn K1 left, slowly' : 'Turn K1 right, slowly', { axes: ['K1'] }); hinted = 3; },
    end() { tone?.stop(0.05); steady?.stop(0.2); engine?.stop(0.6); view.scope.mode = 'wave'; },
    peek: () => ({ kind: 'beam', course: done ? null : clamp((night.legs[Math.min(leg, 2)] + gust(leg, t, host.difficulty) + 1) / 2), leg, on, off: Math.round(off) }),
  };
}

/* ---------- the choice ---------- */
export function choice(d: Desk, end: (answer: boolean) => void): Phase {
  const { host, scene: { view } } = d; let picked = false;
  return {
    goal: 'Edda\'s last page is empty',
    start() { host.setAxes([]); d.hush(0.3); view.scope.title = 'WAITING'; view.scope.hum = 0.4; view.sheet = (g, b, t) => { [['Answer', 'Play the tune back to it.'], ['Stay silent', 'Switch off, and only listen.']].forEach(([a, c], i) => { const h = Math.min(b.h * 0.42, 92), y = b.y + i * (h + 10); g.strokeStyle = i ? '#1f4f8f' : '#a4561b'; g.lineWidth = 1.6 + Math.sin(t * 2 + i * 3) * 0.6; g.beginPath(); g.roundRect(b.x, y, b.w, h, 8); g.stroke(); text(g, a, b.x + 12, y + h * 0.34, Math.min(23, h * 0.32), { color: i ? '#1f4f8f' : '#a4561b', style: 'bold' }); text(g, c, b.x + 12, y + h * 0.7, Math.min(15, b.w * 0.062), { color: PENCIL, style: 'italic' }); }); }; d.pads(Object.fromEntries([...[0, 1, 4, 5].map((p) => [p, { label: 'Answer', color: WARM, glow: p === 0 }]), ...[2, 3, 6, 7].map((p) => [p, { label: 'Silence', color: COOL, glow: p === 2 }])] as [number, PadLook][])); host.prompt('It waits. What will you do?', { pads: [0, 2] }); },
    pad(hit) { if (picked || hit.pad > 7) return; picked = true; host.prompt(null); d.pads({}); end(hit.pad % 4 < 2); },
    hint() { host.prompt('There is no wrong answer', { pads: [0, 2] }); },
    peek: () => ({ kind: 'choice', busy: picked, answer: picked ? null : 0, pool: [0, 2] }),
  };
}
