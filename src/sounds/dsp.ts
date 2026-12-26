/**
 * Sample-level DSP toolkit. Everything here is pure: a sample rate goes in, Float32Arrays come out.
 * Controls are plain numbers or functions of time in seconds, evaluated at control rate and interpolated.
 */
export type Sig = Float32Array;
export type Stereo = [Sig, Sig];
export type Ctl = number | ((t: number) => number);
export type Rand = () => number;

const TAU = Math.PI * 2;
const STEP = 16;

/* ---------- basics ---------- */

/** Seeded random 0..1, so every render of a sound is identical. */
export function rng(seed: number | string): Rand {
  let s = 2166136261;
  for (const c of String(seed)) s = Math.imul(s ^ c.charCodeAt(0), 16777619);
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
/** Random in lo..hi. */
export const pick = (r: Rand, lo: number, hi: number): number => lo + (hi - lo) * r();
export const mtof = (m: number): number => 440 * 2 ** ((m - 69) / 12);
export const semi = (s: number): number => 2 ** (s / 12);
export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);
export const silence = (sr: number, dur: number): Sig => new Float32Array(Math.ceil(sr * dur));

/** Expands a control into one value per sample. */
export function curve(c: Ctl, sr: number, n: number): Sig {
  const out = new Float32Array(n);
  if (typeof c === 'number') return out.fill(c);
  let a = c(0);
  for (let i = 0; i < n; i += STEP) {
    const b = c((i + STEP) / sr);
    const d = (b - a) / STEP;
    const end = Math.min(STEP, n - i);
    for (let j = 0; j < end; j++) out[i + j] = a + d * j;
    a = b;
  }
  return out;
}

/* ---------- control shapes ---------- */

type Point = [t: number, v: number];
function segments(points: Point[], blend: (a: number, b: number, k: number) => number) {
  return (t: number): number => {
    if (t <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      if (t < points[i][0]) {
        const [t0, a] = points[i - 1];
        const [t1, b] = points[i];
        return blend(a, b, (t - t0) / (t1 - t0));
      }
    }
    return points[points.length - 1][1];
  };
}
/** Straight lines through points. */
export const line = (...p: Point[]) => segments(p, (a, b, k) => a + (b - a) * k);
/** Eased (cosine) curves through points: natural for pitch and formant glides. */
export const ease = (...p: Point[]) => segments(p, (a, b, k) => a + (b - a) * (0.5 - 0.5 * Math.cos(Math.PI * k)));
/** Exponential curves through positive points. */
export const xline = (...p: Point[]) => segments(p, (a, b, k) => a * (b / a) ** k);
/** Linear attack then exponential decay with time constant tau. */
export const ad = (attack: number, tau: number, level = 1) => (t: number): number =>
  level * (t < attack ? t / attack : Math.exp(-(t - attack) / tau));
/** Attack, hold, release envelope with smooth edges. */
export const ahr = (attack: number, hold: number, release: number, level = 1) =>
  ease([0, 0], [attack, level], [attack + hold, level], [attack + hold + release, 0]);
export const vib = (f: number, rate: number, cents: number, delay = 0) => (t: number): number =>
  f * 2 ** ((cents / 1200) * Math.sin(TAU * rate * t) * clamp((t - delay) * 4, 0, 1));
/** Smooth random wander around 0 in -1..1, for organic drift. */
export function wander(r: Rand, rate: number): (t: number) => number {
  const v = Array.from({ length: 512 }, () => r() * 2 - 1);
  return (t) => {
    const x = t * rate;
    const i = Math.floor(x);
    const k = 0.5 - 0.5 * Math.cos(Math.PI * (x - i));
    return v[i & 511] * (1 - k) + v[(i + 1) & 511] * k;
  };
}

/* ---------- sources ---------- */

