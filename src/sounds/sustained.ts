/** Held instruments, built live from oscillators and filters so they last as long as the key is down. */
import type { MelodicSynth } from '../types';
import { clamp } from './dsp';
import { patchSynth, wave, type Patch, type Rig } from './rig';

const harmonics = (n: number, fn: (k: number) => number) => (): number[] => Array.from({ length: n }, (_, i) => fn(i + 1));
const pulseWave = (r: Rig, duty: number): PeriodicWave => wave(r.ctx, 'pulse' + duty, harmonics(60, (k) => (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty)));
/** Drawbars on the half-frequency: 16', 8', 5 1/3', 4', 2 2/3', 2', 1 3/5', 1 1/3', 1'. */
const drawbars = (r: Rig): PeriodicWave => wave(r.ctx, 'drawbars', () => {
  const h = new Array<number>(16).fill(0);
  h[0] = 0.32; h[1] = 1; h[2] = 0.38; h[3] = 0.62; h[5] = 0.42; h[7] = 0.3; h[9] = 0.1; h[11] = 0.12; h[15] = 0.2;
  return h;
});
const reed = (r: Rig): PeriodicWave => wave(r.ctx, 'reed', harmonics(40, (k) => (k % 2 ? 1 : 0.75) / k ** 0.85 * Math.exp(-k / 22)));

