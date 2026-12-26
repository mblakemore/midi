/** Struck and plucked instruments: each note is modelled once per third of an octave, then played like a multisample. */
import type { MelodicSynth } from '../types';
import { cached } from './core';
import {
  ad, amp, clamp, drive, ease, filt, layer, line, mix, modal, mtof, noise, norm, osc, peakEq, pluck, rng, silence, xline,
  type Mode, type Sig,
} from './dsp';
import { Rig, loud } from './rig';

interface Recipe {
  dur: (f: number) => number;
  draw: (sr: number, dur: number, f: number) => Sig;
  /** Damper time constant once the key is let go. Large = keeps ringing. */
  tau: number;
  /** Brightness at the softest touch, Hz. */
  soft?: number;
}
const ZONE = 3;
const PEAK = 0.3;

function pluckedSynth(id: string, p: Recipe): MelodicSynth {
  return {
    play(ctx, out, { note, velocity, time }) {
      const root = Math.round(note / ZONE) * ZONE;
      const f = mtof(root);
      const buf = cached(ctx, id + ':' + root, (sr) => {
        const dur = p.dur(f);
        const y = norm(filt(p.draw(sr, dur, f), sr, 'hp', Math.min(30, f * 0.5)), PEAK);
        return [amp(y, sr, line([0, 1], [dur * 0.75, 1], [dur - 0.002, 0]))];
      });
      const rig = new Rig(ctx, out, Math.max(time, ctx.currentTime), p.tau, loud(velocity));
      const src = rig.buffer(buf, mtof(note) / f);
      if (velocity < 0.92) {
        const soft = p.soft ?? 900;
        const lp = rig.filter('lowpass', Math.max(f * 1.5, soft * (17000 / soft) ** clamp(velocity, 0, 1)), 0.5);
        src.connect(lp).connect(rig.out);
      } else src.connect(rig.out);
      return rig;
    },
  };
}

/** Longer rings for lower notes. */
const ring = (at261: number, power: number, lo: number, hi: number) => (f: number): number => clamp(at261 * (261.6 / f) ** power, lo, hi);
const thump = (sr: number, f: number, tau: number, seed: string): Sig => filt(noise(sr, tau * 7, rng(seed), ad(0.001, tau)), sr, 'bp', f, 0.9);