export type Wave = 'sine' | 'saw' | 'square' | 'tri';
const blep = (p: number, dp: number): number => {
  if (p < dp) { const x = p / dp; return x + x - x * x - 1; }
  if (p > 1 - dp) { const x = (p - 1) / dp; return x * x + x + x + 1; }
  return 0;
};
export interface OscOpts { wave?: Wave; amp?: Ctl; pw?: number; phase?: number; /** phase modulation in cycles */ pm?: Sig }
export function osc(sr: number, dur: number, f: Ctl, o: OscOpts = {}): Sig {
  const out = silence(sr, dur);
  const n = out.length;
  const fr = curve(f, sr, n);
  const amp = curve(o.amp ?? 1, sr, n);
  const wave = o.wave ?? 'sine';
  const pw = o.pw ?? 0.5;
  let p = o.phase ?? 0;
  for (let i = 0; i < n; i++) {
    const dp = Math.min(0.49, Math.abs(fr[i]) / sr);
    let q = o.pm ? p + (o.pm[i] ?? 0) : p;
    q -= Math.floor(q);
    let y: number;
    if (wave === 'sine') y = Math.sin(TAU * q);
    else if (wave === 'saw') y = 2 * q - 1 - blep(q, dp);
    else if (wave === 'square') {
      let q2 = q + 1 - pw;
      q2 -= Math.floor(q2);
      y = (q < pw ? 1 : -1) + blep(q, dp) - blep(q2, dp);
    } else y = 1 - 4 * Math.abs(((q + 0.25) % 1) - 0.5);
    out[i] = y * amp[i];
    p += dp;
    if (p >= 1) p -= 1;
  }
  return out;
}

export type NoiseColor = 'white' | 'pink' | 'brown';
export function noise(sr: number, dur: number, r: Rand, amp: Ctl = 1, color: NoiseColor = 'white'): Sig {
  const out = silence(sr, dur);
  const a = curve(amp, sr, out.length);
  let b0 = 0, b1 = 0, b2 = 0, br = 0;
  for (let i = 0; i < out.length; i++) {
    const w = r() * 2 - 1;
    let y = w;
    if (color === 'pink') {
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      y = (b0 + b1 + b2 + w * 0.1848) * 0.22;
    } else if (color === 'brown') {
      br = br * 0.996 + w * 0.06;
      y = br;
    }
    out[i] = y * a[i];
  }
  return out;
}

export interface GlottisOpts {
  amp?: Ctl;
  /** open quotient: small = pressed and buzzy, large = soft and breathy */
  oq?: number;
  jitter?: number;
  shimmer?: number;
  breath?: Ctl;
  /** 0..1: every other pulse weaker, which reads as growl or croak */
  rough?: Ctl;
}
/** Vocal-fold pulse train (differentiated Rosenberg pulse) with human irregularity and breath noise. */
export function glottis(sr: number, dur: number, f0: Ctl, r: Rand, o: GlottisOpts = {}): Sig {
  const out = silence(sr, dur);
  const n = out.length;
  const f = curve(f0, sr, n);
  const amp = curve(o.amp ?? 1, sr, n);
  const breath = curve(o.breath ?? 0.03, sr, n);
  const rough = curve(o.rough ?? 0, sr, n);
  const oq = o.oq ?? 0.6;
  const tp = oq * 0.68;
  const tn = oq - tp;
  const jit = o.jitter ?? 0.01;
  const shim = o.shimmer ?? 0.05;
  let p = 0, cyc = 0, fj = 1, aj = 1;
  for (let i = 0; i < n; i++) {
    const dp = Math.min(0.4, (Math.max(1, f[i]) * fj) / sr);
    let g = 0;
    let flow = 0;
    if (p < tp) { g = 0.5 * Math.sin((Math.PI * p) / tp) * (tn / tp); flow = p / tp; }
    else if (p < oq) { g = -Math.sin(((Math.PI / 2) * (p - tp)) / tn); flow = 1; }
    const e = p - oq;
    if (e >= 0 && e < dp) { const x = e / dp; g -= 0.5 * (1 - x) * (1 - x); }
    out[i] = (g * aj * (cyc & 1 ? 1 - rough[i] : 1) + (r() * 2 - 1) * breath[i] * (0.35 + flow)) * amp[i];
    p += dp;
    if (p >= 1) {
      p -= 1;
      cyc++;
      fj = 1 + (r() * 2 - 1) * jit;
      aj = 1 - r() * shim;
    }
  }
  return out;
}

