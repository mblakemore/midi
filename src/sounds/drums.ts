/** Building blocks for drum sounds. Each returns a mono signal; kits combine and flavour them. */
import {
  ad, amp, crush, curve, drive, filt, glottis, layer, line, mix, modal, noise, osc, pick, rng, shape, silence, tract, xline,
  type Ctl, type Mode, type Rand, type Sig, type Vowel, type Wave,
} from './dsp';

export interface KickOpts {
  f: number; top: number; sweep: number; tau: number; attack?: number;
  click?: number; clickF?: number; drive?: number; sub?: number; hold?: number;
}
/** Pitch-swept sine with a beater click. hold keeps the body at full level before it decays. */
export function kick(sr: number, dur: number, o: KickOpts): Sig {
  const r = rng('kick' + o.f + o.top);
  const hold = o.hold ?? 0;
  const env = (t: number): number => (t < hold ? Math.min(1, t / 0.0008) : Math.min(1, t / 0.0008) * Math.exp(-(t - hold) / o.tau));
  let body = osc(sr, dur, (t) => o.f + (o.top - o.f) * Math.exp(-t / o.sweep), { amp: env });
  if (o.drive) body = drive(body, o.drive);
  const c = o.click ?? 0.4;
  if (c) {
    mix(body, filt(noise(sr, 0.03, r, ad(0.0003, 0.0035)), sr, 'bp', o.clickF ?? 2800, 0.8), 1, 0, c * 2);
    mix(body, osc(sr, 0.02, (t) => 1100 * Math.exp(-t / 0.004) + 200, { amp: ad(0.0002, 0.003) }), 1, 0, c * 0.7);
  }
  return body;
}

export interface SnareOpts {
  f: number; tone?: number; toneTau?: number; noise?: number; noiseTau?: number; lo?: number; hi?: number;
  drive?: number; crack?: number; wave?: Wave; drop?: number;
}
/** Two shell modes plus filtered wire noise and a stick crack. */
export function snare(sr: number, dur: number, o: SnareOpts): Sig {
  const r = rng('snare' + o.f + (o.hi ?? 0));
  const tt = o.toneTau ?? 0.06;
  const drop = o.drop ?? 0.5;
  const f = (m: number) => (t: number): number => o.f * m * (1 + drop * Math.exp(-t / 0.012));
  const wires = filt(filt(noise(sr, dur, r, (t) => ad(0.0008, o.noiseTau ?? 0.09)(t) + 0.5 * ad(0.0005, 0.012)(t)), sr, 'hp', o.lo ?? 900), sr, 'lp', o.hi ?? 9000);
  const y = layer(sr, dur,
    [osc(sr, dur, f(1), { wave: o.wave ?? 'sine', amp: ad(0.0006, tt) }), o.tone ?? 0.7],
    [osc(sr, dur, f(1.72), { wave: o.wave ?? 'sine', amp: ad(0.0006, tt * 0.6) }), (o.tone ?? 0.7) * 0.6],
    [wires, o.noise ?? 0.8],
    [filt(noise(sr, 0.02, r, ad(0.0002, 0.002)), sr, 'bp', 3800, 0.7), o.crack ?? 0.6]);
  return o.drive ? drive(y, o.drive) : y;
}

const MEMBRANE = [1.59, 2.14, 2.3, 2.65, 2.92, 3.16, 3.5, 3.6];
export interface HeadOpts { tau: number; drop?: number; ring?: number; stick?: number; stickF?: number }
/** Struck drum head: a fundamental that sags in pitch, membrane overtones and stick noise. */
export function head(sr: number, dur: number, f: number, o: HeadOpts): Sig {
  const r = rng('head' + f);
  const drop = o.drop ?? 0.25;
  const y = osc(sr, dur, (t) => f * (1 + drop * Math.exp(-t / 0.035)), { amp: ad(0.0008, o.tau) });
  mix(y, modal(sr, dur, MEMBRANE.map((m, i): Mode => [f * m, 0.5 / (1 + i * 0.6), (o.tau * 3.2) / (1 + i * 0.5)]), r), 1, 0, o.ring ?? 0.5);
  mix(y, filt(noise(sr, 0.03, r, ad(0.0003, 0.005)), sr, 'bp', o.stickF ?? 2400, 0.7), 1, 0, (o.stick ?? 0.4) * 1.6);
  return y;
}

