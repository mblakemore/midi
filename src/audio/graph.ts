import type { MasterSettings, Project, RepeatRate, Track } from '../types';
import {
  ceilingCurve, clamp, djFilter, makeImpulse, panCompensation, rateSeconds, stepCurve, tanhCurve,
} from './dsp';
import { LIMITER_LOOKAHEAD, loadWorklets, worklet } from './worklets';

const TAU = 0.015; // parameter smoothing; reaches the target in about 60 ms with no zipper noise
const TRIM = 1.1; // level into the limiter: full demo songs peak just under it, only the loudest hits touch it
const DRIVE_RANGE = 12;
const DEAF_MS = 45;

/** Glide to a value. Safe to call on every frame of a drag. */
export function glide(p: AudioParam, value: number, at: number, tau = TAU): void {
  p.cancelScheduledValues(at);
  p.setTargetAtTime(value, at, tau);
}
/** Freeze a moving parameter where it is, so a new ramp starts without a jump. */
export function hold(p: AudioParam, at: number): void {
  if (typeof p.cancelAndHoldAtTime === 'function') p.cancelAndHoldAtTime(at);
  else { const v = p.value; p.cancelScheduledValues(at); p.setValueAtTime(v, at); }
}

const stereo = (n: AudioNode): void => { n.channelCount = 2; n.channelCountMode = 'explicit'; };
const gainNode = (ctx: BaseAudioContext, value: number): GainNode => { const g = ctx.createGain(); g.gain.value = value; return g; };

/** Reads a peak from an analyser with a meter-like fall. */
class Meter {
  readonly node: AnalyserNode;
  private data: Float32Array<ArrayBuffer>;
  private last = 0;
  private at = 0;
  constructor(ctx: BaseAudioContext) {
    this.node = ctx.createAnalyser();
    this.node.fftSize = 1024;
    this.data = new Float32Array(1024);
  }
  read(): number {
    this.node.getFloatTimeDomainData(this.data);
    let peak = 0;
    for (const x of this.data) { const a = Math.abs(x); if (a > peak) peak = a; }
    const now = performance.now();
    this.last = Math.max(peak, this.last * Math.exp(-(now - this.at) / 130));
    this.at = now;
    return this.last < 1e-4 ? 0 : Math.min(1, this.last);
  }
}

/** One mixer channel. Voices connect to input; per-voice extra sends connect to reverbIn and delayIn, which follow the fader too. */
export class Strip {
  readonly input: GainNode;
  readonly reverbIn: GainNode;
  readonly delayIn: GainNode;
  private pan: StereoPannerNode;
  private reverbSend: GainNode;
  private delaySend: GainNode;
  private meter: Meter | null;
  private seen: Record<string, number> = {};

  constructor(private g: MixGraph, private fresh = true) {
    const { ctx } = g;
    this.input = gainNode(ctx, 0); stereo(this.input);
    this.pan = ctx.createStereoPanner();
    this.reverbSend = gainNode(ctx, 0); this.delaySend = gainNode(ctx, 0);
    this.reverbIn = gainNode(ctx, 0); this.delayIn = gainNode(ctx, 0);
    this.input.connect(this.pan).connect(g.mix);
    this.pan.connect(this.reverbSend).connect(g.reverb.input);
    this.pan.connect(this.delaySend).connect(g.delay.input);
    this.reverbIn.connect(g.reverb.input);
    this.delayIn.connect(g.delay.input);
    this.meter = g.live ? new Meter(ctx) : null;
    if (this.meter) this.input.connect(this.meter.node);
  }

  private to(name: string, p: AudioParam, value: number): void {
    if (this.seen[name] === value) return;
    this.seen[name] = value;
    if (this.fresh) p.value = value; else glide(p, value, this.g.ctx.currentTime);
  }

  update(o: { volume: number; pan: number; reverb: number; delay: number; audible: boolean }): void {
    const level = o.audible ? clamp(o.volume, 0, 2) : 0, pan = clamp(o.pan, -1, 1);
    this.to('in', this.input.gain, level * panCompensation(pan));
    this.to('pan', this.pan.pan, pan);
    this.to('rev', this.reverbSend.gain, clamp(o.reverb, 0, 1));
    this.to('del', this.delaySend.gain, clamp(o.delay, 0, 1));
    this.to('vrev', this.reverbIn.gain, level);
    this.to('vdel', this.delayIn.gain, level);
    this.fresh = false;
  }

