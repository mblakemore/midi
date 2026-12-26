/** Room one. A dial, a stethoscope and a patrol in the corridor. */
import { alpha, damp, ease, glow, label } from '../../kit/draw';
import type { PadLook } from '../../types';
import { dial, NOIR, POSES, thief } from './figures';
import { byLevel, clickAt, makeTumblers, NOTCHES, notchAt, STEPS, tolerance, type Click, type Tumbler } from './logic';
import { CLICKS, sneak } from './music';
import { key, Patrol, plate, rivet, shaft, UI, type Ctx, type Room } from './scene';

type G = CanvasRenderingContext2D;
/** What the ear and the eye get from one click of a dial. Also used on the big door. */
export class DialVoice {
  ripples: { t: number; step: number; side: number; gate: Click['gate'] }[] = [];
  lamp = 0; step = 0; side = 0; gate: Click['gate'] = null; private trend = 0;
  constructor(private c: Ctx, private level = 1) {}
  click(k: Click): void {
    const { host } = this.c, up = Math.sign(k.step - this.step);
    host.audio.play('synth:marimba', { note: CLICKS[k.step], velocity: 0.75, gain: 0.5 * this.level, pan: k.side * 0.75, duration: 0.09 });
    if (k.gate !== this.gate && k.gate) this.gateSound(k.gate);
    else if (up && up !== this.trend && !k.gate) { this.trend = up; host.caption((up > 0 ? 'Clicks climbing' : 'Clicks sinking') + (k.side ? ', on the ' + (k.side > 0 ? 'right' : 'left') : '')); }
    this.step = k.step; this.side = k.side; this.gate = k.gate; this.lamp = 1;
    this.ripples.push({ t: 0, step: k.step, side: k.side, gate: k.gate }); if (this.ripples.length > 9) this.ripples.shift();
  }
  gateSound(gate: 'true' | 'false'): void {
    const { host } = this.c;
    if (gate === 'true') { host.audio.play('kit:808', { note: 36, gain: 0.5 * this.level, velocity: 0.7 }); host.audio.chord('synth:vibraphone', [50, 57, 69], { gain: 0.75 * this.level, duration: 0.7, velocity: 0.8 }); host.caption('A deep clunk that rings'); }
    else { host.audio.play('kit:808', { note: 41, gain: 0.45 * this.level, velocity: 0.7 }); host.audio.chord('synth:marimba', [50, 51], { gain: 0.6 * this.level, duration: 0.12, velocity: 0.7 }); host.caption('A dull clunk, no ring'); }
  }
  update(dt: number): void { this.lamp = Math.max(0, this.lamp - dt * 0.9); for (const r of this.ripples) r.t += dt; this.ripples = this.ripples.filter((r) => r.t < 0.9); }
  /** Rings of sound around the dial and a row of lamps: the same news the clicks bring. */
  draw(g: G, x: number, y: number, r: number): void {
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const p of this.ripples) {
      const k = p.t / 0.9, c = p.gate === 'true' ? NOIR.pale : p.gate === 'false' ? NOIR.steel : heat(p.step), rad = r * (1.0 + k * 0.75);
      g.lineWidth = r * (p.gate ? 0.05 : 0.022) * (1 - k); g.strokeStyle = alpha(c, (1 - k) * 0.85);
      g.beginPath(); if (p.side) { const mid = p.side > 0 ? 0 : Math.PI; g.arc(x, y, rad, mid - 0.85, mid + 0.85); } else g.arc(x, y, rad, 0, 7); g.stroke();
      if (p.gate === 'true') { g.beginPath(); g.arc(x, y, rad * 0.88, 0, 7); g.stroke(); }
    }
    g.restore();
    for (let i = 0; i <= STEPS; i++) {
      const a = Math.PI * (0.8 - (i / STEPS) * 0.6), lx = x + Math.cos(a) * r * 1.13, ly = y + Math.sin(a) * r * 1.13, on = i <= this.step ? 0.25 + this.lamp * 0.75 : 0, s = r * 0.026;
      g.fillStyle = '#0a0d18'; g.beginPath(); g.arc(lx, ly, s * 1.7, 0, 7); g.fill();
      if (on) { g.globalCompositeOperation = 'lighter'; glow(g, lx, ly, s * 5, heat(i), on * 0.8); g.globalCompositeOperation = 'source-over'; }
      g.fillStyle = on ? alpha(heat(i), 0.35 + on * 0.65) : '#2b3553'; g.beginPath(); g.arc(lx, ly, s, 0, 7); g.fill();
    }
  }
}
const heat = (step: number) => { const k = step / STEPS; return k < 0.34 ? '#5f8dff' : k < 0.67 ? '#a78bfa' : k < 0.9 ? '#ffb347' : NOIR.pale; };