export type Mode = [freq: number, amp: number, t60: number, attack?: number];
/** Bank of decaying sines: bells, bars, plates, pots. */
export function modal(sr: number, dur: number, modes: Mode[], r?: Rand): Sig {
  const out = silence(sr, dur);
  for (const [f, a, t60, attack] of modes) {
    if (f >= sr * 0.46 || f <= 0) continue;
    const w = (TAU * f) / sr;
    const d = 10 ** (-3 / (t60 * sr));
    const n = Math.min(out.length, Math.ceil(t60 * 1.35 * sr));
    const c = 2 * d * Math.cos(w);
    const d2 = d * d;
    const ph = r ? r() * 0.6 : 0;
    let y1 = a * Math.sin(ph - w) / d;
    let y2 = a * Math.sin(ph - 2 * w) / d2;
    const at = (attack ?? 0) * sr;
    for (let i = 0; i < n; i++) {
      const y = c * y1 - d2 * y2;
      y2 = y1;
      y1 = y;
      out[i] += i < at ? y * (0.5 - 0.5 * Math.cos((Math.PI * i) / at)) : y;
    }
  }
  return out;
}

export interface PluckOpts {
  t60: number;
  /** 0..0.5, high frequency loss per round trip */
  damp?: number;
  /** excitation brightness 0..1 */
  bright?: number;
  /** where the string is plucked, 0..0.5 of its length */
  pos?: number;
  /** jawari style bridge buzz */
  buzz?: number;
  /** pitch multiplier over time, for bends */
  bend?: (t: number) => number;
}
/** Extended Karplus-Strong string, tuned with a fractional delay. */
export function pluck(sr: number, dur: number, f: number, r: Rand, o: PluckOpts): Sig {
  const out = silence(sr, dur);
  const damp = o.damp ?? 0.3;
  const w = (TAU * f) / sr;
  const filterDelay = Math.atan2(damp * Math.sin(w), 1 - damp + damp * Math.cos(w)) / w;
  const mag = Math.hypot(1 - damp + damp * Math.cos(w), damp * Math.sin(w));
  const g = Math.min(0.99995, 10 ** (-3 / (f * o.t60)) / mag);
  const period = sr / f;
  const size = Math.ceil(period * 2.2) + 8;
  const line2 = new Float32Array(size);
  const burst = Math.max(4, Math.round(period));
  const exc = new Float32Array(burst);
  const k = 0.04 + 0.96 * (o.bright ?? 0.6) ** 1.5;
  let lp = 0, lp2 = 0, mean = 0;
  for (let i = 0; i < burst * 2; i++) {
    lp += k * (r() * 2 - 1 - lp);
    lp2 += Math.min(1, k * 1.5) * (lp - lp2);
    if (i >= burst) { exc[i - burst] = lp2; mean += lp2 / burst; }
  }
  const comb = Math.max(1, Math.round(period * (o.pos ?? 0.18)));
  let peak = 1e-6;
  const shaped = exc.map((x, i) => x - mean - (exc[(i - comb + burst) % burst] - mean));
  for (const x of shaped) peak = Math.max(peak, Math.abs(x));
  const bend = o.bend ? curve(o.bend, sr, out.length) : null;
  let head = 0, x1 = 0;
  for (let i = 0; i < out.length; i++) {
    let delay = (bend ? period / bend[i] : period) - filterDelay;
    if (o.buzz) delay -= Math.max(0, x1) * o.buzz * Math.min(6, period * 0.03);
    // Cubic (Catmull-Rom) read keeps the highs that linear interpolation would eat.
    let pos = head - delay;
    while (pos < 0) pos += size;
    const i1 = Math.floor(pos);
    const fr = pos - i1;
    const a = line2[(i1 - 1 + size) % size], b = line2[i1 % size], c = line2[(i1 + 1) % size], d = line2[(i1 + 2) % size];
    const x = b + 0.5 * fr * (c - a + fr * (2 * a - 5 * b + 4 * c - d + fr * (3 * (b - c) + d - a)));
    const y = (i < burst ? shaped[i] / peak : 0) + g * ((1 - damp) * x + damp * x1);
    x1 = x;
    line2[head] = y;
    head = head + 1 === size ? 0 : head + 1;
    out[i] = y;
  }
  return out;
}