const METAL_808 = [205.3, 304.4, 369.6, 522.7, 540, 800];
/** Six detuned square oscillators, the classic analogue cymbal source. */
export function metal(sr: number, dur: number, scale = 1, a: Ctl = 1): Sig {
  const y = silence(sr, dur);
  METAL_808.forEach((f, i) => mix(y, osc(sr, dur, f * scale, { wave: 'square', phase: i * 0.17 }), 1, 0, 0.17));
  return amp(y, sr, a);
}
export interface HatOpts { tau: number; scale?: number; hp?: number; bp?: number; noise?: number; metal?: number; seed?: string; attack?: number }
export function hat(sr: number, dur: number, o: HatOpts): Sig {
  const env = (t: number): number => ad(o.attack ?? 0.0005, o.tau)(t) + 0.4 * ad(0.0003, 0.004)(t);
  const src = layer(sr, dur, [metal(sr, dur, o.scale ?? 2), o.metal ?? 1], [noise(sr, dur, rng(o.seed ?? 'hat')), o.noise ?? 0.3]);
  return amp(filt(filt(src, sr, 'bp', o.bp ?? 9000, 0.9), sr, 'hp', o.hp ?? 6500, 0.8), sr, env);
}

export interface CymbalOpts { lo: number; hi: number; n?: number; t60: number; noise?: number; noiseTau?: number; hp?: number; seed: string; ping?: Mode[]; swell?: number }
/** Dense inharmonic plate: many random modes over a wash of filtered noise. */
export function cymbal(sr: number, dur: number, o: CymbalOpts): Sig {
  const r = rng(o.seed);
  const n = o.n ?? 44;
  const modes = Array.from({ length: n }, (_, i): Mode => {
    const f = o.lo * (o.hi / o.lo) ** ((i + r()) / n);
    return [f, pick(r, 0.3, 1) / Math.sqrt(n / 6), (o.t60 * pick(r, 0.6, 1.1)) / (1 + f / 9000), o.swell ? o.swell * r() : 0];
  });
  const y = modal(sr, dur, [...modes, ...(o.ping ?? [])], r);
  const nt = o.noiseTau ?? o.t60 / 5;
  const wash = noise(sr, dur, r, (t) => ad(0.001, nt)(t) + 0.6 * ad(0.0005, 0.02)(t));
  mix(y, filt(wash, sr, 'hp', o.hp ?? 4500, 0.7), 1, 0, o.noise ?? 0.7);
  return filt(y, sr, 'hp', Math.min(o.lo * 0.8, 3000));
}

/** Several hands landing a few milliseconds apart, then the room. */
export function clap(sr: number, dur: number, o: { f?: number; q?: number; tau?: number; hits?: number[]; tail?: number; seed?: string } = {}): Sig {
  const r = rng(o.seed ?? 'clap');
  const hits = o.hits ?? [0, 0.011, 0.021, 0.031];
  const last = hits[hits.length - 1];
  const y = silence(sr, dur);
  for (const h of hits) mix(y, noise(sr, 0.03, r, ad(0.0004, 0.004)), sr, h, 1);
  mix(y, noise(sr, dur - last, r, ad(0.001, o.tau ?? 0.07)), sr, last, o.tail ?? 0.55);
  const f = o.f ?? 1150;
  return layer(sr, dur, [filt(y, sr, 'bp', f, o.q ?? 1.3), 1.6], [filt(y, sr, 'hp', 2500), 0.22]);
}
/** Two square waves through a band-pass. */
export const cowbell = (sr: number, dur: number, f1 = 540, f2 = 800, tau = 0.09): Sig => {
  const env = (t: number): number => 0.55 * ad(0.0005, 0.012)(t) + 0.45 * ad(0.0005, tau)(t);
  return filt(layer(sr, dur, [osc(sr, dur, f1, { wave: 'square', amp: env })], [osc(sr, dur, f2, { wave: 'square', amp: env })]), sr, 'bp', f2 * 1.1, 1.2);
};
export const shaker = (sr: number, dur: number, f = 6500, attack = 0.02, tau = 0.03, seed = 'shaker'): Sig => {
  const r = rng(seed);
  const grains = silence(sr, dur);
  const env = ad(attack, tau);
  for (let i = 0; i < grains.length; i++) if (r() < 0.12) grains[i] = (r() * 2 - 1) * env(i / sr) * 2.5;
  return filt(filt(grains, sr, 'bp', f, 1.1), sr, 'hp', f * 0.55);
};
/** Short resonant knock: rimshots, claves, wood blocks. */
export const knock = (sr: number, dur: number, modes: Mode[], click = 0.5, seed = 'knock'): Sig =>
  layer(sr, dur, [modal(sr, dur, modes)], [filt(noise(sr, 0.012, rng(seed), ad(0.0002, 0.0015)), sr, 'hp', 1800), click]);