  level(): number { return this.meter?.read() ?? 0; }

  dispose(): void {
    for (const p of [this.input, this.reverbIn, this.delayIn]) glide(p.gain, 0, this.g.ctx.currentTime, 0.005);
    setTimeout(() => {
      for (const n of [this.input, this.pan, this.reverbSend, this.delaySend, this.reverbIn, this.delayIn]) n.disconnect();
    }, 80);
  }
}

/** Convolution room. Changing size cross-fades to a new one; flush drops the ringing tail. */
class Reverb {
  readonly input: GainNode;
  readonly output: GainNode;
  private now: { conv: ConvolverNode; fade: GainNode } | null = null;
  private size = -1;
  private timer: ReturnType<typeof setTimeout> | undefined;
  constructor(private ctx: BaseAudioContext, level: number) {
    this.input = gainNode(ctx, 1); this.output = gainNode(ctx, level);
  }
  setSize(size: number): void {
    const s = Math.round(clamp(size, 0, 1) * 40) / 40;
    if (s === this.size) return;
    const first = this.size < 0;
    this.size = s;
    clearTimeout(this.timer);
    if (first) this.swap(makeImpulse(this.ctx, s), 0);
    else this.timer = setTimeout(() => this.swap(makeImpulse(this.ctx, s), 0.06), 90);
  }
  flush(): void { if (this.now?.conv.buffer) this.swap(this.now.conv.buffer, 0.005, true); }
  private swap(buffer: AudioBuffer, tau: number, deaf = false): void {
    const { ctx } = this, conv = ctx.createConvolver(), fade = gainNode(ctx, tau ? 0 : 1), old = this.now;
    conv.buffer = buffer;
    conv.connect(fade).connect(this.output);
    // After a panic the new room stays deaf until the stopped voices have faded, or it would ring with their last moments.
    if (deaf) setTimeout(() => { if (this.now?.conv === conv) this.input.connect(conv); }, DEAF_MS); else this.input.connect(conv);
    if (tau) glide(fade.gain, 1, ctx.currentTime, tau);
    this.now = { conv, fade };
    if (!old) return;
    try { this.input.disconnect(old.conv); } catch { /* replaced while still deaf */ }
    glide(old.fade.gain, 0, ctx.currentTime, tau || 0.005);
    setTimeout(() => { old.conv.disconnect(); old.fade.disconnect(); }, tau * 8000 + 50);
  }
}

/** Ping-pong echo with darker repeats. */
class PingPong {
  readonly input: GainNode;
  readonly output: GainNode;
  private cell: { left: DelayNode; right: DelayNode; cross: GainNode; loop: GainNode; fade: GainNode; nodes: AudioNode[] };
  private time = 0.25;
  private feedback = 0.35;
  constructor(private ctx: BaseAudioContext, level: number) {
    this.input = gainNode(ctx, 1); this.input.channelCount = 1; this.input.channelCountMode = 'explicit';
    this.output = gainNode(ctx, level);
    this.cell = this.build();
    this.input.connect(this.cell.left);
  }
  private build() {
    const { ctx } = this, left = ctx.createDelay(4), right = ctx.createDelay(4), cross = gainNode(ctx, this.feedback), loop = gainNode(ctx, this.feedback), fade = gainNode(ctx, 1);
    const damp = ctx.createBiquadFilter(), thin = ctx.createBiquadFilter(), merge = ctx.createChannelMerger(2);
    damp.type = 'lowpass'; damp.frequency.value = 5200; damp.Q.value = -3;
    thin.type = 'highpass'; thin.frequency.value = 130; thin.Q.value = -3;
    left.delayTime.value = right.delayTime.value = this.time;
    left.connect(damp).connect(thin).connect(cross).connect(right).connect(loop).connect(left);
    left.connect(merge, 0, 0); right.connect(merge, 0, 1);
    merge.connect(fade).connect(this.output);
    return { left, right, cross, loop, fade, nodes: [left, right, cross, loop, fade, damp, thin, merge] };
  }
  set(time: number, feedback: number, smooth: boolean): void {
    const t = clamp(time, 0.01, 3.9), f = clamp(feedback, 0, 0.92), { left, right, cross, loop } = this.cell;
    if (t !== this.time) for (const d of [left, right]) { if (smooth) glide(d.delayTime, t, this.ctx.currentTime, 0.04); else d.delayTime.value = t; }
    if (f !== this.feedback) for (const g of [cross, loop]) { if (smooth) glide(g.gain, f, this.ctx.currentTime); else g.gain.value = f; }
    this.time = t; this.feedback = f;
  }
  flush(): void {
    const old = this.cell;
    try { this.input.disconnect(old.left); } catch { /* replaced while still deaf */ }
    glide(old.fade.gain, 0, this.ctx.currentTime, 0.005);
    setTimeout(() => { for (const n of old.nodes) n.disconnect(); }, 90);
    const cell = this.cell = this.build();
    setTimeout(() => { if (this.cell === cell) this.input.connect(cell.left); }, DEAF_MS);
  }
}