/* ---------- processors (all return a new signal unless noted) ---------- */

export type FilterMode = 'lp' | 'hp' | 'bp' | 'notch';
/** State variable filter; stays stable while the cutoff moves fast. Band-pass has unity peak gain. */
export function filt(x: Sig, sr: number, mode: FilterMode, f: Ctl, q: Ctl = 0.707): Sig {
  const out = new Float32Array(x.length);
  const moving = typeof f !== 'number' || typeof q !== 'number';
  let s1 = 0, s2 = 0, g = 0, k = 1, a1 = 0;
  for (let i = 0; i < x.length; i++) {
    if (i === 0 || (moving && i % STEP === 0)) {
      const t = i / sr;
      g = Math.tan(Math.PI * clamp((typeof f === 'number' ? f : f(t)) / sr, 0.0003, 0.47));
      k = 1 / Math.max(0.1, typeof q === 'number' ? q : q(t));
      a1 = 1 / (1 + g * (g + k));
    }
    const v3 = x[i] - s2;
    const v1 = a1 * (s1 + g * v3);
    const v2 = s2 + g * v1;
    s1 = 2 * v1 - s1;
    s2 = 2 * v2 - s2;
    out[i] = mode === 'lp' ? v2 : mode === 'bp' ? k * v1 : mode === 'hp' ? x[i] - k * v1 - v2 : x[i] - k * v1;
  }
  return out;
}
/** Boost around a frequency: x + gain * bandpass. */
export function peakEq(x: Sig, sr: number, f: Ctl, q: number, gain: number): Sig {
  const b = filt(x, sr, 'bp', f, q);
  for (let i = 0; i < b.length; i++) b[i] = x[i] + gain * b[i];
  return b;
}
export function amp(x: Sig, sr: number, a: Ctl): Sig {
  const c = curve(a, sr, x.length);
  for (let i = 0; i < c.length; i++) c[i] *= x[i];
  return c;
}
/** Waveshaper. */
export const shape = (x: Sig, fn: (v: number) => number): Sig => x.map(fn);
/** Saturation relative to the signal's own peak, so an amount always means the same colour. */
export const drive = (x: Sig, amount: number): Sig => { const g = amount / (peakOf(x) || 1); const k = 1 / Math.tanh(amount); return x.map((v) => Math.tanh(v * g) * k); };
/** Sample-rate and bit-depth reduction. */
export function crush(x: Sig, sr: number, rate: number, bits: number): Sig {
  const out = new Float32Array(x.length);
  const q = 2 ** (bits - 1);
  let acc = 1, h = 0;
  for (let i = 0; i < x.length; i++) {
    acc += rate / sr;
    if (acc >= 1) { acc -= 1; h = Math.round(x[i] * q) / q; }
    out[i] = h;
  }
  return out;
}
/** Adds src into dst at a time offset, in place. */
export function mix(dst: Sig, src: Sig, sr = 1, at = 0, gain = 1): Sig {
  const o = Math.round(at * sr);
  const n = Math.min(src.length, dst.length - o);
  for (let i = Math.max(0, -o); i < n; i++) dst[i + o] += src[i] * gain;
  return dst;
}
/** Sums [signal, gain, time] layers into a fresh buffer of the given length. */
export function layer(sr: number, dur: number, ...parts: [x: Sig, gain?: number, at?: number][]): Sig {
  const out = silence(sr, dur);
  for (const [x, g = 1, at = 0] of parts) mix(out, x, sr, at, g);
  return out;
}
/** Resamples by a moving speed: tape stops, scratches, wow. Speed may be negative. */
export function varispeed(x: Sig, sr: number, dur: number, speed: Ctl, start = 0): Sig {
  const out = silence(sr, dur);
  const s = curve(speed, sr, out.length);
  let p = start * sr;
  for (let i = 0; i < out.length; i++) {
    const j = Math.floor(p);
    const k = p - j;
    if (j >= 0 && j + 1 < x.length) out[i] = x[j] * (1 - k) + x[j + 1] * k;
    p += s[i];
  }
  return out;
}
export const reverse = (x: Sig): Sig => x.slice().reverse();
export const peakOf = (x: Sig): number => { let p = 0; for (const v of x) { const a = v < 0 ? -v : v; if (a > p) p = a; } return p; };
/** Scales to a peak, in a new buffer. */
export const norm = (x: Sig, to = 1): Sig => { const g = to / (peakOf(x) || 1); return x.map((v) => v * g); };

