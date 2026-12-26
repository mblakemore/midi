/** Room five. Dial, strings and whistle code on one door, and an alarm that must be answered. */
import { alpha, clamp, damp, ease, glow, label } from '../../kit/draw';
import type { PadLook } from '../../types';
import { beam, dial, NOIR, POSES, thief } from './figures';
import { bootWindow, byLevel, clickAt, helpfulSwap, makeBigOne, NOTCHES, notchAt, tolerance } from './logic';
import { climax, WHISTLE } from './music';
import { DialVoice } from './combination';
import { HUES, Strings } from './harp';
import { key, plate, rivet, tape, UI, type Area, type Ctx, type Mark, type Room } from './scene';

type G = CanvasRenderingContext2D;
const CRYSTAL = ['#5f8dff', '#3ddc97', '#ffd23f', '#ff7a59'];

export function bigOne(c: Ctx): Room {
  const { host, heist, bits, shake } = c, d = host.difficulty, job = makeBigOne(host.rng, d), tol = tolerance(d), win = bootWindow(d) + 0.02, bpm = byLevel(d, 92, 100, 112);
  const voice = new DialVoice(c, 1.15), hues = [...HUES].sort(() => host.rng() - 0.5);
  let strings = new Strings(c, job.harps[0].strings, hues), harpAt = 0, codeAt = 0, tumbler = 0, notch = notchAt(0.5), angle = 0, code = 0, codePlaying = -1, sincePlay = 0, alarm = 0.12, round = 0, next = 12, call: { start: number; notes: number[]; played: number; hits: (null | 'good')[]; stray: number[]; done: boolean } | null = null, pulse = 0, done = false, answered = 0, missed = 0, lastTouch = 0, hint: [number, number] | null = null, setAt = -9;
  let codeWave: { t: number; step: number }[] = [];
  const doneAt = { dial: -1, code: -1, harp: -1 }, crystal = [0, 0, 0, 0], locks = () => Number(doneAt.dial >= 0) + Number(doneAt.code >= 0) + Number(doneAt.harp >= 0), wheel = [0, 0, 0];
  void host.audio.preload(['kit:909', 'kit:808', 'kit:acoustic', 'kit:industrial', 'fx:door-creak', 'fx:impact', 'fx:siren']);
  host.setAxes([{ id: 'K1', label: 'Turn the dial', initial: 0.5 }]); host.setButtons({ A: 'Set dial', B: 'Hear code' });
  host.music.play(climax(bpm)); for (const p of ['drums', 'brass', 'strings']) host.music.level(p, 0); host.music.level('bass', 0.5);
  host.prompt('Three locks, any order. Start with the dial or press Hear code.', { pads: [12, 13], axes: ['K1'] });

  const pads = () => {
    const out: Record<number, PadLook> = {}, answering = inAnswer();
    for (const n of [0, 1, 2, 3]) out[n] = { label: 'Silence', emoji: '🔕', color: NOIR.red, glow: answering, off: !call, sound: { type: 'sound', instrumentId: 'kit:acoustic', note: n % 2 ? 43 : 41 } };
    if (doneAt.code < 0) for (let i = 0; i < 4; i++) out[4 + i] = { label: i === 0 ? 'Low' : i === 3 ? 'High' : '♪', emoji: '💠', color: CRYSTAL[i], sound: { type: 'note', instrumentId: 'synth:whistle', note: WHISTLE[i] }, volume: 0.8 };
    if (doneAt.harp < 0) strings.list.forEach((s, i) => { out[8 + i] = { label: 'String ' + (i + 1), emoji: '〰️', color: s.hue, glow: strings.picked.includes(i) || !!hint?.includes(i), sound: { type: 'note', instrumentId: 'synth:koto', note: s.note }, volume: 0.9 }; });
    if (doneAt.dial < 0) Object.assign(out, Object.fromEntries([key(12, NOIR.gold, 'Set dial', { emoji: '🔒' })]));
    if (doneAt.code < 0) Object.assign(out, Object.fromEntries([key(13, '#6f8fd8', 'Hear code', { emoji: '👂' })]));
    if (doneAt.harp < 0) { out[14] = { label: 'Swap', emoji: '🔁', color: NOIR.gold, off: strings.picked.length < 2, glow: strings.picked.length === 2 }; out[15] = { label: 'Strum', emoji: '🎶', color: '#6f8fd8' }; }
    host.setPads(out);
  };
  const inAnswer = () => { const b = host.music.beat; return !!call && !call.done && b >= call.start + 3.5 && b < call.start + 8; };
  pads();
  const goal = () => host.hud({ goal: locks() + ' of 3 locks open', progress: (tumbler / job.dial.length + (doneAt.code >= 0 ? 1 : codeAt / 2) + (doneAt.harp >= 0 ? 1 : harpAt / 2)) / 3 });
  goal();
  const unlock = (which: keyof typeof doneAt, x: number, y: number) => {
    if (doneAt[which] >= 0 || done) return;
    doneAt[which] = host.time; const n = locks(); host.audio.play('kit:industrial', { note: 36, gain: 0.7 }); host.audio.play('fx:impact', { gain: 0.35 }); host.audio.chord('synth:vibraphone', [50, 57, 62, 65, 69].map((v) => v + n), { gain: 0.9, strum: 0.04, duration: 1.2 }); shake.add(0.6);
    bits.burst(x, y, 40, { color: NOIR.pale, speed: 320, gravity: 380, size: 4, shape: 'spark' }); c.good(400, x, y, n === 3 ? 'Open.' : n === 2 ? 'One to go.' : 'One down.'); host.caption('A great bolt slides back');
    host.music.level('drums', 1); host.music.level('bass', 1); host.music.level('brass', n > 1 ? 1 : 0); host.music.level('strings', n > 1 ? 1 : 0.6); hint = null; pads(); goal(); alarm = Math.max(0, alarm - 0.15);
    if (n === 3) { done = true; call = null; host.prompt(null); host.after(1, () => c.open([{ label: 'Alarms silenced', value: answered + ' of ' + (answered + missed) }, { label: 'Time', value: Math.round(heist.time) + ' s' }], 'Answer the alarm first. The locks can wait, it cannot.')); }
    else host.prompt(doneAt.dial < 0 ? 'Now the dial: climb to the ring, then Set.' : doneAt.code < 0 ? 'Now the code: listen, then play it.' : 'Now the strings: low on the left.', doneAt.dial < 0 ? { axes: ['K1'], pads: [12] } : { pads: doneAt.code < 0 ? [13, 4, 5, 6, 7] : [8, 9, 10, 11] });
  };
  const spots = (a: Area) => { const r = Math.min(a.w * (a.phone ? 0.148 : 0.124), a.h * (a.phone ? 0.23 : 0.2)), y = a.cy + a.h * (a.phone ? 0.03 : 0.0); return { r, dial: { x: a.cx - r * (a.phone ? 2.05 : 2.35), y }, code: { x: a.cx, y: y - r * (a.phone ? 0 : 0.25) }, harp: { x: a.cx + r * (a.phone ? 2.05 : 2.35), y } }; };
  const setDial = () => {
    if (doneAt.dial >= 0 || done || host.time - setAt < 0.25) return; setAt = host.time; const p = spots(c.area()), t = job.dial[tumbler];
    if (Math.abs(notch - t.target) <= tol) { tumbler++; host.audio.play('kit:industrial', { note: 36, gain: 0.5 }); host.caption('Clack. A tumbler drops'); c.good(150, p.dial.x, p.dial.y - p.r, 'Click.'); if (tumbler >= job.dial.length) unlock('dial', p.dial.x, p.dial.y); else { const w = job.dial[tumbler]; host.prompt(w.kind === 'deep' ? 'Next tumbler: this one sinks.' : 'Next tumbler: only the pitch climbs.', { axes: ['K1'] }); voice.gate = null; goal(); } }
    else { host.audio.play('kit:industrial', { note: 38, gain: 0.5 }); host.caption('Clang! Metal on metal'); c.slip(0.14, 'Not there'); }
  };
  const playCode = () => { if (doneAt.code >= 0 || codePlaying >= 0) return; codePlaying = 0; sincePlay = 0; host.caption('Four crystals hum a code'); code = 0; goal(); };
  const doSwap = () => {
    if (doneAt.harp >= 0 || strings.sorted) return; if (strings.picked.length < 2) { host.prompt('Hit two strings first. Then Swap.', { pads: [8, 9, 10, 11] }); return; }
    strings.swap(); hint = null; host.audio.play('kit:acoustic', { note: 37, gain: 0.35 }); const over = strings.swaps - job.harps[harpAt].par; if (over > byLevel(d, 5, 2, 1)) c.slip(0.09, 'It creaks'); pads();
    if (strings.sorted) { const p = spots(c.area()); strings.strum(0.08); strings.gold = 1; if (harpAt === 1) host.after(0.4, () => unlock('harp', p.harp.x, p.harp.y)); else { harpAt = 1; c.good(150, p.harp.x, p.harp.y - p.r, 'Half way.'); goal(); host.after(0.9, () => { strings = new Strings(c, job.harps[1].strings, hues.slice(4)); pads(); strings.strum(0.12); host.prompt('Four more strings.', { pads: [8, 9, 10, 11] }); }); } }
  };
  const face = (g: G, w: number, h: number, a: Area) => {
    plate(g, 0, 0, w, h, 0.42); const s = spots(a), r = s.r, y = a.cy; const R = Math.min(a.h * 0.56, a.w * 0.5);
    for (let i = 0; i < 9; i++) for (let k = 0; k < 7; k++) rivet(g, (i / 8) * w, (k / 6) * h, 4);
    g.fillStyle = 'rgb(0 0 0 / 0.6)'; g.beginPath(); g.ellipse(a.cx + 8, y + 14, r * 3.95, R * 1.02, 0, 0, 7); g.fill();
    const f = g.createLinearGradient(a.cx - r * 3.8, y - R, a.cx + r * 3.8, y + R); f.addColorStop(0, '#8a9ac4'); f.addColorStop(0.3, '#34406499'); f.addColorStop(0.31, '#344064'); f.addColorStop(0.7, '#151b2f'); f.addColorStop(1, '#56648b'); g.fillStyle = f; g.beginPath(); g.ellipse(a.cx, y, r * 3.85, R, 0, 0, 7); g.fill();
    g.strokeStyle = NOIR.brass; g.lineWidth = r * 0.07; g.beginPath(); g.ellipse(a.cx, y, r * 3.62, R * 0.93, 0, 0, 7); g.stroke(); g.fillStyle = '#10152a'; g.beginPath(); g.ellipse(a.cx, y, r * 3.52, R * 0.9, 0, 0, 7); g.fill();
    for (let i = 0; i < 36; i++) { const q = (i / 36) * Math.PI * 2; rivet(g, a.cx + Math.cos(q) * r * 3.73, y + Math.sin(q) * R * 0.965, Math.max(2.5, r * 0.035)); }
    if (!a.phone) { g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 ' + r * 0.2 + 'px Georgia, serif'; const word = 'MERIDIAN BANK   1911'; for (let i = 0; i < word.length; i++) { const q = Math.PI / 2 - (i - (word.length - 1) / 2) * 0.052, x = a.cx + Math.cos(q) * r * 3.05, yy = y + Math.sin(q) * R * 0.76; g.save(); g.translate(x, yy); g.rotate((q - Math.PI / 2) * 0.8); g.fillStyle = 'rgb(0 0 0 / 0.7)'; g.fillText(word[i], 1.5, 2); g.fillStyle = '#b98a43'; g.fillText(word[i], 0, 0); g.restore(); } g.strokeStyle = 'rgb(232 176 74 / 0.35)'; g.lineWidth = 2; for (const k of [0.5, 0.56]) { g.beginPath(); g.ellipse(a.cx, y, r * 3.3, R * k * 1.6, 0, Math.PI * 0.2, Math.PI * 0.8); g.stroke(); } }
    for (const [p, q] of [[s.dial, s.code], [s.code, s.harp]]) { g.strokeStyle = '#2a3454'; g.lineWidth = r * 0.34; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); g.strokeStyle = 'rgb(190 210 255 / 0.14)'; g.lineWidth = 2; g.beginPath(); g.moveTo(p.x, p.y - r * 0.16); g.lineTo(q.x, q.y - r * 0.16); g.stroke(); }
    for (const p of [s.dial, s.code, s.harp]) { g.fillStyle = '#070a16'; g.beginPath(); g.arc(p.x, p.y, r * 1.2, 0, 7); g.fill(); g.strokeStyle = '#3c486b'; g.lineWidth = r * 0.04; g.stroke(); }
  };
  return {
    par: byLevel(d, 160, 150, 165),
    axis(id, v) {
      if (id !== 'K1' || done || doneAt.dial >= 0) return; const n = notchAt(v); if (n === notch) return; notch = n; lastTouch = host.time; voice.click(clickAt(job.dial[tumbler], n, tol));
      if (voice.gate === 'true' && tumbler === 0) host.prompt('It rings. Set the dial.', { pads: [12], button: 'A' });
    },
    pad(hit) {
      if (done) return; lastTouch = host.time; const { pad } = hit, a = c.area(), p = spots(a);
      if (pad < 4) {
        if (!call || call.done || host.music.beatAgo(hit.ago) < call.start + 3.4) return;
        const free = call.notes.map((n, i) => ({ i, e: host.music.error(hit.ago, call!.start + 4 + n) })).filter((q) => !call!.hits[q.i]).sort((x, y) => Math.abs(x.e) - Math.abs(y.e))[0];
        if (free && Math.abs(free.e) <= win) { call.hits[free.i] = 'good'; pulse = 1; } else call.stray.push(host.music.beatAgo(hit.ago) - call.start - 4);
      } else if (pad < 8 && doneAt.code < 0) {
        const step = pad - 4; crystal[step] = 1; if (codePlaying >= 0) codePlaying = -1;
        if (step === job.codes[codeAt][code]) { code++; if (code >= job.codes[codeAt].length) { if (codeAt === 1) unlock('code', p.code.x, p.code.y); else { codeAt = 1; code = 0; c.good(150, p.code.x, p.code.y - p.r, 'Half way.'); host.audio.chord('synth:vibraphone', [62, 69, 74], { gain: 0.7, strum: 0.05, duration: 0.8 }); host.after(0.9, playCode); host.prompt('A second code, one note longer.', { pads: [13, 4, 5, 6, 7] }); } } goal(); }
        else { const again = code > 0; code = step === job.codes[codeAt][0] ? 1 : 0; goal(); if (again) { host.caption('The crystals go dark'); c.slip(0.09, 'Wrong note'); } }
      } else if (pad < 12 && doneAt.harp < 0) { strings.pick(pad - 8); pads(); }
      else if (pad === 12) setDial(); else if (pad === 13) playCode(); else if (pad === 14) doSwap(); else if (pad === 15 && doneAt.harp < 0) strings.strum(0.16);
    },
    button(id, down) { if (down) { lastTouch = host.time; if (id === 'A') setDial(); else playCode(); } },
    frame(g, dt) {
      const a = c.area(), { w, h } = host.size, t = host.time, beat = host.music.beat, p = spots(a), r = p.r;
      if (dt && !done) {
        alarm += dt * byLevel(d, 0.004, 0.009, 0.013); sincePlay += dt;
        if (codePlaying >= 0 && sincePlay > codePlaying * 0.42) { const s = job.codes[codeAt][codePlaying]; if (s === undefined) codePlaying = -1; else { host.audio.play('synth:whistle', { note: WHISTLE[s], gain: 0.85, duration: 0.32, velocity: 0.9 }); crystal.forEach((_, i) => { crystal[i] = i === s && d === 'chill' ? 1 : crystal[i]; }); codeWave.push({ t: 0, step: s }); codePlaying++; } }
        if (!call && beat >= next - 0.5) { call = { start: next, notes: job.alarms[round % job.alarms.length], played: 0, hits: [], stray: [], done: false }; call.hits = call.notes.map(() => null); round++; host.caption('The alarm knocks a rhythm'); if (round <= 2) host.prompt('Alarm! Tap its rhythm back on the red pads.', { pads: [0, 1, 2, 3] }); pads(); }
        if (call) {
          while (call.played < call.notes.length && beat > call.start + call.notes[call.played] - 0.35) { const at = call.start + call.notes[call.played++], time = host.music.timeOf(at); host.audio.play('kit:industrial', { note: 40, gain: 0.42, time }); host.audio.play('synth:brass', { note: 50, gain: 0.5, duration: 0.14, time }); host.after(Math.max(0, ((at - beat) * 60) / host.music.bpm), () => { pulse = 1; }); }
          if (!call.done && beat > call.start + 8 - 0.1) {
            call.done = true; const got = call.hits.filter(Boolean).length, ok = got >= call.notes.length - byLevel(d, 1, 1, 0) && call.stray.length <= 1;
            if (ok) { answered++; alarm = Math.max(0, alarm - 0.3); c.good(120, a.cx, a.y + a.h * 0.32, ['Hush.', 'Back to sleep.', 'Shhh.'][answered % 3]); host.caption('The alarm settles'); } else { missed++; alarm += 0.12; c.slip(byLevel(d, 0.06, 0.1, 0.14), 'It grows louder'); host.caption('The alarm grows louder'); }
            if (round <= 2) host.prompt(null); next = call.start + byLevel(d, 28, 20, 16); call = null; pads();
          } else pads();
        }
        if (alarm >= 1) { alarm = 0.55; host.audio.play('fx:siren', { gain: 0.4 }); c.slip(0.3, 'The sirens stir'); }
        if (!hint && doneAt.harp < 0 && doneAt.dial >= 0 && doneAt.code >= 0 && t - lastTouch > byLevel(d, 6, 16, 999)) { hint = helpfulSwap(strings.notes); pads(); }
      }
      voice.update(dt); strings.update(dt); strings.gold = doneAt.harp >= 0 ? 1 : strings.gold; pulse = Math.max(0, pulse - dt * 3.4); crystal.forEach((v, i) => { crystal[i] = Math.max(0, v - dt * 1.8); }); for (const q of codeWave) q.t += dt; codeWave = codeWave.filter((q) => q.t < 0.8); angle = damp(angle, -(notch / NOTCHES) * Math.PI * 2, 22, dt);
      g.drawImage(c.layer('big' + [a.x, a.y, a.w, a.h].map(Math.round).join(), w, h, (k) => face(k, w, h, a)), 0, 0, w, h);
      // three great bolts between the locks
      [doneAt.dial, doneAt.code, doneAt.harp].forEach((v, i) => { wheel[i] = damp(wheel[i], v >= 0 ? 1 : 0, 5, dt); });
      [p.dial, p.code, p.harp].forEach((q, i) => { if (wheel[i] > 0.01) { g.save(); g.globalCompositeOperation = 'lighter'; glow(g, q.x, q.y, r * 2, NOIR.gold, wheel[i] * 0.55); g.restore(); } g.strokeStyle = wheel[i] > 0.5 ? NOIR.gold : '#56648b'; g.lineWidth = r * 0.05; if (wheel[i] > 0.01) { g.beginPath(); g.arc(q.x, q.y, r * 1.2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * wheel[i]); g.stroke(); } });
      dial(g, p.dial.x, p.dial.y, r * 0.9, angle, { shine: t * 0.12 + angle * 0.2 }); g.fillStyle = NOIR.red; g.beginPath(); g.moveTo(p.dial.x, p.dial.y - r * 0.78); g.lineTo(p.dial.x - r * 0.07, p.dial.y - r * 0.97); g.lineTo(p.dial.x + r * 0.07, p.dial.y - r * 0.97); g.fill();
      if (doneAt.dial < 0) voice.draw(g, p.dial.x, p.dial.y, r * 0.92);
      // crystals: heights are pitches
      const cw = r * 1.7, lit = doneAt.code >= 0;
      for (let i = 0; i < 4; i++) { const x = p.code.x + (i - 1.5) * cw * 0.25, y = p.code.y + r * 0.28 - i * r * 0.17, s = r * 0.17, on = Math.max(crystal[i], lit ? 0.8 : 0.12); g.globalCompositeOperation = 'lighter'; glow(g, x, y, s * 4, CRYSTAL[i], on * 0.8); g.globalCompositeOperation = 'source-over'; g.fillStyle = alpha(CRYSTAL[i], 0.3 + on * 0.7); g.beginPath(); g.moveTo(x, y - s * 1.9); g.lineTo(x + s * 0.8, y - s * 0.3); g.lineTo(x, y + s * 1.6); g.lineTo(x - s * 0.8, y - s * 0.3); g.fill(); g.fillStyle = alpha('#ffffff', 0.3 + on * 0.4); g.beginPath(); g.moveTo(x, y - s * 1.9); g.lineTo(x, y + s * 1.6); g.lineTo(x - s * 0.8, y - s * 0.3); g.fill(); }
      const want = job.codes[codeAt].length; for (let i = 0; i < want; i++) { const x = p.code.x + (i - (want - 1) / 2) * r * 0.22, y = p.code.y + r * 0.88; g.fillStyle = i < code || lit ? NOIR.pale : '#26304f'; g.beginPath(); g.arc(x, y, r * 0.055, 0, 7); g.fill(); }
      for (const q of codeWave) { const y = p.code.y + r * 0.35 - q.step * r * 0.28; g.strokeStyle = alpha(NOIR.moon, 1 - q.t / 0.8); g.lineWidth = r * 0.045; g.beginPath(); g.moveTo(p.code.x - r * (0.3 + q.t * 0.9), y); g.lineTo(p.code.x + r * (0.3 + q.t * 0.9), y); g.stroke(); }
      strings.draw(g, p.harp.x - r * 0.8, p.harp.y - r * 0.66, r * 1.6, r * 1.32, true, 1);
      if (!a.phone) { g.font = '700 16px ' + UI; g.textAlign = 'center'; for (const [q, s, v] of [[p.dial, 'Dial ' + Math.min(tumbler + 1, job.dial.length) + ' of ' + job.dial.length, doneAt.dial], [p.code, 'Code ' + (codeAt + 1) + ' of 2', doneAt.code], [p.harp, 'Strings ' + (harpAt + 1) + ' of 2', doneAt.harp]] as [typeof p.dial, string, number][]) { g.fillStyle = v >= 0 ? NOIR.gold : '#9fb0dc'; g.fillText(v >= 0 ? 'Open' : s, q.x, q.y + r * 1.42); } }
      // the alarm: red light creeps in from the edges
      const near = clamp(alarm), beatPulse = host.calm ? 0.6 : 0.6 + 0.4 * Math.max(0, 1 - (beat % 1) * 2), R = Math.max(w, h) * lerpR(near); const f = g.createRadialGradient(a.cx, a.cy, R * 0.62, a.cx, a.cy, R); f.addColorStop(0, alpha(NOIR.red, 0)); f.addColorStop(1, alpha(NOIR.red, (0.25 + near * 0.55) * beatPulse + pulse * 0.12)); g.fillStyle = f; g.fillRect(0, 0, w, h);
      if (near > 0.45) for (let i = 0; i < 3; i++) { const q = t * (host.calm ? 0.1 : 0.4) + i * 2.1; beam(g, a.x, a.y + a.h * (0.5 + 0.5 * Math.sin(q)), a.x + a.w, a.y + a.h * (0.5 + 0.5 * Math.cos(q * 1.3)), NOIR.red, (near - 0.45) * 0.9, 2); }
      if (!a.phone) thief(g, a.x + a.w * 0.075, a.y + a.h + 82, a.h * 0.42, { pose: pulse > 0.5 ? POSES.freeze : POSES.hold, t, wind: 0.15 + near * 0.3, rim: near > 0.6 ? NOIR.hot : NOIR.moon });
      // the rhythm to answer
      const tw = Math.min(a.w * (a.phone ? 0.94 : 0.5), 560), th = a.phone ? 50 : 82, x = a.cx - tw / 2, y = a.phone ? a.y + 32 : a.y + a.h * 0.045;
      if (call) { const q = call, mine = beat >= q.start + 3.5, marks: Mark[] = q.notes.flatMap((n, i): Mark[] => { const age = beat - q.start - n; if (age < 0) return []; const m: Mark[] = [{ x: (n + 0.5) / 4, y: 0.5, color: NOIR.moon, a: !mine ? 1 : d === 'chill' ? 0.45 : 0, big: age < 0.3 ? 1.5 : 1.1, shape: 'boot' }]; if (q.hits[i]) m.push({ x: (n + 0.5) / 4, y: 0.5, color: NOIR.gold, a: 1, big: 1.3, shape: 'boot' }); return m; }); for (const s of q.stray) marks.push({ x: clamp((s + 0.5) / 4, 0.02, 0.98), y: 0.5, color: NOIR.hot, a: 0.9, shape: 'cross' }); tape(g, x, y, tw, th, 4, beat - q.start - (mine ? 4 : 0), marks, mine ? NOIR.gold : NOIR.hot, mine ? 'Tap it back' : 'Alarm'); }
      else if (!done) { const wait = clamp((next - beat) / 16); g.fillStyle = 'rgb(5 7 16 / 0.55)'; g.beginPath(); g.roundRect(a.cx - tw * 0.3, y + th * 0.3, tw * 0.6, 12, 6); g.fill(); g.fillStyle = alpha(NOIR.hot, 0.8); g.beginPath(); g.roundRect(a.cx - tw * 0.3, y + th * 0.3, Math.max(12, tw * 0.6 * (1 - wait)), 12, 6); g.fill(); label(g, 'Next alarm', a.cx, y + th * 0.3 + 26, 13, { font: UI, weight: 700 }); }
      if (done) { g.globalCompositeOperation = 'lighter'; glow(g, a.cx, a.cy, a.h * ease.out(clamp((t - Math.max(doneAt.dial, doneAt.code, doneAt.harp)) / 1)), NOIR.gold, 0.8); g.globalCompositeOperation = 'source-over'; }
    },
    peek: () => ({ dialOpen: doneAt.dial >= 0, codeOpen: doneAt.code >= 0, harpOpen: doneAt.harp >= 0, tumbler, target: job.dial[tumbler]?.target ?? -1, notch, notches: NOTCHES, tol, code: job.codes[codeAt], codeRound: codeAt, codeAt: code, sorted: strings.sorted, strings: strings.notes, picked: strings.picked, alarm, answering: inAnswer(), answer: (call?.start ?? 0) + 4, notes: call?.notes ?? [], round, win, answered, missed }),
  };
}
const lerpR = (near: number) => 0.95 - near * 0.42;
