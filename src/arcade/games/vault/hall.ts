/** Room two. The bass line plays the beams, then you dance the same bar through them. */
import { alpha, clamp, damp, ease, glow, lerp } from '../../kit/draw';
import type { PadLook } from '../../types';
import { beam, mixPose, NOIR, POSES, runPose, thief, type Pose } from './figures';
import { ANSWER, byLevel, makeHall, type Beam, type Move, type Phrase } from './logic';
import { chase } from './music';
import { key, moon, night, skyline, tape, type Ctx, type Mark, type Room } from './scene';

type G = CanvasRenderingContext2D;
const NOTE: Record<Exclude<Beam, 'scan'>, number> = { low: 38, clear: 50, high: 65 };
const HEIGHT: Record<Beam, number> = { low: 0.05, clear: 0.5, high: 0.95, scan: 0.5 };
const COLOR: Record<Move, string> = { slide: '#8fb7ff', step: '#e8b04a', jump: '#ff7a59', still: '#cfdcff' };
const MOVES: Move[] = ['slide', 'step', 'step', 'jump'];
interface Gate { beam: Beam; at: number; /** Beat when it was sung. */ sung: number; /** Beat when you must pass. */ due: number; heard: boolean; done: null | 'good' | 'bad'; move: Move | null; lit: number; index: number; phrase: number }