/* ---------- voice ---------- */

export type Vowel = 'a' | 'e' | 'i' | 'o' | 'u' | 'ae' | 'uh' | 'er' | 'm' | 'aw';
const FORMANTS: Record<Vowel, [number, number, number, number]> = {
  a: [760, 1180, 2500, 3500], e: [530, 1840, 2520, 3500], i: [290, 2300, 3050, 3700], o: [480, 820, 2450, 3350],
  u: [310, 800, 2250, 3250], ae: [690, 1700, 2450, 3500], uh: [620, 1200, 2450, 3400], er: [480, 1350, 1700, 3300],
  m: [240, 950, 2150, 3000], aw: [600, 900, 2500, 3400],
};
/** Cascade of vocal-tract resonances moving through vowels. scale above 1 = smaller creature. */
export function tract(x: Sig, sr: number, path: [t: number, v: Vowel][], scale: Ctl = 1, tight = 1): Sig {
  const bw = [75, 95, 140, 220];
  let y = x;
  for (let k = 0; k < 4; k++) {
    const f = ease(...path.map(([t, v]): Point => [t, FORMANTS[v][k]]));
    const s = typeof scale === 'number' ? () => scale : scale;
    y = filt(y, sr, 'lp', (t) => f(t) * s(t), (t) => clamp(f(t) / (bw[k] * (1 + f(t) / 4000)) * tight, 0.7, 14));
  }
  return y;
}

/* ---------- space ---------- */

/** Compact Schroeder/Moorer room; returns the wet signal only, decorrelated in stereo. */
export function room(x: Sig, sr: number, dur: number, t60: number, damp = 0.35, size = 1): Stereo {
  const combs = [0.0297, 0.0371, 0.0411, 0.0437, 0.0331];
  const passes = [0.005, 0.0017, 0.0126];
  return [0, 0.00057].map((spread) => {
    const out = silence(sr, dur);
    for (const c of combs) {
      const d = Math.max(8, Math.round((c + spread) * size * sr));
      const g = 10 ** ((-3 * d) / (sr * t60));
      const b = new Float32Array(d);
      let lp = 0, h = 0;
      for (let i = 0; i < out.length; i++) {
        const y = b[h];
        lp += (1 - damp) * (y - lp);
        b[h] = (i < x.length ? x[i] : 0) + g * lp;
        h = h + 1 === d ? 0 : h + 1;
        out[i] += y * 0.2;
      }
    }
    for (const c of passes) {
      const d = Math.max(4, Math.round((c + spread) * sr));
      const b = new Float32Array(d);
      let h = 0;
      for (let i = 0; i < out.length; i++) {
        const y = b[h] - 0.6 * out[i];
        b[h] = out[i] + 0.6 * y;
        out[i] = y;
        h = h + 1 === d ? 0 : h + 1;
      }
    }
    return out;
  }) as Stereo;
}
/** Dry in the middle, room around it. */
export function inRoom(x: Sig, sr: number, dur: number, wet: number, t60: number, damp = 0.35, size = 1): Stereo {
  const [l, r] = room(x, sr, dur, t60, damp, size);
  const out: Stereo = [silence(sr, dur), silence(sr, dur)];
  mix(out[0], x); mix(out[0], l, 1, 0, wet);
  mix(out[1], x); mix(out[1], r, 1, 0, wet);
  return out;
}
/** Adds a mono source into a stereo bed with equal-power panning, -1..1. */
export function place(bed: Stereo, x: Sig, sr: number, at: number, pan: number, gain = 1): void {
  const a = ((pan + 1) * Math.PI) / 4;
  mix(bed[0], x, sr, at, gain * Math.cos(a) * 1.2);
  mix(bed[1], x, sr, at, gain * Math.sin(a) * 1.2);
}
export const stereo = (sr: number, dur: number): Stereo => [silence(sr, dur), silence(sr, dur)];