const pianoDur = ring(3.8, 0.45, 1.2, 5.5);
const RECIPES: Record<string, Recipe> = {
  'grand-piano': {
    dur: pianoDur, tau: 0.09, soft: 700,
    draw: (sr, dur, f) => {
      const b = 0.00035 * (f / 261.6) ** 1.25;
      const modes: Mode[] = [];
      const t1 = dur * 2.4;
      const n = Math.min(34, Math.floor((sr * 0.42) / f));
      for (let k = 1; k <= n; k++) {
        const fk = f * k * Math.sqrt((1 + b * k * k) / (1 + b));
        const a = (Math.abs(Math.sin(Math.PI * k * 0.121)) + 0.12) * k ** -0.75 * Math.exp((-k * f) / 3300);
        const t = t1 / (1 + 0.16 * k + (fk / 5200) ** 2);
        // Two strings a hair apart: fast prompt decay, then a singing aftersound.
        modes.push([fk * 0.99985, a * 0.72, t * 0.45], [fk * 1.00015, a * 0.4, t * 1.15]);
      }
      const knockAmp = clamp(0.1 * (f / 261.6) ** 0.5, 0.06, 0.4);
      return layer(sr, dur,
        [norm(modal(sr, dur, modes))],
        [thump(sr, 220, 0.016, 'hammer'), knockAmp * 2],
        [thump(sr, clamp(f * 5, 1400, 4200), 0.005, 'felt'), knockAmp],
        [modal(sr, 0.4, [[98, 0.5, 0.25], [163, 0.4, 0.2], [247, 0.25, 0.15]]), knockAmp * 0.6]);
    },
  },
  'electric-piano': {
    dur: ring(3.4, 0.4, 1.2, 5), tau: 0.11, soft: 500,
    draw: (sr, dur, f) => {
      const tau = dur / 4.2;
      const bark = clamp(0.24 * (261.6 / f) ** 0.35, 0.08, 0.34);
      const tine = f * 14 < sr * 0.4 ? osc(sr, 0.4, f * 14, { amp: ad(0.0005, 0.045, 0.07) }) : silence(sr, 0.4);
      const pm = layer(sr, dur, [osc(sr, dur, f, { amp: (t) => bark * (0.25 + 0.75 * Math.exp(-t / 0.28)) * Math.exp(-t / tau) })], [tine]);
      const y = osc(sr, dur, f, { amp: ad(0.0012, tau), pm });
      mix(y, osc(sr, dur, f * 1.0008, { amp: ad(0.004, tau * 1.1, 0.35) }));
      // The pickup sits off-centre, which adds the even harmonics people call "warm".
      return layer(sr, dur, [y.map((v) => v + 0.22 * v * v)], [thump(sr, 900, 0.004, 'tine'), 0.2]);
    },
  },
  harpsichord: {
    dur: ring(2.2, 0.35, 0.9, 3.2), tau: 0.05, soft: 2500,
    draw: (sr, dur, f) => layer(sr, dur,
      [pluck(sr, dur, f, rng('hc' + f), { t60: dur * 2, damp: 0.08, bright: 1, pos: 0.09 })],
      [pluck(sr, dur, f * 2, rng('hc4' + f), { t60: dur * 0.9, damp: 0.08, bright: 1, pos: 0.12 }), 0.45],
      [thump(sr, 3800, 0.003, 'quill'), 0.7]),
  },
  clavinet: {
    dur: ring(1.5, 0.3, 0.6, 2.2), tau: 0.018, soft: 1100,
    draw: (sr, dur, f) => {
      const s = pluck(sr, dur, f, rng('clav' + f), { t60: dur * 1.1, damp: 0.16, bright: 0.95, pos: 0.45 });
      const y = layer(sr, dur, [s], [filt(s, sr, 'bp', 1150, 1.6), 1.3], [filt(s, sr, 'bp', 2700, 2), 1.1]);
      return drive(norm(layer(sr, dur, [filt(y, sr, 'hp', 160)], [thump(sr, 1500, 0.004, 'tangent'), 0.8])), 1.8);
    },
  },
  'music-box': {
    dur: ring(2.4, 0.4, 0.9, 3), tau: 1.1, soft: 2500,
    draw: (sr, dur, f) => layer(sr, dur,
      [modal(sr, dur, [[f, 1, dur], [f * 1.0015, 0.35, dur * 0.8], [f * 2.0, 0.34, dur * 0.6], [f * 3.01, 0.22, dur * 0.4], [f * 6.27, 0.4, 0.6], [f * 11.4, 0.16, 0.2]])],
      [thump(sr, 5200, 0.002, 'pin'), 0.35]),
  },
  glockenspiel: {
    dur: ring(2.8, 0.4, 1, 3.2), tau: 1.3, soft: 3500,
    draw: (sr, dur, f) => layer(sr, dur,
      [modal(sr, dur, [[f, 1, dur * 1.6], [f * 2.756, 0.55, dur * 0.55], [f * 5.404, 0.4, dur * 0.18], [f * 8.933, 0.22, 0.12]])],
      [thump(sr, 7000, 0.0018, 'brass'), 0.7]),
  },
  'tubular-bells': {
    dur: ring(4.8, 0.3, 2.2, 6), tau: 1.6, soft: 1400,
    draw: (sr, dur, f) => layer(sr, dur,
      [modal(sr, dur, [
        [f * 0.501, 0.12, dur * 1.1], [f, 0.8, dur * 2, 0.004], [f * 2, 1, dur * 1.5], [f * 2.003, 0.4, dur * 1.2], [f * 3.01, 0.8, dur], [f * 4.17, 0.5, dur * 0.42],
        [f * 5.43, 0.34, dur * 0.28], [f * 6.79, 0.22, dur * 0.2], [f * 8.21, 0.13, dur * 0.13]])],
      [thump(sr, 2600, 0.004, 'chimehammer'), 0.8]),
  },
  marimba: {
    dur: ring(1.1, 0.55, 0.3, 2), tau: 0.5, soft: 500,
    draw: (sr, dur, f) => layer(sr, dur,
      [modal(sr, dur, [[f, 1, dur * 0.95, 0.0015], [f * 3.98, 0.3, dur * 0.24], [f * 9.6, 0.13, 0.05]])],
      [thump(sr, 420, 0.006, 'yarn'), 0.5]),
  },
  vibraphone: {
    dur: ring(4, 0.35, 1.8, 5), tau: 0.35, soft: 900,
    draw: (sr, dur, f) => amp(layer(sr, dur,
      [modal(sr, dur, [[f, 1, dur * 2, 0.002], [f * 4, 0.26, dur * 0.6], [f * 10.1, 0.08, 0.12]])],
      [thump(sr, 700, 0.004, 'cord'), 0.3]), sr, (t) => 1 - 0.4 * (0.5 - 0.5 * Math.cos(2 * Math.PI * 5.2 * t))),
  },
  'steel-drum': {
    dur: ring(1.7, 0.35, 0.8, 2.4), tau: 0.3, soft: 800,
    draw: (sr, dur, f) => {
      const part = (m: number, a: number, at: number, tau: number): [Sig] => [osc(sr, dur, (t) => f * m * (1 + 0.006 * Math.exp(-t / 0.03)), { amp: ad(at, tau, a) })];
      return layer(sr, dur, part(1, 1, 0.003, dur * 0.2), part(2.003, 0.75, 0.022, dur * 0.16), part(3.01, 0.42, 0.012, dur * 0.1), part(4.06, 0.26, 0.004, dur * 0.07),
        part(5.2, 0.14, 0.002, 0.05), part(1.007, 0.35, 0.03, dur * 0.18), [thump(sr, 1700, 0.005, 'pan'), 0.7]);
    },
  },
  kalimba: {
    dur: ring(1.8, 0.45, 0.6, 2.4), tau: 0.5, soft: 900,
    draw: (sr, dur, f) => layer(sr, dur,
      [modal(sr, dur, [[f, 1, dur, 0.001], [f * 2.002, 0.12, dur * 0.4], [f * 5.42, 0.3, 0.16], [f * 6.3, 0.18, 0.09]])],
      [thump(sr, 330, 0.012, 'gourd'), 0.9],
      [filt(noise(sr, 0.3, rng('rattle'), (t) => 0.06 * ad(0.004, 0.06)(t) * (Math.sin(2 * Math.PI * f * t) > 0.6 ? 1 : 0)), sr, 'hp', 3500), 1]),
  },
  'finger-bass': {
    dur: ring(1.6, 0.35, 1, 3), tau: 0.05, soft: 350,
    draw: (sr, dur, f) => {
      const s = pluck(sr, dur, f, rng('fb' + f), { t60: dur * 2, damp: 0.42, bright: 0.42, pos: 0.23 });
      const y = layer(sr, dur, [s], [osc(sr, dur, f, { amp: ad(0.004, dur * 0.2) }), 0.55], [filt(s, sr, 'bp', 780, 1.2), 0.9], [thump(sr, 1300, 0.004, 'finger'), 0.45]);
      return filt(drive(norm(y), 1.5), sr, 'lp', xline([0, 4200], [0.25, 1800]), 0.7);
    },
  },
  pizzicato: {
    dur: ring(0.8, 0.4, 0.5, 1.3), tau: 0.18, soft: 700,
    draw: (sr, dur, f) => {
      const s = pluck(sr, dur, f, rng('pz' + f), { t60: dur * 0.8, damp: 0.46, bright: 0.5, pos: 0.3 });
      const s2 = pluck(sr, dur, f * 1.0012, rng('pz2' + f), { t60: dur * 0.75, damp: 0.46, bright: 0.45, pos: 0.26 });
      return layer(sr, dur, [s], [s2, 0.6, 0.004], [filt(s, sr, 'bp', 290, 2.5), 0.9], [filt(s, sr, 'bp', 1050, 2), 0.5], [thump(sr, 260, 0.008, 'body'), 0.7]);
    },
  },
  'nylon-guitar': {
    dur: ring(2.6, 0.4, 0.9, 3.8), tau: 0.08, soft: 700,
    draw: (sr, dur, f) => {
      const s = pluck(sr, dur, f, rng('ng' + f), { t60: dur * 1.7, damp: 0.34, bright: 0.58, pos: 0.21 });
      return layer(sr, dur, [s], [filt(s, sr, 'bp', 105, 3), 0.9], [filt(s, sr, 'bp', 215, 3), 0.8], [thump(sr, 380, 0.007, 'nail'), 0.35]);
    },
  },
  'power-guitar': {
    dur: ring(4, 0.2, 2.5, 5), tau: 0.045, soft: 900,
    draw: (sr, dur, f) => {
      // Oversampled so the distortion does not alias into fizz.
      const hi = sr * 2;
      const str = (m: number, seed: string): Sig => pluck(hi, dur, f * m, rng(seed + f), { t60: dur * 1.8, damp: 0.3, bright: 0.75, pos: 0.13 });
      const sum = layer(hi, dur, [str(1, 'e1')], [str(1.4983, 'e2'), 0.62, 0.004], [str(2, 'e3'), 0.55, 0.008]);
      const pre = filt(filt(norm(sum), hi, 'hp', 110), hi, 'lp', 5200);
      const env = curveFollow(pre);
      const hot = pre.map((v, i) => Math.tanh((v / (env[i] + 0.012)) * 3.4 + 0.12));
      const amped = filt(filt(hot, hi, 'lp', 4300, 0.9), hi, 'lp', 6500);
      const cab = peakEq(filt(amped, hi, 'hp', 75), hi, 2500, 1.2, 0.8);
      return amp(silence(sr, dur).map((_, i) => cab[i * 2] ?? 0), sr, line([0, 1], [dur * 0.4, 0.8], [dur, 0]));
    },
  },
  banjo: {
    dur: ring(1.1, 0.4, 0.4, 1.6), tau: 0.12, soft: 1500,
    draw: (sr, dur, f) => {
      const s = pluck(sr, dur, f, rng('bj' + f), { t60: dur * 0.95, damp: 0.13, bright: 0.95, pos: 0.08 });
      return layer(sr, dur, [filt(s, sr, 'hp', 220), 0.9], [filt(s, sr, 'bp', 720, 2.2), 1.1], [filt(s, sr, 'bp', 2900, 1.6), 0.8], [modal(sr, 0.12, [[310, 1, 0.07], [590, 0.6, 0.05]]), 0.35], [thump(sr, 4200, 0.0025, 'pick'), 0.6]);
    },
  },
  sitar: {
    dur: ring(3.4, 0.35, 1.5, 4.5), tau: 0.4, soft: 1600,
    draw: (sr, dur, f) => {
      const main = pluck(sr, dur, f, rng('st' + f), { t60: dur * 1.25, damp: 0.12, bright: 0.9, pos: 0.06, buzz: 0.5 });
      // Bridge buzz: harmonics bloom after the pluck as a moving comb of brightness.
      const buzz = filt(shapeBuzz(main), sr, 'bp', ease([0, 1400], [0.25, 3800], [1.4, 2100], [dur, 1200]), 1.6);
      const sym = layer(sr, dur, ...[1, 1.5, 2, 3].map((m, i): [Sig, number, number] => [pluck(sr, dur, f * m, rng('sy' + i), { t60: dur * 1.4, damp: 0.2, bright: 0.5, pos: 0.3 }), 0.09, 0.02 + i * 0.012]));
      return layer(sr, dur, [main], [buzz, 1.5], [amp(sym, sr, ease([0, 0], [0.25, 1]))], [thump(sr, 3000, 0.003, 'mizrab'), 0.4]);
    },
  },
  koto: {
    dur: ring(2.2, 0.4, 0.8, 3), tau: 0.3, soft: 1300,
    draw: (sr, dur, f) => {
      const s = pluck(sr, dur, f, rng('kt' + f), {
        t60: dur * 1.6, damp: 0.3, bright: 0.8, pos: 0.27,
        // The string is pulled sharp, settles, then the left hand presses a slow waver into it.
        bend: (t) => 1 + 0.03 * Math.exp(-t / 0.03) + 0.0035 * Math.sin(2 * Math.PI * 4.6 * t) * clamp((t - 0.25) * 3, 0, 1),
      });
      return layer(sr, dur, [s], [filt(s, sr, 'bp', 430, 2.5), 0.6], [filt(s, sr, 'bp', 1900, 1.8), 0.5], [thump(sr, 2500, 0.004, 'tsume'), 0.7]);
    },
  },
};

/** Slow envelope follower, so the amp can sustain like a compressor. */
function curveFollow(x: Sig): Sig {
  let e = 0;
  return x.map((v) => { const a = Math.abs(v); e += (a > e ? 0.02 : 0.00012) * (a - e); return e; });
}
function shapeBuzz(x: Sig): Sig {
  return x.map((v) => Math.sin(v * 7) * Math.min(1, Math.abs(v) * 6));
}

export const plucked: Record<string, MelodicSynth> = Object.fromEntries(Object.entries(RECIPES).map(([id, p]) => ['synth:' + id, pluckedSynth('synth:' + id, p)]));