export function hall(c: Ctx): Room {
  const { host, heist, bits } = c, d = host.difficulty, phrases = makeHall(host.rng, d), bpm = byLevel(d, 88, 100, 116), slack = byLevel(d, 0.22, 0.16, 0.11);
  let gates: Gate[] = [], serial = 0, at = 0, tries = 0, next = 8, live: { start: number; phrase: Phrase; index: number } | null = null, pos = 0, goal = 0, wrong = 0, perfect = 0, count = 0, over = false, section = -1;
  let pose: Pose = POSES.crouch, action: { move: Move; from: number; ok: boolean } | null = null, walk = 0, wind = 0, air = 0;
  void host.audio.preload(['kit:909', 'kit:acoustic', 'fx:laser', 'fx:door-creak', 'fx:whip']);
  host.setAxes([]); host.setButtons({});
  const pads = (hot: Move[] = []) => host.setPads(Object.fromEntries(Array.from({ length: 16 }, (_, i): [number, PadLook] => { const m = MOVES[i % 4]; return key(i, COLOR[m], m === 'slide' ? 'Slide' : m === 'step' ? 'Step' : 'Jump', { emoji: i < 8 ? (m === 'slide' ? '↘' : m === 'step' ? '→' : '⤴') : ' ', glow: hot.includes(m), sound: { type: 'note', instrumentId: 'synth:finger-bass', note: NOTE[m === 'slide' ? 'high' : m === 'step' ? 'clear' : 'low'] }, volume: 0.9 }); })));
  pads();
  host.music.play(chase(bpm), { countIn: 0 }); for (const p of ['arp', 'brass', 'snare']) host.music.level(p, 0);
  host.prompt('The bass plays first. Then you dance the same notes, on the beat.');
  const LINES = ['Low note, low beam: jump. Middle note: step.', 'High note, high beam: slide under it.', 'Low, jump. High, slide.', 'A missing note is a scanner. Do not move on that beat.'];

  const start = (beat: number) => {
    const phrase = phrases[at];
    live = { start: beat, phrase, index: at }; next = beat + phrase.beats * 2; wrong = 0;
    phrase.gates.forEach((p) => { gates.push({ beam: p.beam, at: p.at, sung: beat + p.at, due: beat + phrase.beats + p.at, heard: false, done: null, move: null, lit: 0, index: serial++, phrase: at }); });
    if (LINES[at] && tries === 0) host.prompt(LINES[at]); else if (at > 3) host.prompt(null);
    host.hud({ goal: 'Bar ' + (at + 1) + ' of ' + phrases.length + '. Listen', progress: at / phrases.length });
    const s = at < 5 ? 0 : at < 10 ? 1 : 2; if (s !== section) { section = s; host.music.level('snare', 1); host.music.level('arp', s > 0 ? 1 : 0); host.music.level('brass', s > 1 ? 1 : 0); if (s) host.banner(s === 1 ? 'East wing' : 'The long run', s === 1 ? 'More beams, more brass' : 'Eight beats at a time', 1.6); }
  };
  const settle = (g: Gate, ok: boolean, move: Move | null, error = 0) => {
    g.done = ok ? 'good' : 'bad'; g.move = move; g.lit = 1; count++;
    const a = c.area(), x = tx(a), y = floor(a);
    if (ok) {
      const tight = Math.abs(error) <= 0.05; if (tight) perfect++;
      if (move === 'still') host.audio.play('kit:909', { note: 51, gain: 0.3 });
      c.good(tight ? 60 : 40, x, y - a.h * 0.5, move !== 'still' && tight && count % 3 === 0 ? 'Perfect' : undefined);
      bits.burst(x, y - (move === 'jump' ? a.h * 0.16 : 0), 8, { color: COLOR[ANSWER[g.beam]], speed: 160, gravity: 260, size: 3.4, shape: 'spark', from: -Math.PI, to: 0 });
    } else {
      wrong++; host.audio.play('fx:laser', { gain: 0.4, pitch: -7 }); host.caption('Bzzt. A beam breaks');
      // The first bars are for finding your feet.
      c.slip(g.phrase < 3 ? 0.05 : 0.085, g.beam === 'scan' ? 'You moved' : g.beam === 'low' ? 'Low beam: jump' : g.beam === 'high' ? 'High beam: slide' : 'Just step');
      bits.burst(x, y - a.h * 0.2, 16, { color: NOIR.hot, speed: 240, gravity: 300, size: 4, shape: 'spark' });
    }
    if (g.beam !== 'scan' || !ok) goal = g.index + 1; else host.after(0.12, () => { goal = Math.max(goal, g.index + 1); });
    action = { move: ok ? (move ?? 'step') : 'still', from: host.music.beat, ok };
    if (live && gates.filter((q) => q.phrase === live!.index && q.due >= live!.start).every((q) => q.done)) endPhrase();
  };
  const endPhrase = () => {
    if (!live) return;
    const total = live.phrase.gates.length, bad = wrong > total / 2 && tries < 2;
    host.hud({ progress: (at + 1) / phrases.length }); live = null;
    if (bad && d !== 'expert') { tries++; phrases[at] = { ...phrases[at] }; host.prompt('Once more, the same bar.'); return; }
    at++; tries = 0;
    if (at >= phrases.length) { over = true; if (heist.mistakes === 0) host.achieve('untouched'); host.after(0.7, () => c.open([{ label: 'On the dot', value: Math.round((perfect / Math.max(1, count)) * 100) + '%' }, { label: 'Best run', value: String(heist.best) }], 'Hum the bass bar before you move.')); }
  };
  const T = (a: { w: number; phone: boolean }) => (a.phone ? a.w * 0.24 : Math.min(190, a.w * 0.165)), tx = (a: { x: number; w: number }) => a.x + a.w * 0.27, floor = (a: { y: number; h: number }) => a.y + a.h * 0.83;

  /** One bay of the gallery: a tall window, a bust, a painting. */
  const bay = (g: G, w: number, h: number, kind: number) => {
    const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#141c38'); f.addColorStop(0.7, '#2a3763'); f.addColorStop(1, '#1c2547'); g.fillStyle = f; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) { g.fillStyle = 'rgb(150 175 235 / 0.045)'; g.fillRect((i / 16) * w, 0, w / 32, h * 0.7); }
    g.fillStyle = '#121933'; g.fillRect(0, h * 0.7, w, h * 0.3); for (let i = 0; i < 4; i++) { g.strokeStyle = 'rgb(150 175 235 / 0.1)'; g.lineWidth = 1.5; g.strokeRect(w * (0.03 + i * 0.245), h * 0.74, w * 0.2, h * 0.2); }
    g.fillStyle = 'rgb(200 215 255 / 0.12)'; g.fillRect(0, h * 0.69, w, 2.5); g.fillRect(0, h * 0.985, w, 2);
    // window
    const wx = w * 0.14, ww = w * 0.34, wy = h * 0.08, wh = h * 0.62;
    g.save(); g.beginPath(); g.moveTo(wx, wy + wh); g.lineTo(wx, wy + ww * 0.6); g.quadraticCurveTo(wx, wy, wx + ww / 2, wy - ww * 0.12); g.quadraticCurveTo(wx + ww, wy, wx + ww, wy + ww * 0.6); g.lineTo(wx + ww, wy + wh); g.closePath(); g.clip();
    g.translate(wx, 0); night(g, ww, h * 0.7, '#121c42', '#4a63a4'); g.translate(-wx, 0);
    if (kind === 0) moon(g, wx + ww * 0.62, wy + wh * 0.24, ww * 0.13);
    g.fillStyle = '#dfe8ff'; for (let i = 0; i < 16; i++) { g.globalAlpha = 0.3 + (i % 3) * 0.2; g.fillRect(wx + ((i * 73 + kind * 31) % 100) / 100 * ww, wy + ((i * 37) % 60) / 100 * wh, 1.6, 1.6); } g.globalAlpha = 1;
    skyline(g, wx, wy + wh, ww, wh * 0.42, 17 + kind * 41, '#0d1430', 0.34); g.restore();
    g.strokeStyle = '#05070f'; g.lineWidth = Math.max(4, w * 0.014); g.beginPath(); g.moveTo(wx, wy + wh); g.lineTo(wx, wy + ww * 0.6); g.quadraticCurveTo(wx, wy, wx + ww / 2, wy - ww * 0.12); g.quadraticCurveTo(wx + ww, wy, wx + ww, wy + ww * 0.6); g.lineTo(wx + ww, wy + wh); g.closePath(); g.stroke();
    g.lineWidth = Math.max(2, w * 0.006); for (const q of [0.33, 0.67]) { g.beginPath(); g.moveTo(wx + ww * q, wy); g.lineTo(wx + ww * q, wy + wh); g.stroke(); } for (const q of [0.3, 0.55, 0.8]) { g.beginPath(); g.moveTo(wx, wy + wh * q); g.lineTo(wx + ww, wy + wh * q); g.stroke(); }
    // curtain
    g.fillStyle = '#3d0f1d'; g.beginPath(); g.moveTo(wx - w * 0.05, wy - h * 0.03); g.lineTo(wx + w * 0.03, wy - h * 0.03); g.quadraticCurveTo(wx + w * 0.03, h * 0.35, wx - w * 0.02, h * 0.7); g.lineTo(wx - w * 0.06, h * 0.7); g.fill(); g.beginPath(); g.moveTo(wx + ww + w * 0.05, wy - h * 0.03); g.lineTo(wx + ww - w * 0.03, wy - h * 0.03); g.quadraticCurveTo(wx + ww - w * 0.03, h * 0.35, wx + ww + w * 0.02, h * 0.7); g.lineTo(wx + ww + w * 0.06, h * 0.7); g.fill();
    // a gas lamp keeps one warm spot in all this blue
    { const lx = w * 0.885, ly = h * 0.36; g.globalCompositeOperation = 'lighter'; glow(g, lx, ly, w * 0.114, NOIR.gold, 0.85); glow(g, lx, ly, w * 0.07, NOIR.pale, 0.7); g.globalCompositeOperation = 'source-over'; g.fillStyle = NOIR.brass; g.fillRect(lx - 3, ly + w * 0.02, 6, w * 0.05); g.beginPath(); g.arc(lx, ly + w * 0.024, w * 0.016, 0, Math.PI); g.fill(); g.fillStyle = NOIR.pale; g.beginPath(); g.ellipse(lx, ly, w * 0.011, w * 0.02, 0, 0, 7); g.fill(); }
    const px = w * 0.69;
    if (kind % 2 === 0) { // painting
      const pw = w * 0.2, ph = h * 0.27, py = h * 0.24; g.fillStyle = '#7a5420'; g.fillRect(px - pw / 2, py, pw, ph); g.fillStyle = '#d3a050'; g.fillRect(px - pw / 2, py, pw, 3); g.fillRect(px - pw / 2, py, 3, ph); g.fillStyle = kind ? '#1f3a3d' : '#3a1f2b'; g.fillRect(px - pw * 0.42, py + ph * 0.08, pw * 0.84, ph * 0.84);
      if (kind) { g.fillStyle = '#d8b36a'; g.beginPath(); g.arc(px + pw * 0.15, py + ph * 0.3, pw * 0.1, 0, 7); g.fill(); g.fillStyle = '#0c1c22'; g.beginPath(); g.moveTo(px - pw * 0.42, py + ph * 0.92); g.lineTo(px - pw * 0.15, py + ph * 0.42); g.lineTo(px + pw * 0.05, py + ph * 0.7); g.lineTo(px + pw * 0.2, py + ph * 0.52); g.lineTo(px + pw * 0.42, py + ph * 0.92); g.fill(); }
      else { g.fillStyle = '#d9a47c'; g.beginPath(); g.ellipse(px, py + ph * 0.38, pw * 0.13, ph * 0.16, 0, 0, 7); g.fill(); g.fillStyle = '#12090f'; g.beginPath(); g.ellipse(px, py + ph * 0.86, pw * 0.28, ph * 0.3, 0, Math.PI, 0); g.fill(); g.beginPath(); g.ellipse(px, py + ph * 0.27, pw * 0.17, ph * 0.1, 0, 0, 7); g.fill(); }
    } else { // bust on a plinth
      g.fillStyle = '#5468a3'; g.fillRect(px - w * 0.045, h * 0.56, w * 0.09, h * 0.42); g.fillRect(px - w * 0.06, h * 0.545, w * 0.12, h * 0.025); g.fillStyle = '#7f93c8'; g.beginPath(); g.moveTo(px - w * 0.05, h * 0.545); g.quadraticCurveTo(px - w * 0.045, h * 0.46, px - w * 0.012, h * 0.45); g.lineTo(px - w * 0.012, h * 0.42); g.lineTo(px + w * 0.012, h * 0.42); g.lineTo(px + w * 0.012, h * 0.45); g.quadraticCurveTo(px + w * 0.045, h * 0.46, px + w * 0.05, h * 0.545); g.fill(); g.beginPath(); g.ellipse(px, h * 0.375, w * 0.026, h * 0.055, 0, 0, 7); g.fill(); g.fillStyle = 'rgb(10 14 30 / 0.45)'; g.beginPath(); g.ellipse(px + w * 0.012, h * 0.38, w * 0.017, h * 0.055, 0, 0, 7); g.fill();
    }
  };
  /** Two posts, one at the wall and one in front, with a lens at the shin and one at the head. */
  const post = (g: G, x: number, y: number, h: number, scale: number, gate: Gate) => {
    const w = 13 * scale, f = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0); f.addColorStop(0, '#8b9dcd'); f.addColorStop(0.3, '#39456b'); f.addColorStop(1, '#0c1021'); g.fillStyle = f; g.fillRect(x - w / 2, y - h, w, h); g.fillStyle = NOIR.brass; g.beginPath(); g.roundRect(x - w, y - 7 * scale, w * 2, 8 * scale, 2); g.fill(); g.beginPath(); g.arc(x, y - h, w * 0.75, Math.PI, 0); g.fill(); g.fillRect(x - w * 0.75, y - h, w * 1.5, 4 * scale);
    for (const [k, on] of [[0.16, gate.beam === 'low'], [0.86, gate.beam === 'high']] as [number, boolean][]) { g.fillStyle = '#0a0c16'; g.beginPath(); g.arc(x, y - h * k, 6.5 * scale, 0, 7); g.fill(); g.fillStyle = on && gate.lit > 0.1 ? '#ffd9d9' : '#5a1626'; g.beginPath(); g.arc(x, y - h * k, 3.8 * scale, 0, 7); g.fill(); if (on && gate.lit > 0.05) { g.globalCompositeOperation = 'lighter'; glow(g, x, y - h * k, 46 * scale, NOIR.red, gate.lit); g.globalCompositeOperation = 'source-over'; } }
  };
  return {
    par: byLevel(d, 150, 125, 130),
    pad(hit) {
      const move = MOVES[hit.pad % 4], beat = host.music.beatAgo(hit.ago);
      if (over) return;
      const open = gates.filter((q) => !q.done && Math.abs(beat - q.due) < 0.5).sort((x, y) => Math.abs(beat - x.due) - Math.abs(beat - y.due))[0];
      if (!open) return; // dancing along with the bass is allowed
      const error = host.music.error(hit.ago, open.due);
      if (open.beam === 'scan') { if (Math.abs(error) < slack) settle(open, false, move); return; }
      if (Math.abs(error) > slack) { if (Math.abs(error) < slack + 0.1) host.caption(error > 0 ? 'Late' : 'Early'); return; }
      settle(open, move === ANSWER[open.beam], move, error);
    },
    frame(g, dt) {
      const a = c.area(), beat = host.music.beat, { w, h } = host.size, t = host.time, y = floor(a), tile = T(a), px = tx(a), tall = a.h * (a.phone ? 0.44 : 0.4);
      if (dt && !over) {
        if (!live && beat >= next - 0.6 && at < phrases.length) start(next);
        for (const q of gates) {
          // Sung a moment ahead so that it is heard exactly on the beat.
          if (!q.heard && beat > q.sung - 0.4) { q.heard = true; if (q.beam !== 'scan') { const time = host.music.timeOf(q.sung); host.audio.play('synth:finger-bass', { note: NOTE[q.beam], velocity: 1, gain: 0.95, duration: 0.32, time }); if (q.beam === 'high') host.audio.play('synth:pizzicato', { note: 77, gain: 0.35, time }); } }
          if (beat >= q.sung && beat < q.sung + 0.12 && q.lit < 0.5 && !q.done) { q.lit = 1; }
          if (!q.done && beat > q.due) { const late = (beat - q.due) * 60 / host.music.bpm; if (late > slack) settle(q, q.beam === 'scan', q.beam === 'scan' ? 'still' : null); }
          const floorLight = q.done ? 0 : d === 'chill' && q.heard ? 0.42 : 0; q.lit = q.lit > floorLight ? Math.max(floorLight, q.lit - dt * (q.done ? 1.6 : d === 'expert' ? 2.4 : 1.1)) : floorLight;
        }
        if (live) { const mine = beat >= live.start + live.phrase.beats - 0.4; host.hud({ goal: 'Bar ' + (at + 1) + ' of ' + phrases.length + (mine ? '. Your turn' : '. Listen') }); const due = d === 'chill' || tries > 0 ? gates.find((q) => !q.done && beat > q.due - 0.6 && beat < q.due + 0.3) : undefined; pads(due && due.beam !== 'scan' ? [ANSWER[due.beam]] : []); }
        gates = gates.filter((q) => q.index > goal - 4 || !q.done);
      }
      const before = pos; pos = damp(pos, goal, 13, dt); const speed = dt ? (pos - before) / dt : 0; walk += (pos - before) * 1.0; wind = damp(wind, clamp(speed * 0.22, 0.12, 1), 8, dt);
      // gallery
      const scroll = pos * tile, bw = Math.max(420, a.h * 1.05), bh = y + a.h * 0.02;
      const first = Math.floor((scroll * 0.7) / bw) - 1; for (let i = first; i < first + Math.ceil(w / bw) + 3; i++) { const kind = ((i % 4) + 4) % 4; g.drawImage(c.layer('bay' + kind, bw, bh, (k) => bay(k, bw, bh, kind)), i * bw - scroll * 0.7, 0, bw + 0.5, bh); }
      const alarm = section > 1 ? 0.13 : section > 0 ? 0.06 : 0; if (alarm) { g.fillStyle = alpha(NOIR.red, alarm * (host.calm ? 1 : 0.7 + 0.3 * Math.cos((beat % 4) * Math.PI / 2))); g.fillRect(0, 0, w, bh); }
      const fl = g.createLinearGradient(0, bh, 0, h); fl.addColorStop(0, '#1c2547'); fl.addColorStop(0.35, '#0f152b'); fl.addColorStop(1, '#070a15'); g.fillStyle = fl; g.fillRect(0, bh, w, h - bh);
      // moonlight on the floor, checker lines
      g.save(); g.globalCompositeOperation = 'lighter'; for (let i = first; i < first + Math.ceil(w / bw) + 3; i++) { const x = i * bw - scroll * 0.7 + bw * 0.14; const f = g.createLinearGradient(0, bh, 0, h); f.addColorStop(0, alpha(NOIR.moon, 0.24)); f.addColorStop(1, alpha(NOIR.moon, 0.02)); g.fillStyle = f; for (const q of [0, 0.34, 0.68]) { g.beginPath(); g.moveTo(x + bw * 0.34 * q, bh); g.lineTo(x + bw * 0.34 * (q + 0.3), bh); g.lineTo(x + bw * 0.34 * (q + 0.3) + bw * 0.25, h); g.lineTo(x + bw * 0.34 * q + bw * 0.25, h); g.fill(); } const s = g.createLinearGradient(x, bh * 0.2, x + bw * 0.3, bh); s.addColorStop(0, alpha(NOIR.moon, 0.1)); s.addColorStop(1, alpha(NOIR.moon, 0.02)); g.fillStyle = s; g.beginPath(); g.moveTo(x, bh * 0.1); g.lineTo(x + bw * 0.34, bh * 0.1); g.lineTo(x + bw * 0.6, bh); g.lineTo(x + bw * 0.2, bh); g.fill(); } g.restore();
      // gates, back half
      const near = (q: Gate) => px + (q.index + 0.62 - pos) * tile, skew = tile * 0.2, by = bh + a.h * 0.005, fy = y + a.h * 0.115, seen = gates.filter((q) => near(q) > -tile && near(q) < w + tile);
      g.save(); g.globalCompositeOperation = 'lighter'; for (const q of seen) if (q.lit > 0.03 && q.beam !== 'clear') { g.save(); g.translate(near(q), (by + fy) / 2 + 6); g.scale(1, 0.24); glow(g, 0, 0, tile * 0.9, NOIR.red, q.lit * (q.beam === 'high' ? 0.45 : 0.85)); g.restore(); } g.restore();
      for (const q of seen) post(g, near(q) - skew, by, tall * 0.98, a.phone ? 0.6 : 0.85, q);
      const line = (q: Gate, part: 0 | 1) => { if (q.lit <= 0.02) return; const x = near(q), bright = q.lit; const seg = (k: number, off = 0) => { const x1 = x - skew, y1 = by - tall * 0.98 * k + off, x2 = x + skew, y2 = fy - tall * 1.1 * k + off, m = 0.5; const [sx, sy, ex, ey] = part ? [lerp(x1, x2, m), lerp(y1, y2, m), x2, y2] : [x1, y1, lerp(x1, x2, m), lerp(y1, y2, m)]; beam(g, sx, sy, ex, ey, q.done === 'bad' ? '#ff9a4d' : NOIR.red, Math.sqrt(bright), a.phone ? 3 : 5); };
        if (q.beam === 'low') { seg(0.16); seg(0.16, -tall * 0.09); } else if (q.beam === 'high') { seg(0.86); seg(0.86, tall * 0.09); }
        else if (q.beam === 'scan') { g.save(); g.globalCompositeOperation = 'lighter'; const s = x - skew + (part ? skew : 0), e = part ? x + skew : x, f = g.createLinearGradient(0, by - tall, 0, fy); f.addColorStop(0, alpha('#ff5c6c', 0.05 * bright)); f.addColorStop(1, alpha('#ff5c6c', 0.45 * bright)); g.fillStyle = f; g.beginPath(); g.moveTo(s, by - tall + (part ? 5 : 0)); g.lineTo(e, by - tall + 5); g.lineTo(e, part ? fy : (by + fy) / 2); g.lineTo(s, part ? (by + fy) / 2 : by); g.fill(); g.restore(); } };
      for (const q of seen) line(q, 0);
      // you
      const lane = (bh + fy) / 2, since = action ? (beat - action.from) * 60 / host.music.bpm : 9, busy = action && since < 0.36 ? action : null;
      let want: Pose = runPose(walk, clamp(speed * 0.3, 0, 1)), lift = 0;
      if (speed < 0.5) want = over ? POSES.stand : POSES.crouch;
      if (busy?.ok && busy.move === 'jump') { want = POSES.jump; lift = Math.sin(clamp(since / 0.36) * Math.PI) * tall * 0.3; } else if (busy?.ok && busy.move === 'slide') want = POSES.slide; else if (busy?.move === 'still') want = POSES.freeze;
      pose = mixPose(pose, want, 1 - Math.exp(-22 * dt)); air = damp(air, lift, 30, dt);
      const tallness = tall * 0.86, wobble = busy && !busy.ok && !host.calm ? Math.sin(since * 60) * 5 : 0;
      g.fillStyle = 'rgb(0 0 0 / ' + (0.5 - air / tall) + ')'; g.beginPath(); g.ellipse(px, lane + 3, tallness * 0.24, tallness * 0.05, 0, 0, 7); g.fill();
      g.save(); g.globalAlpha = 0.14; g.translate(px, lane + 4); g.scale(1, -0.55); thief(g, 0, 0, tallness, { pose, t, wind, body: '#000010', rim: '#000010' }); g.restore();
      thief(g, px + wobble, lane - air, tallness, { pose, t, wind, rim: busy && !busy.ok ? NOIR.hot : NOIR.moon });
      for (const q of seen) { line(q, 1); post(g, near(q) + skew, fy, tall * 1.1, a.phone ? 0.8 : 1.15, q); }
      // foreground columns
      const fg = 1500; for (let i = Math.floor(scroll * 1.5 / fg); i * fg - scroll * 1.5 < w + 120; i++) { const x = i * fg - scroll * 1.5 + 500; g.fillStyle = 'rgb(3 4 10 / 0.93)'; g.fillRect(x, 0, a.phone ? 20 : 44, h); g.fillStyle = 'rgb(140 165 225 / 0.16)'; g.fillRect(x, 0, 3, h); }
      // the bar, written as it is played
      const tw = Math.min(a.w * (a.phone ? 0.94 : 0.62), 660), th = a.phone ? 58 : 92, tapeX = a.cx - tw / 2, tapeY = a.y + (a.phone ? 32 : a.h * 0.075);
      if (live) {
        const p = live, turn = beat >= p.start + p.phrase.beats - 0.5, own = gates.filter((q) => q.phrase === p.index && q.due >= p.start), head = beat - p.start - (turn ? p.phrase.beats : 0), marks: Mark[] = [];
        for (const q of own) { const x = (q.at + 0.5) / p.phrase.beats, age = beat - q.sung; if (age >= 0 && !turn) marks.push({ x, y: HEIGHT[q.beam], color: q.beam === 'scan' ? '#6f7fae' : NOIR.moon, a: q.beam === 'scan' ? 0.4 : d === 'expert' ? clamp(1.4 - age) : 1, shape: q.beam === 'scan' ? 'still' : 'dot', big: age < 0.25 ? 1.5 : 1 }); if (turn && d === 'chill' && !q.done) marks.push({ x, y: HEIGHT[q.beam], color: NOIR.moon, a: 0.45, shape: ANSWER[q.beam] }); if (q.done) marks.push({ x, y: HEIGHT[q.beam], color: q.done === 'good' ? COLOR[ANSWER[q.beam]] : NOIR.hot, a: 1, shape: q.done === 'good' ? ANSWER[q.beam] : 'cross', big: 1.25 }); }
        tape(g, tapeX, tapeY, tw, th, p.phrase.beats, head, marks, turn ? NOIR.gold : '#8fb7ff', turn ? 'Your turn' : 'Listen');
      } else if (at === 0) { tape(g, tapeX, tapeY, tw, th, 4, null, [{ x: 0.2, y: 0.05, color: COLOR.jump, a: 1, shape: 'jump', big: 1.3 }, { x: 0.5, y: 0.5, color: COLOR.step, a: 1, shape: 'step', big: 1.3 }, { x: 0.8, y: 0.95, color: COLOR.slide, a: 1, shape: 'slide', big: 1.3 }], '#8fb7ff', 'Low: jump   Middle: step   High: slide'); }
      if (over) { g.globalCompositeOperation = 'lighter'; glow(g, w * 0.8, lane - tall * 0.5, a.h * 0.7, NOIR.gold, ease.out(clamp(since))); g.globalCompositeOperation = 'source-over'; }
    },
    peek: () => ({ phrase: at, of: phrases.length, slack, answering: !!live && host.music.beat >= live.start + live.phrase.beats - 0.5, gates: gates.filter((q) => !q.done).map((q) => ({ id: q.index, due: q.due, beam: q.beam, move: ANSWER[q.beam], heard: q.heard })), next }),
  };
}
