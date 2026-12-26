/** Room three. He whistles, he stamps, and somewhere out there Frank is supposed to answer. */
import { alpha, clamp, damp, glow, label, lerp } from '../../kit/draw';
import type { PadLook } from '../../types';
import { guard, mixPose, NOIR, POSES, runPose, thief, type Pose } from './figures';
import { bootWindow, byLevel, makeRounds, type Call } from './logic';
import { watch, WHISTLE } from './music';
import { FONT, key, moon, night, skyline, tape, type Ctx, type Mark, type Room } from './scene';

type G = CanvasRenderingContext2D;
const TINT = ['#5f8dff', '#48c9e0', '#3ddc97', '#a3e635', '#ffd23f', '#ff9f1c', '#ff7a59', '#ff5cc8'];
const WHO = ['Frank? That you?', 'Evening, Frank!', 'Ha! Good old Frank.', 'You whistle better today.', 'Cold night, eh?', 'My feet hurt too.', 'Best shift in years!', 'You are a true artist, Frank.'];
const HUH = ['...Frank?', 'You feeling well?', 'That is not our tune.', 'Have you been at the port?'];
interface Turn { calls: { call: Call; start: number; answer: number; played: number; /** Whistle: how far you got. Boots: which are matched. */ got: number; hits: (null | 'good')[]; stray: { at: number; y: number }[]; failed: boolean }[]; end: number; verdict: null | 'good' | 'bad' }