const PATCHES: Record<string, Patch> = {
  organ: {
    tau: 0.02, level: [0.224, 0.224, 0.227],
    build: (r, f, v) => {
      const o = r.osc(drawbars(r), f / 2);
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.004, 1]);
      const trem = r.gain(0.9);
      // Rotary speaker: pitch and level swirl together.
      r.lfo(6.6, 9, [o.detune]);
      r.lfo(6.6, 0.12, [trem.gain]);
      const perc = r.gain(0);
      perc.gain.setValueAtTime(0.35 + 0.3 * v, r.t);
      perc.gain.setTargetAtTime(0, r.t, 0.07);
      r.osc('sine', f * 3).connect(perc).connect(amp);
      const click = r.gain(0.5);
      click.gain.setTargetAtTime(0, r.t, 0.003);
      r.noise().connect(r.filter('bandpass', 2400, 0.8)).connect(click).connect(amp);
      o.connect(amp).connect(r.shaper(1.4 + v)).connect(trem).connect(r.out);
    },
  },
  accordion: {
    tau: 0.035, level: [0.226, 0.14, 0.164],
    build: (r, f, v) => {
      const lp = r.filter('lowpass', 2200 + 3800 * v, 0.6);
      const body = r.filter('peaking', 1100, 1, 5);
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.035, 0.85], [0.09, 1]);
      const reeds = [-13, 0, 13].map((c, i) => { const o = r.osc(reed(r), f, c); o.connect(r.gain(i === 1 ? 0.42 : 0.3)).connect(lp); return o; });
      r.lfo(5.1, 0.05, [amp.gain], 0.25);
      r.lfo(0.7, 2, reeds.map((o) => o.detune));
      const air = r.gain(0.035);
      r.noise().connect(r.filter('bandpass', 1800, 0.7)).connect(air).connect(amp);
      lp.connect(body).connect(amp).connect(r.out);
    },
  },
  'sub-bass': {
    tau: 0.07, level: [0.253, 0.249, 0.24],
    build: (r, f, v) => {
      const o = r.osc('sine', f);
      o.frequency.setValueAtTime(f * 2.2, r.t);
      o.frequency.setTargetAtTime(f, r.t, 0.009);
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.003, 1]);
      amp.gain.setTargetAtTime(0.0, r.t + 0.12, 1.1);
      // Gentle saturation adds the harmonics that small speakers need to show the note.
      o.connect(r.shaper(1.2 + 1.5 * v)).connect(amp).connect(r.filter('lowpass', 900 + f * 4, 0.5)).connect(r.out);
      r.live(7);
    },
  },
  'acid-bass': {
    tau: 0.03, level: [0.302, 0.301, 0.3],
    build: (r, f, v) => {
      const top = clamp(f * 5 + 3400 * v * v, 300, 7000);
      const lps = [r.filter('lowpass', top, 15), r.filter('lowpass', top * 1.15, 1)];
      for (const lp of lps) lp.frequency.setTargetAtTime(r.hz(f * 1.4 + 90), r.t + 0.004, 0.11 + 0.09 * v);
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.003, 1], [0.25, 0.7]);
      r.osc('sawtooth', f).connect(lps[0]).connect(lps[1]).connect(r.gain(0.5)).connect(r.shaper(2.6)).connect(amp).connect(r.out);
    },
  },
  'wobble-bass': {
    tau: 0.04, level: [0.185, 0.168, 0.154],
    build: (r, f, v) => {
      const lp = r.filter('lowpass', 240 + f * 2, 7);
      r.lfo(4, 2100, [lp.detune], 0, 'triangle');
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.006, 1]);
      const mix = r.gain(0.5);
      r.osc('sawtooth', f, 8).connect(mix);
      r.osc('square', f, -8).connect(mix);
      mix.connect(lp);
      const growl = r.filter('bandpass', 900, 3);
      r.lfo(4, 1500, [growl.detune], 0, 'triangle');
      mix.connect(growl).connect(r.gain(0.6)).connect(amp);
      r.osc('sine', f / 2).connect(r.gain(0.38)).connect(amp);
      lp.connect(r.shaper(1.6 + v)).connect(amp).connect(r.out);
    },
  },
  'reese-bass': {
    tau: 0.09, level: [0.3, 0.305, 0.306],
    build: (r, f, v) => {
      const mix = r.gain(0.4);
      for (const c of [-21, 0, 17]) r.osc('sawtooth', f, c).connect(mix);
      const notch = r.filter('notch', 700, 1.1);
      r.lfo(0.31, 1700, [notch.detune]);
      const lp = r.filter('lowpass', 420 + f * 2 + 1100 * v, 1.5);
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.012, 1]);
      mix.connect(notch).connect(lp).connect(r.shaper(2)).connect(amp).connect(r.out);
    },
  },
  'super-saw': {
    tau: 0.09, level: [0.219, 0.238, 0.253],
    build: (r, f, v) => {
      const lp = r.filter('lowpass', 2500 + 9500 * v, 0.8);
      lp.frequency.setTargetAtTime(r.hz(1800 + 6000 * v), r.t + 0.01, 0.25);
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.007, 1], [0.35, 0.75]);
      [[-24, -0.8], [-13, 0.5], [0, 0], [12, -0.5], [25, 0.8]].forEach(([c, pan]) => {
        const p = r.ctx.createStereoPanner();
        p.pan.value = pan;
        r.osc('sawtooth', f, c).connect(p).connect(r.gain(c ? 0.24 : 0.34)).connect(lp);
      });
      lp.connect(r.filter('highpass', f * 0.8, 0.6)).connect(amp).connect(r.out);
    },
  },
  'square-lead': {
    tau: 0.03, level: [0.312, 0.305, 0.398],
    build: (r, f) => {
      const o = r.osc(pulseWave(r, 0.25), f);
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.002, 1], [0.12, 0.62]);
      r.lfo(6.2, 22, [o.detune], 0.22, 'triangle');
      o.connect(amp).connect(r.out);
    },
  },
  whistle: {
    tau: 0.045, level: [0.243, 0.238, 0.24],
    build: (r, f, v) => {
      const o = r.osc(wave(r.ctx, 'whistle', () => [1, 0.045, 0.012]), f);
      r.lines(o.detune, [0, -170], [0.07, 14], [0.12, 0]);
      r.lfo(5.4, 24, [o.detune], 0.28);
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.045, 1], [0.12, 0.88]);
      const air = r.gain(0.5);
      r.noise().connect(r.filter('bandpass', f, 9)).connect(air).connect(amp);
      r.noise().connect(r.filter('highpass', 4500)).connect(r.gain(0.012 + 0.012 * v)).connect(amp);
      o.connect(amp).connect(r.out);
    },
  },
  theremin: {
    tau: 0.16, level: [0.227, 0.228, 0.228],
    build: (r, f) => {
      const o = r.osc(wave(r.ctx, 'theremin', () => [1, 0.34, 0.13, 0.06, 0.02]), f);
      // The hand arrives from below, then shakes wider as it holds.
      r.lines(o.detune, [0, -330], [0.17, 20], [0.24, 0]);
      r.lfo(6.1, 38, [o.detune], 0.22);
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.12, 0.9], [0.35, 1]);
      r.lfo(6.1, 0.09, [amp.gain], 0.22);
      o.connect(amp).connect(r.out);
    },
  },
  talkbox: {
    tau: 0.05, level: [0.453, 0.479, 0.313],
    build: (r, f, v) => {
      const mix = r.gain(0.5);
      const a = r.osc('sawtooth', f, -5);
      const b = r.osc(pulseWave(r, 0.25), f, 5);
      a.connect(mix); b.connect(mix);
      r.lines(a.detune, [0, -105], [0.05, -5]);
      r.lines(b.detune, [0, -95], [0.05, 5]);
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.012, 1]);
      // "w-ow-ee-ow": three moving mouth resonances.
      const [f1, f2, f3] = r.formants(mix, amp, [[320, 6, 1.5], [800, 8, 1.3], [2400, 8, 0.9]]);
      const k = 1 + 0.15 * v;
      r.lines(f1.frequency, [0, 300], [0.13, 760 * k], [0.34, 640], [0.62, 310], [0.95, 700], [1.3, 560]);
      r.lines(f2.frequency, [0, 700], [0.13, 1150], [0.34, 1050], [0.62, 2150], [0.95, 1200], [1.3, 950]);
      r.lines(f3.frequency, [0, 2200], [0.13, 2500], [0.62, 2950], [1.3, 2450]);
      mix.connect(r.filter('lowpass', 260, 0.7)).connect(r.gain(0.35)).connect(amp);
      r.lfo(5.5, 14, [a.detune, b.detune], 0.4);
      amp.connect(r.shaper(1.5)).connect(r.out);
    },
  },
  strings: {
    tau: 0.17, level: [0.377, 0.336, 0.355],
    build: (r, f, v) => {
      const lp = r.filter('lowpass', 1700 + 5200 * v, 0.5);
      const body = r.filter('peaking', 480, 1.2, 4);
      const air = r.filter('peaking', 2700, 1.1, 4);
      const amp = r.gain(0);
      const at = 0.16 - 0.1 * v;
      r.lines(amp.gain, [0, 0], [at, 0.85], [at + 0.3, 1]);
      const os = [-9, 1, 8].map((c, i) => {
        const p = r.ctx.createStereoPanner();
        p.pan.value = (i - 1) * 0.6;
        const o = r.osc('sawtooth', f, c);
        o.connect(p).connect(r.gain(0.32)).connect(lp);
        return o;
      });
      r.lfo(5.3, 11, [os[0].detune, os[1].detune], 0.15);
      r.lfo(4.7, 10, [os[2].detune], 0.2);
      r.noise().connect(r.filter('bandpass', 3200, 0.7)).connect(r.gain(0.022)).connect(amp);
      lp.connect(body).connect(air).connect(amp).connect(r.out);
    },
  },
  choir: {
    tau: 0.28, level: [0.481, 0.463, 0.139],
    build: (r, f, v) => {
      const mix = r.gain(0.4);
      const glot = wave(r.ctx, 'glottis', harmonics(48, (k) => k ** -1.15));
      const os = [-11, 2, 12].map((c) => { const o = r.osc(glot, f, c); o.connect(mix); return o; });
      r.lfo(5.1, 16, [os[0].detune], 0.2);
      r.lfo(5.9, 13, [os[1].detune, os[2].detune], 0.35);
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.2 - 0.1 * v, 0.9], [0.6, 1]);
      const [f1, f2] = r.formants(mix, amp, [[Math.max(700, f), 5, 1.4], [1120, 7, 1], [2750, 9, 0.55], [3500, 10, 0.35]]);
      // Opens from "oo" to "aah".
      r.lines(f1.frequency, [0, Math.max(380, f)], [0.4, Math.max(720, f)]);
      r.lines(f2.frequency, [0, 850], [0.4, 1150]);
      mix.connect(r.filter('lowpass', Math.max(300, f * 1.2), 0.6)).connect(r.gain(0.35)).connect(amp);
      r.noise().connect(r.filter('bandpass', 2600, 1.2)).connect(r.gain(0.03)).connect(amp);
      amp.connect(r.out);
    },
  },
  'warm-pad': {
    tau: 0.45, level: [0.375, 0.393, 0.344],
    build: (r, f, v) => {
      const lp = r.filter('lowpass', 350 + f, 1);
      r.lines(lp.frequency, [0, r.hz(280 + f)], [0.9, r.hz(700 + f * 1.8 + 1300 * v)]);
      r.lfo(0.23, 260, [lp.detune]);
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.22, 0.75], [0.8, 1]);
      ([['sawtooth', -8, -0.5, 0.32], ['sawtooth', 9, 0.5, 0.32], ['triangle', 0, 0, 0.45]] as const).forEach(([w, c, pan, g]) => {
        const p = r.ctx.createStereoPanner();
        p.pan.value = pan;
        r.osc(w, f, c).connect(p).connect(r.gain(g)).connect(lp);
      });
      r.osc('sine', f / 2).connect(r.gain(0.1)).connect(amp);
      lp.connect(amp).connect(r.out);
    },
  },
  'glass-pad': {
    tau: 0.6, level: [0.344, 0.328, 0.296],
    build: (r, f, v) => {
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.1, 0.7], [0.7, 1]);
      // Wet-finger glass harmonica: pure partials that shimmer at different speeds.
      ([[1, 0.55, 0.31, -0.3], [2.001, 0.3, 0.77, 0.6], [3.003, 0.16, 1.13, -0.7], [4.99, 0.1 + 0.08 * v, 1.7, 0.8], [8.02, 0.05 * v, 2.3, -0.8]]).forEach(([m, g, rate, pan]) => {
        if (f * m > r.ctx.sampleRate * 0.4) return;
        const p = r.ctx.createStereoPanner();
        p.pan.value = pan;
        const s = r.gain(g);
        r.lfo(rate, g * 0.45, [s.gain]);
        r.osc('sine', f * m).connect(s).connect(p).connect(amp);
      });
      r.noise().connect(r.filter('bandpass', f * 2, 30)).connect(r.gain(0.7)).connect(amp);
      amp.connect(r.out);
    },
  },
  brass: {
    tau: 0.05, level: [0.214, 0.218, 0.293],
    build: (r, f, v) => {
      const lp = r.filter('lowpass', f * 1.2, 1.3);
      // Brass gets brighter as it gets louder; the filter opens a moment after the lips start.
      const open = r.hz(f * 2 + 1200 + 5200 * v * v);
      r.lines(lp.frequency, [0, r.hz(f * 1.2)], [0.05, open], [0.3, r.hz(f * 2 + (open - f * 2) * 0.55)]);
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.022, 1], [0.12, 0.78]);
      const os = [-7, 0, 6].map((c) => {
        const o = r.osc('sawtooth', f, c);
        o.connect(r.gain(0.32)).connect(lp);
        r.lines(o.detune, [0, c - 90], [0.045, c + 8], [0.09, c]);
        return o;
      });
      r.lfo(5.2, 12, os.map((o) => o.detune), 0.45);
      lp.connect(r.filter('peaking', 1500, 1, 5)).connect(amp).connect(r.out);
    },
  },
  flute: {
    tau: 0.06, level: [0.226, 0.223, 0.223],
    build: (r, f, v) => {
      const o = r.osc(wave(r.ctx, 'flute', () => [1, 0.62, 0.2, 0.09, 0.03, 0.012]), f);
      r.lines(o.detune, [0, -45], [0.06, 0]);
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.055, 0.9], [0.14, 1]);
      r.lfo(5, 13, [o.detune], 0.3);
      r.lfo(5, 0.1, [amp.gain], 0.3);
      const breath = r.gain(0.55 + 0.4 * v);
      breath.gain.setTargetAtTime(0.22, r.t + 0.02, 0.05);
      const n = r.noise();
      n.connect(r.filter('bandpass', f * 2, 3)).connect(breath).connect(amp);
      n.connect(r.filter('bandpass', f, 12)).connect(breath);
      o.connect(amp).connect(r.out);
    },
  },
  sax: {
    tau: 0.055, level: [0.14, 0.15, 0.231],
    build: (r, f, v) => {
      const w = wave(r.ctx, 'sax', harmonics(36, (k) => [1, 0.9, 0.75, 0.62, 0.42, 0.4, 0.28][k - 1] ?? 1.9 / k));
      const o = r.osc(w, f);
      r.lines(o.detune, [0, -130], [0.08, 6], [0.13, 0]);
      r.lfo(5, 21, [o.detune], 0.32);
      const lp = r.filter('lowpass', 900, 0.8);
      r.lines(lp.frequency, [0, r.hz(500 + f)], [0.07, r.hz(1700 + 3600 * v + f)], [0.5, r.hz(1300 + 2300 * v + f)]);
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.04, 1], [0.2, 0.85]);
      const breath = r.gain(0.16);
      breath.gain.setTargetAtTime(0.045, r.t + 0.03, 0.05);
      r.noise().connect(r.filter('bandpass', 1900, 0.8)).connect(breath).connect(amp);
      // A little growl on hard notes.
      const growl = r.gain(1);
      if (v > 0.75) r.lfo(27, (v - 0.75) * 0.8, [growl.gain]);
      o.connect(growl).connect(lp).connect(r.filter('peaking', 650, 1.6, 5)).connect(r.filter('peaking', 1450, 2, 4)).connect(amp).connect(r.out);
    },
  },
  kazoo: {
    tau: 0.03, level: [0.275, 0.25, 0.237],
    build: (r, f, v) => {
      const o = r.osc('sawtooth', f);
      r.lines(o.detune, [0, -260], [0.06, 45], [0.11, 0]);
      r.lfo(5.8, 34, [o.detune], 0.18);
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.018, 1]);
      // Someone humming into waxed paper: nasal peaks, then the membrane rattles.
      const nose = r.gain(1);
      r.formants(o, nose, [[850, 3, 1], [1900, 3.5, 1.2], [3300, 3, 0.8]]);
      const membrane = r.shaper(9);
      const buzz = r.gain(0.55);
      r.noise().connect(r.filter('highpass', 2500)).connect(r.gain(0.1 + 0.08 * v)).connect(nose);
      nose.connect(membrane).connect(r.filter('bandpass', 2300, 0.45)).connect(buzz).connect(amp);
      nose.connect(r.gain(0.5)).connect(amp).connect(r.out);
    },
  },
  'cat-piano': {
    tau: 0.11, level: [0.447, 0.498, 0.472],
    build: (r, f, v) => {
      const w = wave(r.ctx, 'meow', harmonics(40, (k) => k ** -0.75));
      const o = r.osc(w, f);
      r.lines(o.detune, [0, -330], [0.09, 25], [0.2, 0]);
      r.lfo(6.3, 22, [o.detune], 0.3);
      const amp = r.gain(0);
      r.lines(amp.gain, [0, 0], [0.05, 0.75], [0.16, 1], [0.6, 0.85]);
      const mouth = r.gain(1);
      // "mmm-ee-aa", and "ow" when you let go.
      const [f1, f2, f3] = r.formants(o, mouth, [[350, 4, 1.4], [1500, 6, 1.2], [3300, 7, 0.8]]);
      r.lines(f1.frequency, [0, 330], [0.1, 480], [0.26, 1050], [0.8, 900]);
      r.lines(f2.frequency, [0, 1100], [0.1, 2700], [0.26, 2050], [0.8, 1800]);
      r.lines(f3.frequency, [0, 2600], [0.1, 3700], [0.8, 3400]);
      r.noise().connect(r.filter('bandpass', 3600, 1)).connect(r.gain(0.05 + 0.05 * v)).connect(mouth);
      mouth.connect(amp).connect(r.out);
      r.onRelease = (t) => {
        r.settle(f1.frequency, t, 480, 0.045);
        r.settle(f2.frequency, t, 850, 0.045);
        r.settle(f3.frequency, t, 2600, 0.045);
        r.settle(o.detune, t, -260, 0.09);
      };
    },
  },
};

export const sustained: Record<string, MelodicSynth> = Object.fromEntries(Object.entries(PATCHES).map(([id, p]) => ['synth:' + id, patchSynth(p)]));