export const tambourine = (sr: number, dur: number, seed = 'tamb', tau = 0.09): Sig => {
  const r = rng(seed);
  const y = silence(sr, dur);
  for (let i = 0; i < 9; i++) {
    const at = i === 0 ? 0 : r() ** 1.6 * 0.09;
    const f = pick(r, 5200, 11500);
    mix(y, modal(sr, dur - at, [[f, 0.5, tau * 5 * pick(r, 0.6, 1.2)], [f * 1.31, 0.35, tau * 4], [f * 0.77, 0.25, tau * 3]]), sr, at, i === 0 ? 1 : pick(r, 0.3, 0.8));
  }
  mix(y, filt(noise(sr, dur, r, ad(0.0006, tau * 0.7)), sr, 'hp', 6500), 1, 0, 0.5);
  return y;
};
/** Finger snap: a tight double impulse in the hollow of the hand. */
export const snap = (sr: number, dur: number, f = 2100): Sig => {
  const r = rng('snap');
  const y = layer(sr, dur, [noise(sr, 0.05, r, ad(0.0003, 0.005)), 1], [noise(sr, dur, r, ad(0.0005, 0.02)), 0.3, 0.009]);
  return layer(sr, dur, [filt(y, sr, 'bp', f, 3.2), 2.2], [filt(y, sr, 'hp', 4500), 0.2]);
};

/** NES style noise: a shift register clocked at rate Hz. Short mode sounds metallic. */
export function lfsr(sr: number, dur: number, rate: Ctl, a: Ctl, short = false): Sig {
  const out = silence(sr, dur);
  const c = curve(rate, sr, out.length);
  const e = curve(a, sr, out.length);
  let reg = 1, acc = 0;
  for (let i = 0; i < out.length; i++) {
    acc += c[i] / sr;
    let sum = 0, n = 0;
    do {
      if (acc >= 1) {
        acc -= 1;
        const bit = (reg ^ (reg >> (short ? 6 : 1))) & 1;
        reg = (reg >> 1) | (bit << 14);
      }
      sum += reg & 1 ? 1 : -1;
      n++;
    } while (acc >= 1);
    out[i] = (sum / n) * e[i];
  }
  return out;
}
/** 4-bit volume steps at 60 Hz, like a console sound chip. */
export const chipEnv = (dur: number, level = 1, pow = 1) => (t: number): number =>
  (level * Math.ceil(15 * Math.max(0, 1 - Math.floor(t * 60) / 60 / dur) ** pow)) / 15;

/* ---------- mouth ---------- */

/** Unvoiced breath burst shaped at a frequency: t, k, s, sh, ts. */
export const hiss = (sr: number, dur: number, f: number, q: number, a: Ctl, seed = 'hiss'): Sig =>
  filt(noise(sr, dur, rng(seed), a), sr, 'bp', f, q);
/** Voiced syllable. */
export const syll = (sr: number, dur: number, f0: Ctl, path: [number, Vowel][], a: Ctl, scale = 1, seed = 'syll', breath = 0.04): Sig =>
  tract(glottis(sr, dur, f0, rng(seed), { amp: a, breath, oq: 0.55 }), sr, path, scale);

/* ---------- processing ---------- */

/** Worn sampler: dull, wobbly, saturated. */
export const dusty = (x: Sig, sr: number, cut = 5200): Sig => {
  const r = rng('dust');
  const y = filt(crush(drive(x, 1.6), sr, 22050, 10), sr, 'lp', cut, 0.8);
  const n = noise(sr, x.length / sr, r, 0.006, 'pink');
  return mix(y, n);
};
/** Eighties gate: a big wash that is chopped off instead of fading. */
export const gateEnv = (hold: number, close = 0.03) => line([0, 1], [hold * 0.6, 0.75], [hold, 0.6], [hold + close, 0]);
export const fold = (x: Sig, k: number): Sig => shape(x, (v) => Math.sin(v * k));
export const pots = (r: Rand, f: number, n: number, t60: number, spread = 1.32): Mode[] =>
  Array.from({ length: n }, (_, i): Mode => [f * spread ** i * pick(r, 0.94, 1.07), 1 / (1 + i * 0.35), t60 / (1 + i * 0.28)]);
/** Clanging sheet of metal, seeded so each object has its own set of modes. */
export const plateHit = (sr: number, d: number, seed: string, f: number, n: number, t60: number): Sig => modal(sr, d, pots(rng(seed), f, n, t60, 1.24), rng(seed));
export const drop = (a: number, b: number, time: number) => xline([0, a], [time, b]);