const WORDS: Record<Tumbler['kind'], [string, string]> = {
  lead: ['Turn K1. Clicks climb as you get close.', 'Higher and higher clicks'], warm: ['No left or right now. Just listen for higher clicks.', 'Only the pitch tells'],
  decoy: ['Two gates are fake. The real one rings. Press Listen to compare.', 'The real gate rings'], deep: ['This one is upside down: go where clicks sink.', 'Lower is closer'],
};

export function combination(c: Ctx): Room {
  const { host, heist, bits, shake } = c, tol = tolerance(host.difficulty), tumblers = makeTumblers(host.rng, host.difficulty), voice = new DialVoice(c), patrol = new Patrol(c, 0, byLevel<[number, number]>(host.difficulty, [24, 32], [17, 24], [12, 18]));
  let at = 0, notch = notchAt(0.5), since = 0, drop = 0, angle = 0, kick = 0, helped = false, passed = false, set = -9, done = false, moved = 0;
  const rings = tumblers.map((_, i) => ({ a: 1 + i * 1.7, lock: 0 }));
  void host.audio.preload(['kit:808', 'kit:acoustic', 'kit:lofi', 'fx:suspense', 'fx:door-creak', 'fx:clock-tick']);
  host.setAxes([{ id: 'K1', label: 'Turn the dial', initial: 0.5 }]);
  host.setButtons({ A: 'Set', B: 'Listen' });
  host.music.play(sneak()); for (const id of ['vibes', 'pad']) host.music.level(id, 0);
  const pads = () => {
    const looks: Record<number, PadLook> = Object.fromEntries([...[0, 1, 4, 5].map((n) => key(n, NOIR.gold, 'Set', { emoji: '🔒', glow: helped && voice.gate === 'true' })), ...[2, 3, 6, 7].map((n) => key(n, '#6f8fd8', 'Listen', { emoji: '👂' }))]);
    host.setPads(looks);
  };
  const begin = () => { const t = tumblers[at]; since = 0; helped = false; passed = false; host.prompt(WORDS[t.kind][0], t.kind === 'decoy' ? { pads: [2] } : { axes: ['K1'] }); host.hud({ goal: 'Tumbler ' + (at + 1) + ' of ' + tumblers.length + ': ' + WORDS[t.kind][1], progress: at / tumblers.length }); voice.gate = null; pads(); };
  begin();
  const trySet = () => {
    if (done || host.time - set < 0.25) return;
    set = host.time;
    const a = c.area(), t = tumblers[at];
    if (patrol.disturb(0.16)) return;
    if (Math.abs(notch - t.target) <= tol) {
      host.audio.play('kit:industrial', { note: 36, gain: 0.55 }); host.audio.chord('synth:vibraphone', [50, 57, 62, 65 + (at % 2) * 4].map((n) => n + at * 2), { gain: 0.8, duration: 1.2, strum: 0.05 }); host.caption('Clack. The tumbler drops');
      rings[at].lock = 0.001; shake.add(0.35); if (!passed) host.achieve('goldenear');
      bits.burst(a.cx, a.cy - radius() * 1.3, 34, { color: NOIR.pale, speed: 260, gravity: 420, size: 4, shape: 'spark' });
      c.good(300 - Math.min(200, Math.round(since * 4)), a.cx, a.cy - radius() * 0.2, ['Click.', 'Smooth.', 'Like butter.', 'Lovely.', 'Magic fingers.'][at % 5]);
      at++; host.music.level('vibes', at > 1 ? 1 : 0); host.music.level('pad', Math.min(1.4, at * 0.5)); host.hud({ progress: at / tumblers.length });
      if (at < tumblers.length) begin(); else { done = true; c.open([{ label: 'Time', value: Math.round(heist.time) + ' s' }], heist.quick ? 'Only press Set when the clunk rings.' : 'Follow the climb without sweeping the whole dial.'); }
    } else { kick = 1; host.audio.play('kit:industrial', { note: 38, gain: 0.5 }); host.caption('Clang! Metal on metal'); c.slip(0.17, t.decoys.some((x) => Math.abs(x - notch) <= tol) ? 'A fake gate' : 'Not there'); }
  };
  const listen = () => { voice.gateSound('true'); if (tumblers[at]) host.prompt(tumblers[at].kind === 'decoy' ? 'That ring is the real gate. The fakes stay dull.' : WORDS[tumblers[at].kind][0], { axes: ['K1'] }); };
  const radius = () => { const a = c.area(); return Math.min(a.h * (a.phone ? 0.37 : 0.33), a.w * 0.27); };

  const room = (g: G, w: number, h: number) => {
    const a = c.area(), r = radius(), cx = a.cx, cy = a.cy;
    plate(g, 0, 0, w, h, 0.62);
    const pw = r * 1.35; for (let y = cy - pw * 0.5 - pw * 4; y < h; y += pw) for (let x = cx - pw * 0.5 - pw * 6; x < w; x += pw) { if (x > -pw && y > -pw) { plate(g, x, y, pw - 3, pw - 3, 0.72 + ((x * 7 + y * 3) % 5) * 0.03); for (const [rx, ry] of [[0.08, 0.08], [0.92, 0.08], [0.08, 0.92], [0.92, 0.92]]) rivet(g, x + pw * rx, y + pw * ry, Math.max(2.5, r * 0.02)); } }
    g.globalCompositeOperation = 'lighter'; shaft(g, a.x + a.w * 0.04, a.x + a.w * 0.2, 0, a.x + a.w * 0.36, a.x + a.w * 0.7, h, NOIR.moon, 0.2); shaft(g, a.x + a.w * 0.24, a.x + a.w * 0.3, 0, a.x + a.w * 0.76, a.x + a.w * 0.9, h, NOIR.moon, 0.1); g.globalCompositeOperation = 'source-over';
    // the round door the lock sits in
    g.fillStyle = 'rgb(0 0 0 / 0.55)'; g.beginPath(); g.arc(cx + r * 0.05, cy + r * 0.09, r * 1.98, 0, 7); g.fill();
    const f = g.createLinearGradient(cx - r * 2, cy - r * 2, cx + r * 2, cy + r * 2); f.addColorStop(0, '#6f7fa8'); f.addColorStop(0.35, '#2f3a5a'); f.addColorStop(0.7, '#161c30'); f.addColorStop(1, '#46537a');
    g.fillStyle = f; g.beginPath(); g.arc(cx, cy, r * 1.95, 0, 7); g.fill(); g.fillStyle = '#11162a'; g.beginPath(); g.arc(cx, cy, r * 1.74, 0, 7); g.fill();
    for (let i = 0; i < 24; i++) { const q = (i / 24) * Math.PI * 2; rivet(g, cx + Math.cos(q) * r * 1.845, cy + Math.sin(q) * r * 1.845, r * 0.045); }
  };
  return {
    par: byLevel(host.difficulty, 110, 115, 130),
    axis(id, v, delta) {
      if (id !== 'K1' || done) return;
      const n = notchAt(v); if (n === notch) return;
      const t = tumblers[at], from = notch, big = Math.abs(delta) > 0.12; notch = n; moved++;
      // A knob that finds its true place for the first time jumps: that is never held against anyone.
      if (!big) { patrol.disturb(0.14); if ((from - t.target) * (n - t.target) < 0 && Math.abs(n - t.target) > tol) passed = true; }
      voice.click(clickAt(t, n, tol)); if (helped || host.difficulty === 'chill') pads();
      if (voice.gate === 'true' && at === 0) host.prompt('That ringing clunk is the gate. Hit Set.', { pads: [0, 1, 4, 5], button: 'A' });
    },
    pad(hit) { if ([0, 1, 4, 5].includes(hit.pad)) trySet(); else if ([2, 3, 6, 7].includes(hit.pad)) listen(); },
    button(id, down) { if (down) { if (id === 'A') trySet(); else listen(); } },
    frame(g, dt) {
      const a = c.area(), r = radius(), cx = a.cx, cy = a.cy, { w, h } = host.size, t = host.time;
      if (dt) { since += dt; if (at > 0) patrol.update(dt); if (!helped && since > byLevel(host.difficulty, 14, 34, 999)) { helped = true; host.prompt('It is somewhere in the moonlight.', { axes: ['K1'] }); pads(); } }
      voice.update(dt); kick = Math.max(0, kick - dt * 3); angle = damp(angle, -(notch / NOTCHES) * Math.PI * 2, 22, dt); drop = damp(drop, at / tumblers.length, 7, dt);
      g.drawImage(c.layer('combo' + [a.x, a.y, a.w, a.h].map(Math.round).join(), w, h, (k) => room(k, w, h)), 0, 0, w, h);
      // corridor window
      const ww = a.phone ? a.w * 0.13 : r * 0.62, wh = ww * 1.9, wx = a.x + a.w - ww - (a.phone ? 6 : r * 0.12), wy = a.y + (a.phone ? 2 : a.h * 0.03);
      patrol.window(g, wx, wy, ww, wh, t);
      // tumbler wheels, seen through the cutaway
      const n = tumblers.length;
      for (let i = n - 1; i >= 0; i--) {
        const ring = rings[i], locked = i < at; if (locked) { ring.lock = Math.min(1, ring.lock + dt * 2.6); }
        const live = i === at, turn = locked ? ring.a * (1 - ease.back(ring.lock)) : (ring.a = angle * (live ? 1 : 0.35 + i * 0.12) + i * 1.7), rr = r * (1.27 + ((n - 1 - i) / n) * 0.42), tw = (r * 0.42) / n * 0.82;
        g.save(); g.translate(cx, cy); g.rotate(turn);
        g.lineWidth = tw; g.strokeStyle = 'rgb(0 0 0 / 0.5)'; g.beginPath(); g.arc(1.5, 3, rr, 0, 7); g.stroke();
        const m = g.createConicGradient(0.4 - turn, 0, 0); for (const [q, col] of [[0, '#8b6a35'], [0.2, '#e6bd70'], [0.42, '#5a3d1a'], [0.7, '#c99a4c'], [1, '#8b6a35']] as [number, string][]) m.addColorStop(q, locked ? col : live ? mixSteel(col) : '#39425e');
        g.strokeStyle = m; g.beginPath(); g.arc(0, 0, rr, 0, 7); g.stroke();
        g.strokeStyle = 'rgb(0 0 0 / 0.35)'; g.lineWidth = 1.2; for (let k = 0; k < 36; k++) { const q = (k / 36) * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(q) * (rr - tw * 0.42), Math.sin(q) * (rr - tw * 0.42)); g.lineTo(Math.cos(q) * (rr - tw * 0.1), Math.sin(q) * (rr - tw * 0.1)); g.stroke(); }
        if (locked) { g.fillStyle = '#0a0d18'; g.fillRect(-tw * 0.55, -rr - tw * 0.52, tw * 1.1, tw * 1.04); g.globalCompositeOperation = 'lighter'; glow(g, 0, -rr, tw * 2.4, NOIR.gold, 0.7 * ring.lock); g.globalCompositeOperation = 'source-over'; }
        g.restore();
      }
      // the fence: falls through the notches as they line up
      const fy = cy - r * 1.95 + drop * r * 0.55, fw = r * 0.075; g.fillStyle = '#e9d8b0'; g.beginPath(); g.roundRect(cx - fw / 2, fy - r * 0.12, fw, r * 0.36, 3); g.fill(); g.fillStyle = '#7b6233'; g.fillRect(cx + fw * 0.12, fy - r * 0.12, fw * 0.38, r * 0.36);
      if (helped && !done) { const t0 = tumblers[at], q = -Math.PI / 2 + ((t0.target - notch) / NOTCHES) * Math.PI * 2 + Math.sin(t0.target) * 0.25; g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = alpha(NOIR.moon, 0.26 + 0.08 * Math.sin(t * 3)); g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r * 1.22, q - 0.75, q + 0.75); g.fill(); g.restore(); }
      const jolt = kick * Math.sin(kick * 30) * r * 0.03;
      dial(g, cx + jolt, cy, r, angle, { shine: t * 0.12 + angle * 0.2 });
      if (helped && !done) { const t0 = tumblers[at], q = -Math.PI / 2 + ((t0.target - notch) / NOTCHES) * Math.PI * 2 + Math.sin(t0.target) * 0.25; g.strokeStyle = alpha(NOIR.moon, 0.8); g.lineWidth = r * 0.03; g.beginPath(); g.arc(cx, cy, r * 0.97, q - 0.7, q + 0.7); g.stroke(); }
      // pointer and the number under it
      g.fillStyle = NOIR.red; g.beginPath(); g.moveTo(cx, cy - r * 0.86); g.lineTo(cx - r * 0.06, cy - r * 1.05); g.lineTo(cx + r * 0.06, cy - r * 1.05); g.fill();
      voice.draw(g, cx, cy, r);
      if (voice.lamp > 0.05 && voice.side && !done) { g.globalAlpha = voice.lamp; for (let i = 0; i < 3; i++) { const x = cx + voice.side * r * (1.24 + i * 0.13), s = r * 0.055; g.strokeStyle = heat(voice.step); g.lineWidth = r * 0.03; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - voice.side * s, cy - s * 1.5); g.lineTo(x + voice.side * s, cy); g.lineTo(x - voice.side * s, cy + s * 1.5); g.stroke(); } g.globalAlpha = 1; }
      if (!a.phone) {
        const s = a.h * 0.68, x = a.x + Math.min(a.w * 0.13, cx - a.x - r * 1.75), y = a.y + a.h + 88;
        // stethoscope from ear to door
        g.strokeStyle = '#0a0c16'; g.lineWidth = 5; g.beginPath(); g.moveTo(x + s * 0.12, y - s * 0.86); g.bezierCurveTo(x + s * 0.2, y - s * 0.45, cx - r * 1.4, cy + r * 1.5, cx - r * 0.93, cy + r * 0.62); g.stroke(); g.strokeStyle = alpha(NOIR.moon, 0.35); g.lineWidth = 1.4; g.stroke();
        g.fillStyle = '#c9d4f2'; g.beginPath(); g.arc(cx - r * 0.93, cy + r * 0.62, r * 0.065, 0, 7); g.fill();
        thief(g, x, y, s, { pose: POSES.listen, t, wind: 0.12 + Math.sin(t * 0.7) * 0.05 + patrol.near * 0.1 });
      }
      g.font = '700 ' + (a.phone ? 13 : 15) + 'px ' + UI; g.textAlign = 'center';
      patrol.light(g, wx + ww / 2, wy + wh * 0.4, a);
      if (patrol.state === 'coming') { g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 8); label(g, '!', wx - 16, wy + wh * 0.3, a.phone ? 22 : 40, { color: NOIR.hot }); g.globalAlpha = 1; }
    },
    peek: () => ({ tumbler: at, of: tumblers.length, kind: tumblers[at]?.kind, target: tumblers[at]?.target ?? -1, notch, notches: NOTCHES, tol, danger: patrol.danger, coming: patrol.state === 'coming', since, moves: moved, step: voice.step, side: voice.side, gate: voice.gate }),
  };
}
const mixSteel = (c: string) => (c === '#e6bd70' ? '#a9b7dc' : c === '#c99a4c' ? '#7f8db4' : '#454f70');