/** Nodes the momentary performance effects play with. Only built for live graphs. */
export interface FxNodes {
  punch: AudioWorkletNode | null;
  low: BiquadFilterNode; high: BiquadFilterNode; wobble: BiquadFilterNode;
  gate: GainNode; dry: GainNode;
  washIn: GainNode;
  echoIn: GainNode; echoOut: GainNode; echoDelay: DelayNode; echoLoop: GainNode;
  /** Echo and wash tails come back through here, so a panic can silence them. */
  returns: GainNode;
}

export interface GraphOptions {
  /** Meters, analyser and performance effects. */
  live: boolean;
  ceiling?: number;
  /** Stems: skip drive, crush and limiter so the parts still add up. */
  linear?: boolean;
}

export const PADS = 'pads', BACKING = 'backing', PREVIEW = 'preview';

/**
 * voices > strips > mix > drive > crush > DJ filter > performance FX > master volume > limiter > output
 *             \\ sends > reverb, delay > mix          previews join at master volume, metronome at the limiter
 */
export class MixGraph {
  readonly live: boolean;
  readonly mix: GainNode;
  readonly reverb: Reverb;
  readonly delay: PingPong;
  readonly click: GainNode;
  readonly output: GainNode;
  readonly analyser: AnalyserNode | null = null;
  readonly fx: FxNodes | null = null;
  /** Seconds the limiter holds the sound back. */
  readonly latency: number;
  private strips = new Map<string, Strip>();
  private preview: GainNode;
  private volume: GainNode;
  private low: BiquadFilterNode;
  private high: BiquadFilterNode;
  private driveDry: GainNode;
  private driveIn: GainNode;
  private driveWet: GainNode;
  private crushParam: AudioParam | null = null;
  private crushShaper: { dry: GainNode; wet: GainNode; shaper: WaveShaperNode } | null = null;
  private ceilingParam: AudioParam | null = null;
  private limitShaper: WaveShaperNode | null = null;
  private masterMeter: Meter | null = null;
  private master: MasterSettings | null = null;
  private crushBoost = 0;
  private seen = new Map<AudioParam, number>();

  static async create(ctx: BaseAudioContext, o: GraphOptions): Promise<MixGraph> {
    return new MixGraph(ctx, o, await loadWorklets(ctx));
  }