export function guardRoom(c: Ctx): Room {
  const { host, heist, bits } = c, d = host.difficulty, rounds = makeRounds(host.rng, d), win = bootWindow(d), bpm = byLevel(d, 84, 92, 104);
  let at = 0, tries = 0, next = 8, turn: Turn | null = null, near = 0, mood = 0, cheeks = 0, stamp = 0, speech = { text: 'Halt! ...Frank?', t: 0 }, pose: Pose = POSES.crouch, away = 0, walk = 0, over = false, puff = 0, fooled = 0;
  void host.audio.preload(['kit:acoustic', 'kit:lofi', 'fx:door-creak']);
  host.setAxes([]); host.setButtons({ B: 'Hear again' });
  const pads = (range: number, whistle: boolean, boots: boolean, hot: number[] = []) => {
    const out: Record<number, PadLook> = {};
    for (const n of [0, 1, 2, 3]) out[n] = { label: n % 2 ? 'Right boot' : 'Left boot', emoji: '👢', color: NOIR.gold, sound: { type: 'sound', instrumentId: 'kit:acoustic', note: n % 2 ? 43 : 41 }, off: !boots, glow: hot.includes(n) };
    for (let i = 0; i < range; i++) Object.assign(out, Object.fromEntries([key(4 + i, TINT[i], i === 0 ? 'Low' : i === range - 1 ? 'High' : '♪', { emoji: '😗', sound: { type: 'note', instrumentId: 'synth:whistle', note: WHISTLE[i] }, off: !whistle, glow: hot.includes(4 + i), volume: 0.8 })]));
    host.setPads(out);
  };
  pads(4, true, true); host.music.play(watch(bpm)); host.music.level('brush', 0);
  host.prompt('He stamps a rhythm. Stamp it back when it is your turn.', { pads: [0, 1] });

  const begin = (beat: number) => {
    let t = beat; const r = rounds[at], calls: Turn['calls'] = r.calls.map((call) => { const start = t; t += 4; return { call, start, answer: 0, played: 0, got: 0, hits: call.notes.map(() => null), stray: [], failed: false }; });
    // Whistles get a spare bar: the tune matters, not the hurry.
    for (const x of calls) { x.answer = t; t += x.call.kind === 'whistle' ? (calls.length > 1 ? 4 : 8) : 4; }
    turn = { calls, end: t, verdict: null };
    if (at === 1 && !tries) host.prompt('Now a whistle. Copy the tune, any speed you like.', { pads: [4, 5, 6, 7] }); else if (at > 2 && r.calls.length > 1 && r.calls.length !== rounds[at - 1].calls.length && !tries) host.prompt('First the whistle, then the boots.'); else if (at > 1) host.prompt(null);
    host.hud({ goal: 'Call ' + (at + 1) + ' of ' + rounds.length, progress: at / rounds.length });
  };
  const judge = () => {
    if (!turn || turn.verdict) return;
    const ok = turn.calls.every((x) => !x.failed && (x.call.kind === 'whistle' ? x.got >= x.call.notes.length : x.hits.filter(Boolean).length >= x.call.notes.length - (d === 'chill' ? 1 : 0) && x.stray.length <= byLevel(d, 3, 1, 0)));
    turn.verdict = ok ? 'good' : 'bad'; const a = c.area();
    if (ok) {
      if (!tries) fooled++; tries = 0; mood = 1; speech = { text: WHO[at % WHO.length], t: 0 }; at++; near = at / rounds.length;
      host.audio.chord('synth:vibraphone', [62, 65, 69, 72].map((n) => n + (at % 3) * 2), { gain: 0.6, strum: 0.06, duration: 0.5 }); host.caption('He chuckles');
      c.good(150, lerp(a.x + a.w * 0.2, a.x + a.w * 0.5, near), a.y + a.h * 0.45, ['Nice.', 'He bought it.', 'Frank would be proud.', 'Smooth.'][at % 4]);
      host.music.level('brush', Math.min(1.3, at * 0.35)); host.hud({ progress: near });
      if (at >= rounds.length) { over = true; host.prompt(null); host.caption('He salutes and strolls off'); if (fooled === rounds.length) host.achieve('frank'); host.after(2.6, () => c.open([{ label: 'First try', value: fooled + ' of ' + rounds.length }, { label: 'Best run', value: String(heist.best) }], 'Hum the call back in your head before you play.')); }
    } else {
      mood = -1; tries++; speech = { text: HUH[(at + tries) % HUH.length], t: 0 }; host.audio.play('synth:kazoo', { note: 50, gain: 0.35, duration: 0.3 }); host.caption('Hm? A suspicious grunt');
      c.slip((at === 0 ? 0.08 : 0.13) + Math.max(0, tries - 1) * 0.05, 'He frowns'); host.prompt(tries > 1 ? 'He calls again. Follow the glowing pads.' : 'He calls again. Listen once more.');
    }
    next = Math.ceil(host.music.beat / 4 + 0.35) * 4;
  };
  const active = (beat: number) => turn?.calls.find((x) => beat >= x.answer - 0.6 && beat < x.answer + (x.call.kind === 'whistle' && turn!.calls.length === 1 ? 8 : 4) - 0.3 && !(x.call.kind === 'whistle' && x.got >= x.call.notes.length)) ?? null;

  const garden = (g: G, w: number, h: number) => {
    const a = c.area(), y = a.y + a.h * 0.86; night(g, w, y, '#0a1026', '#3a4f8c');
    g.fillStyle = '#e8eeff'; for (let i = 0; i < 90; i++) { g.globalAlpha = 0.15 + ((i * 7) % 10) / 16; g.fillRect((i * 197.3) % w, ((i * 91.7) % 100) / 100 * y * 0.6, i % 9 ? 1.4 : 2.4, i % 9 ? 1.4 : 2.4); } g.globalAlpha = 1;
    moon(g, a.x + a.w * 0.36, a.y + a.h * 0.24, a.h * 0.075); skyline(g, 0, y - a.h * 0.1, w, a.h * 0.34, 77, '#1c2850', 0.18); skyline(g, 0, y, w, a.h * 0.26, 23, '#111a38', 0.24);
    // the bank: steps, columns, the side door
    const bx = a.x + a.w * 0.8, bw = w - bx; g.fillStyle = '#1b2342'; g.fillRect(bx, 0, bw, y); g.fillStyle = '#2a3560'; g.fillRect(bx, a.y + a.h * 0.16, bw, a.h * 0.03); g.fillRect(bx, y - a.h * 0.04, bw, a.h * 0.04);
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgb(180 200 255 / 0.05)'; g.fillRect(bx, a.y + a.h * (0.24 + i * 0.1), bw, 2); }
    const dw = a.h * 0.19, dh = a.h * 0.42, dx = bx + (a.phone ? a.w * 0.04 : a.w * 0.045); g.fillStyle = '#0c1124'; g.beginPath(); g.roundRect(dx - 8, y - dh - 8, dw + 16, dh + 8, [dw * 0.6, dw * 0.6, 0, 0]); g.fill(); g.fillStyle = '#4b2f18'; g.beginPath(); g.roundRect(dx, y - dh, dw, dh, [dw * 0.55, dw * 0.55, 0, 0]); g.fill(); g.strokeStyle = '#7a5026'; g.lineWidth = 2; g.beginPath(); g.moveTo(dx + dw / 2, y - dh); g.lineTo(dx + dw / 2, y); g.stroke(); rivet2(g, dx + dw * 0.4, y - dh * 0.45, a.h * 0.012);
    // cobbles
    const f = g.createLinearGradient(0, y, 0, h); f.addColorStop(0, '#2a3560'); f.addColorStop(0.3, '#161d38'); f.addColorStop(1, '#080b17'); g.fillStyle = f; g.fillRect(0, y, w, h - y); g.strokeStyle = 'rgb(160 185 245 / 0.08)'; for (let r = 0; r < 8; r++) { const yy = y + 6 + r * r * 3.2 + r * 7, step = 30 + r * 12; for (let x = (r % 2) * step * 0.5 - step; x < w; x += step) { g.beginPath(); g.ellipse(x + step / 2, yy, step * 0.46, 4 + r * 1.3, 0, 0, 7); g.stroke(); } }
    // cypresses and a wall lamp
    for (const [q, s] of [[0.03, 1], [0.12, 0.7], [0.57, 0.62], [0.72, 0.85]]) { const x = a.x + a.w * q, hh = a.h * 0.5 * s; g.fillStyle = '#0a1124'; g.beginPath(); g.moveTo(x, y - hh); g.bezierCurveTo(x + hh * 0.16, y - hh * 0.6, x + hh * 0.17, y - hh * 0.1, x + hh * 0.05, y); g.lineTo(x - hh * 0.05, y); g.bezierCurveTo(x - hh * 0.17, y - hh * 0.1, x - hh * 0.16, y - hh * 0.6, x, y - hh); g.fill(); }
  };
  const column = (g: G, x: number, y: number, hh: number, w: number) => { g.fillStyle = '#060814'; g.fillRect(x - w / 2, y - hh, w, hh); g.fillRect(x - w * 0.8, y - w * 0.4, w * 1.6, w * 0.4); g.fillRect(x - w * 0.8, y - hh, w * 1.6, w * 0.35); g.fillStyle = 'rgb(180 200 255 / 0.22)'; g.fillRect(x + w * 0.42, y - hh + w * 0.35, 2, hh - w * 0.75); g.fillStyle = 'rgb(232 176 74 / 0.2)'; };
  const press = (pad: number, ago: number) => {
    const beat = host.music.beatAgo(ago), x = active(beat); if (!turn || turn.verdict || !x) return;
    if (x.call.kind === 'whistle') {
      if (pad < 4) return;
      const step = pad - 4, want = x.call.notes[x.got].step, a = c.area();
      if (step === want) { x.got++; bits.burst(a.x + a.w * lerp(0.17, 0.5, near), a.y + a.h * 0.5, 6, { color: TINT[step], speed: 120, size: 4, life: 0.8, gravity: -60 }); if (x.got === x.call.notes.length && turn.calls.length === 1) host.after(0.35, judge); }
      else { x.stray.push({ at: x.got, y: step }); if (x.stray.length > byLevel(d, 2, 1, 0)) { x.failed = true; host.after(0.3, judge); } }
      return;
    }
    if (pad > 3) return;
    const free = x.call.notes.map((n, i) => ({ i, e: host.music.error(ago, x.answer + n.at) })).filter((q) => !x.hits[q.i]).sort((p, q) => Math.abs(p.e) - Math.abs(q.e))[0];
    puff = 1;
    if (free && Math.abs(free.e) <= win) x.hits[free.i] = 'good'; else x.stray.push({ at: beat - x.answer, y: 0 });
  };
  return {
    par: byLevel(d, 110, 115, 125),
    pad(hit) { press(hit.pad, hit.ago); },
    button(id, down) { if (id === 'B' && down && turn && !turn.verdict && host.music.beat > turn.calls[0].start + 4) { host.caption('Sorry, what was that?'); turn = null; next = Math.ceil(host.music.beat / 4 + 0.15) * 4; heist.score = Math.max(0, heist.score - 20); } },
    frame(g, dt) {
      const a = c.area(), beat = host.music.beat, { w, h } = host.size, t = host.time, y = a.y + a.h * 0.86, tall = a.h * (a.phone ? 0.42 : 0.4);
      if (dt && !over) {
        if (!turn && beat >= next - 0.5) begin(next);
        if (turn) {
          const now = active(beat), r = rounds[Math.min(at, rounds.length - 1)];
          for (const x of turn.calls) while (x.played < x.call.notes.length && beat > x.start + x.call.notes[x.played].at - 0.35) {
            const n = x.call.notes[x.played++], time = host.music.timeOf(x.start + n.at), wait = Math.max(0, ((x.start + n.at - beat) * 60) / host.music.bpm);
            if (x.call.kind === 'whistle') { host.audio.play('synth:whistle', { note: WHISTLE[n.step], gain: 0.75, velocity: 0.85, duration: 0.3, pan: 0.3, reverb: 0.25, time }); host.after(wait, () => { cheeks = 1; }); if (x.played === 1) host.caption('He whistles a tune'); }
            else { host.audio.play('kit:acoustic', { note: x.played % 2 ? 41 : 43, gain: 0.85, velocity: 0.9, pan: 0.3, time }); host.after(wait, () => { stamp = 1; walk += 0.5; }); if (x.played === 1) host.caption('He stamps his boots'); }
          }
          if (!turn.verdict) { const show = d === 'chill' || tries > 1; let hot: number[] = []; if (show && now) { if (now.call.kind === 'whistle') hot = [4 + now.call.notes[now.got].step]; else { const n = now.call.notes.findIndex((q, i) => !now.hits[i] && beat < now.answer + q.at + 0.2); if (n >= 0 && beat > now.answer + now.call.notes[n].at - 0.22) hot = [n % 2]; } } const kinds = r.calls.map((q) => q.kind); pads(r.range, kinds.includes('whistle'), kinds.includes('boots'), hot); host.hud({ goal: now ? (now.call.kind === 'whistle' ? 'Your turn: whistle' : 'Your turn: boots') : 'Listen' }); if (beat > turn.end - 0.15 || turn.calls.some((x) => x.failed)) judge(); }
          else if (beat > next - 0.6) turn = null;
        }
      }
      cheeks = Math.max(0, cheeks - dt * 2.6); stamp = Math.max(0, stamp - dt * 4); puff = Math.max(0, puff - dt * 4); mood = damp(mood, 0, 0.6, dt); speech.t += dt; if (over) away += dt;
      g.drawImage(c.layer('yard' + [a.x, a.y, a.w, a.h].map(Math.round).join(), w, h, (k) => garden(k, w, h)), 0, 0, w, h);
      // slow clouds across the moon
      g.fillStyle = 'rgb(20 28 60 / 0.35)'; for (let i = 0; i < 3; i++) { const x = ((t * (6 + i * 3) + i * 420) % (w + 500)) - 250, yy = a.y + a.h * (0.16 + i * 0.09); g.beginPath(); g.ellipse(x, yy, 170, 13, 0, 0, 7); g.ellipse(x + 60, yy - 9, 90, 13, 0, 0, 7); g.fill(); }
      const gx = a.x + a.w * 0.66 - (over ? Math.min(1, away / 2.4) * a.w * 0.5 : 0), step = near * 0.34, tx = a.x + a.w * (0.13 + step) + (over ? clamp((away - 1.1) / 1.4) * a.w * 0.6 : 0), run = over && away > 1.1;
      g.globalCompositeOperation = 'lighter'; glow(g, gx - 40, y - tall * 0.3, a.h * 0.55, NOIR.gold, 0.3); g.globalCompositeOperation = 'source-over';
      const lit = g.createRadialGradient(gx - 30, y + 14, 4, gx - 30, y + 14, a.w * 0.24); lit.addColorStop(0, 'rgb(232 176 74 / 0.36)'); lit.addColorStop(1, 'rgb(232 176 74 / 0)'); g.save(); g.scale(1, 0.22); g.translate(0, (y + 14) / 0.22 - (y + 14)); g.fillStyle = lit; g.fillRect(gx - a.w * 0.3, y + 14 - a.w * 0.3, a.w * 0.6, a.w * 0.6); g.restore();
      for (const q of [0.13, 0.25, 0.37, 0.49]) if (!run) column(g, a.x + a.w * q + tall * 0.1, y - 4, a.h * 0.6, tall * 0.13);
      if (stamp > 0.02) { g.strokeStyle = alpha(NOIR.pale, stamp * 0.7); g.lineWidth = 3 * stamp; for (const k of [1, 1.6]) { g.beginPath(); g.ellipse(gx, y + 8, tall * 0.3 * k * (1.5 - stamp), tall * 0.05 * k * (1.5 - stamp), 0, 0, 7); g.stroke(); } }
      const listening = active(beat) !== null;
      guard(g, gx, y + 8 + (over && away > 0.5 ? 14 : 0), tall * 1.06, { t, face: -1, walk: over && away > 0.5 ? t * 1.1 : walk, stride: over && away > 0.5 ? 0.9 : stamp, whistle: over && away > 0.5 ? 0.6 + 0.4 * Math.sin(t * 5) : cheeks, mood, look: listening ? -0.6 : 0.4 });
      pose = mixPose(pose, run ? runPose(t * 2.6) : puff > 0.3 ? POSES.freeze : listening ? POSES.hold : POSES.crouch, 1 - Math.exp(-12 * dt));
      thief(g, tx, y + 6, tall * 0.94, { pose, t, wind: run ? 0.9 : 0.12, rim: mood < -0.3 ? NOIR.hot : NOIR.moon });
      if (!run) for (const q of [0.07]) column(g, a.x + a.w * q, y + a.h * 0.1, a.h * 0.95, tall * 0.17);
      // what he says
      const words = speech.t < 2.6 ? speech.text : null;
      if (words) { const size = a.phone ? 14 : 20; g.font = '600 ' + size + 'px ' + FONT; const ww = g.measureText(words).width + size * 1.6, bx = clamp(gx - ww * 0.4, a.x + 6, a.x + a.w - ww - 6), by = y - tall * 1.5; g.fillStyle = '#f4efe2'; g.beginPath(); g.roundRect(bx, by, ww, size * 2.1, size); g.fill(); g.beginPath(); g.moveTo(gx - 12, by + size * 1.9); g.lineTo(gx - 2, by + size * 3); g.lineTo(gx + 8, by + size * 1.9); g.fill(); g.fillStyle = '#20150c'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(words, bx + size * 0.8, by + size * 1.07); }
      // the call and your answer, on a ribbon of breath
      if (turn && !over) {
        const now = turn.calls.find((x) => beat < x.start + 4) ?? active(beat) ?? turn.calls[turn.calls.length - 1], mine = beat >= now.answer - 0.6, kind = now.call.kind, range = rounds[Math.min(at, rounds.length - 1)].range, marks: Mark[] = [], tw = Math.min(a.w * (a.phone ? 0.94 : 0.6), 640), th = a.phone ? 62 : 104;
        const yy = (s: number) => (kind === 'boots' ? 0.4 : range > 1 ? s / (range - 1) : 0.5), color = (s: number) => (kind === 'boots' ? NOIR.gold : TINT[s]), shape = kind === 'boots' ? 'boot' as const : 'dot' as const;
        now.call.notes.forEach((n, i) => { const x = (n.at + 0.5) / 4, age = beat - now.start - n.at; if (age < 0) return; const show = !mine ? 1 : d === 'chill' ? 0.4 : 0; marks.push({ x, y: yy(n.step), color: NOIR.moon, a: show, shape, big: age < 0.3 ? 1.5 : 1.05 }); if (mine && (kind === 'whistle' ? i < now.got : now.hits[i])) marks.push({ x, y: yy(n.step), color: color(n.step), a: 1, shape, big: 1.25 }); });
        for (const s of now.stray) marks.push({ x: kind === 'boots' ? clamp((s.at + 0.5) / 4, 0.02, 0.98) : ((now.call.notes[s.at]?.at ?? 0) + 0.5) / 4, y: yy(s.y), color: NOIR.hot, a: 0.9, shape: 'cross' });
        tape(g, a.cx - tw / 2, a.y + (a.phone ? 32 : a.h * 0.075), tw, th, 4, kind === 'whistle' && mine ? null : beat - (mine ? now.answer : now.start), marks, mine ? NOIR.gold : '#8fb7ff', mine ? (kind === 'boots' ? 'You: boots' : 'You: whistle') : kind === 'boots' ? 'He stamps' : 'He whistles');
      }
      if (over && away < 1.4) label(g, 'Good night, Frank!', gx, y - tall * 1.35, a.phone ? 18 : 28, { font: FONT, color: NOIR.pale });
    },
    peek: () => { const beat = host.music.beat, now = active(beat); return { round: at, of: rounds.length, win, over, answering: !!now && !turn?.verdict, kind: now?.call.kind ?? null, got: now?.got ?? 0, answer: now?.answer ?? 0, notes: now?.call.notes ?? [], verdict: turn?.verdict ?? null }; },
  };
}
const rivet2 = (g: G, x: number, y: number, r: number) => { g.fillStyle = NOIR.gold; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