/* ---------- finishing ---------- */

/** Loudest 80 ms, roughly weighted for the ear (less bass, more presence). */
export function loudness(ch: Sig[], sr: number): number {
  const win = Math.round(sr * 0.08);
  const hop = win >> 1;
  const sums = new Float32Array(Math.ceil(ch[0].length / hop) + 2);
  const a = Math.exp((-TAU * 130) / sr);
  const b = Math.exp((-TAU * 1800) / sr);
  for (const x of ch) {
    let lo = 0, hi = 0;
    for (let i = 0; i < x.length; i++) {
      lo = a * lo + (1 - a) * x[i];
      const h = x[i] - lo;
      hi = b * hi + (1 - b) * h;
      const w = hi + 1.5 * (h - hi);
      sums[(i / hop) | 0] += (w * w) / ch.length;
    }
  }
  let best = 0;
  for (let i = 0; i + 1 < sums.length; i++) best = Math.max(best, sums[i] + sums[i + 1]);
  return Math.sqrt(best / win);
}
/**
 * Matches perceived level between sounds, keeps peaks in 0.38..0.9 and fades the last moments to silence.
 * Very spiky sounds get up to 5 dB of soft limiting rather than ending up quiet; very dense ones that start
 * at once (square waves) keep a punchy first few milliseconds and sit lower after it, rather than ending up loud.
 */
export function finish(x: Sig | Stereo, sr: number, target = 0.17, tail = 0.03): Sig[] {
  const ch = x instanceof Float32Array ? [x] : x;
  const n = ch[0].length;
  const peak = Math.max(...ch.map(peakOf)) || 1;
  const fair = (target / (loudness(ch, sr) || 1)) * peak;
  const punch = fair < 0.38 && Math.max(...ch.map((c) => peakOf(c.subarray(0, Math.round(0.006 * sr))))) > peak * 0.85 ? clamp(0.4 / fair, 1, 2.7) : 1;
  const want = clamp(fair, (punch > 1 ? 0.4 : 0.38) / punch, 0.9 * 1.8);
  const g = want / peak;
  const punchHold = Math.round(0.007 * sr);
  const punchFall = 0.006 * sr;
  const over = want > 0.9;
  const knee = 0.5;
  const fade = Math.min(n, Math.round(Math.max(tail, 0.004) * sr));
  return ch.map((c) => {
    const out = new Float32Array(n);
    let dcX = 0, dcY = 0;
    const r = 1 - (TAU * 8) / sr;
    for (let i = 0; i < n; i++) {
      const raw = c[i] * g * (punch === 1 ? 1 : 1 + (punch - 1) * (i < punchHold ? 1 : Math.exp(-(i - punchHold) / punchFall)));
      dcY = raw - dcX + r * dcY;
      dcX = raw;
      let y = dcY;
      const m = Math.abs(y);
      if (over && m > knee) y = Math.sign(y) * (knee + (0.9 - knee) * Math.tanh((m - knee) / (0.9 - knee)));
      const left = n - 1 - i;
      out[i] = left < fade ? y * (0.5 - 0.5 * Math.cos((Math.PI * left) / fade)) : y;
    }
    return out;
  });
}