  private constructor(readonly ctx: BaseAudioContext, o: GraphOptions, readonly worklets: boolean) {
    this.live = o.live;
    const nyquist = ctx.sampleRate / 2;
    this.mix = gainNode(ctx, TRIM); stereo(this.mix);
    this.reverb = new Reverb(ctx, 0); this.delay = new PingPong(ctx, 0);
    this.reverb.output.connect(this.mix); this.delay.output.connect(this.mix);

    this.driveDry = gainNode(ctx, 1); this.driveIn = gainNode(ctx, 1 / DRIVE_RANGE); this.driveWet = gainNode(ctx, 0);
    const shaper = ctx.createWaveShaper(); shaper.curve = tanhCurve(DRIVE_RANGE);
    const driven = gainNode(ctx, 1); stereo(driven);
    let at: AudioNode = driven;
    if (o.linear) this.mix.connect(driven);
    else {
      this.mix.connect(this.driveDry).connect(driven);
      this.mix.connect(this.driveIn).connect(shaper).connect(this.driveWet).connect(driven);
      at = this.buildCrush(driven);
    }

    this.low = ctx.createBiquadFilter(); this.low.type = 'lowpass'; this.low.frequency.value = nyquist; this.low.Q.value = 3;
    this.high = ctx.createBiquadFilter(); this.high.type = 'highpass'; this.high.frequency.value = 0; this.high.Q.value = 3;
    at = at.connect(this.low).connect(this.high);
    this.volume = gainNode(ctx, 1); stereo(this.volume);
    if (o.live) { this.fx = this.buildFx(at); this.fx.dry.connect(this.volume); this.fx.returns.connect(this.volume); }
    else at.connect(this.volume);

    this.preview = gainNode(ctx, TRIM); stereo(this.preview); this.preview.connect(this.volume);
    this.click = gainNode(ctx, 1);
    this.output = gainNode(ctx, 1); stereo(this.output);
    const ceiling = clamp(o.ceiling ?? 0.95, 0.3, 1);
    if (o.linear) { this.volume.connect(this.output); this.latency = 0; }
    else if (worklets) {
      const lim = worklet(ctx, 'sj-limiter');
      this.ceilingParam = lim.parameters.get('ceiling')!; this.ceilingParam.value = ceiling;
      this.volume.connect(lim).connect(this.output); this.click.connect(lim);
      this.latency = (Math.round(ctx.sampleRate * LIMITER_LOOKAHEAD) - 1) / ctx.sampleRate;
    } else {
      // Native fallback: a fast compressor, its automatic make-up gain undone, then a curve that cannot pass the ceiling.
      const comp = ctx.createDynamicsCompressor(), clip = ctx.createWaveShaper(), range = 4;
      comp.threshold.value = -5; comp.knee.value = 3; comp.ratio.value = 20; comp.attack.value = 0.001; comp.release.value = 0.12;
      const makeup = Math.pow(Math.pow(10, (4.75 * 0.95) / 20), 0.6);
      clip.curve = ceilingCurve(ceiling, range); this.limitShaper = clip;
      this.volume.connect(comp).connect(gainNode(ctx, 1 / range / makeup)).connect(clip).connect(this.output); this.click.connect(comp);
      this.latency = 0.006;
    }
    if (o.live) {
      const a = ctx.createAnalyser(); a.fftSize = 2048; a.smoothingTimeConstant = 0.78;
      this.analyser = a; this.output.connect(a);
      this.masterMeter = new Meter(ctx); this.output.connect(this.masterMeter.node);
    }
  }

  private buildCrush(from: AudioNode): AudioNode {
    const { ctx } = this;
    if (this.worklets) {
      const node = worklet(ctx, 'sj-crush');
      this.crushParam = node.parameters.get('amount')!;
      return from.connect(node);
    }
    const dry = gainNode(ctx, 1), wet = gainNode(ctx, 0), shaper = ctx.createWaveShaper(), out = gainNode(ctx, 1);
    from.connect(dry).connect(out); from.connect(shaper).connect(wet).connect(out);
    this.crushShaper = { dry, wet, shaper };
    return out;
  }

  private buildFx(from: AudioNode): FxNodes {
    const { ctx } = this, nyquist = ctx.sampleRate / 2;
    const filter = (type: BiquadFilterType, frequency: number) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; return f; };
    const punch = this.worklets ? worklet(ctx, 'sj-punch') : null;
    const low = filter('lowpass', nyquist), high = filter('highpass', 0), wobble = filter('lowpass', nyquist);
    const gate = gainNode(ctx, 1), dry = gainNode(ctx, 1), returns = gainNode(ctx, 1);
    (punch ? from.connect(punch) : from).connect(low).connect(high).connect(wobble).connect(gate).connect(dry);

    const washIn = gainNode(ctx, 0), washThin = filter('highpass', 180), wash = new Reverb(ctx, 1.3);
    wash.setSize(0.85);
    gate.connect(washIn).connect(washThin).connect(wash.input); wash.output.connect(returns);

    const echoIn = gainNode(ctx, 1), echoOut = gainNode(ctx, 0), echoDelay = ctx.createDelay(4), echoLoop = gainNode(ctx, 0), echoThin = filter('highpass', 160);
    gate.connect(echoIn).connect(echoDelay).connect(echoThin).connect(echoLoop).connect(echoDelay);
    echoDelay.connect(echoOut).connect(returns);
    return { punch, low, high, wobble, gate, dry, washIn, echoIn, echoOut, echoDelay, echoLoop, returns };
  }

  private to(p: AudioParam, value: number, smooth: boolean, tau = TAU): void {
    if (this.seen.get(p) === value) return;
    this.seen.set(p, value);
    if (smooth) glide(p, value, this.ctx.currentTime, tau); else p.value = value;
  }

  /** Bring the whole mixer in line with a project. */
  apply(p: Project, smooth = true): void {
    const wanted = new Set([PADS, BACKING, ...p.tracks.map((t) => t.id)]);
    for (const [id, s] of this.strips) if (!wanted.has(id)) { s.dispose(); this.strips.delete(id); }
    const solo = p.tracks.some((t) => t.solo);
    const strip = (id: string): Strip => {
      let s = this.strips.get(id);
      if (!s) this.strips.set(id, (s = new Strip(this)));
      return s;
    };
    for (const t of p.tracks) strip(t.id).update({ ...t, audible: isAudible(t, solo) });
    // What you play by hand always sounds; solo means "this track alone", so it hushes the backing.
    strip(PADS).update({ volume: p.padsVolume, pan: 0, reverb: 0, delay: 0, audible: true });
    strip(BACKING).update({ volume: p.backing.volume, pan: 0, reverb: 0, delay: 0, audible: !solo });
    this.applyMaster(p.master, p.bpm, smooth);
  }

  private applyMaster(m: MasterSettings, bpm: number, smooth: boolean): void {
    this.master = m;
    const { low, high } = djFilter(m.filter, this.ctx.sampleRate / 2), drive = clamp(m.drive, 0, 1);
    this.to(this.volume.gain, clamp(m.volume, 0, 1.5), smooth);
    this.to(this.low.frequency, low, smooth); this.to(this.high.frequency, high, smooth);
    this.to(this.reverb.output.gain, clamp(m.reverb, 0, 1) * 1.6, smooth);
    this.to(this.delay.output.gain, clamp(m.delay, 0, 1), smooth);
    const wet = Math.min(1, drive * 5), push = 1 + drive * drive * 9;
    this.to(this.driveDry.gain, 1 - wet, smooth);
    this.to(this.driveIn.gain, push / DRIVE_RANGE, smooth);
    this.to(this.driveWet.gain, wet / Math.pow(push, 0.5), smooth);
    this.reverb.setSize(m.reverbSize);
    this.delay.set(rateSeconds(m.delayTime as RepeatRate, bpm), m.delayFeedback, smooth);
    this.applyCrush(smooth);
  }

  private applyCrush(smooth: boolean): void {
    const amount = Math.max(clamp(this.master?.crush ?? 0, 0, 1), this.crushBoost);
    if (this.crushParam) this.to(this.crushParam, amount, smooth, 0.006);
    else if (this.crushShaper) {
      if (amount > 0) this.crushShaper.shaper.curve = stepCurve(amount);
      this.to(this.crushShaper.dry.gain, amount > 0 ? 0 : 1, smooth); this.to(this.crushShaper.wet.gain, amount > 0 ? 1 : 0, smooth);
    }
  }
  /** Momentary crush on top of whatever the project has. */
  setCrushBoost(amount: number): void { this.crushBoost = amount; this.applyCrush(true); }

  setCeiling(value: number): void {
    const v = clamp(value, 0.3, 1);
    if (this.ceilingParam) this.to(this.ceilingParam, v, true);
    if (this.limitShaper) this.limitShaper.curve = ceilingCurve(v, 4);
  }

  /** Where a voice goes. Unknown ids fall back to the pads bus so a stale id is never silent. */
  target(id: string | undefined): { input: AudioNode; reverbIn: AudioNode | null; delayIn: AudioNode | null } {
    if (id === PREVIEW) return { input: this.preview, reverbIn: null, delayIn: null };
    return this.strips.get(id ?? PADS) ?? this.strips.get(PADS)!;
  }
  hasStrip(id: string): boolean { return this.strips.has(id); }

  level(id: string): number { return id === 'master' ? this.masterMeter?.read() ?? 0 : this.strips.get(id)?.level() ?? 0; }

  /** Cut reverb and echo tails. */
  flush(): void { this.reverb.flush(); this.delay.flush(); }
}

export const isAudible = (t: Track, anySolo: boolean): boolean => !t.mute && (!anySolo || t.solo);
