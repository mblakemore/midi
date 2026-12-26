/** Sound for games. Everything passes through the app's mixer, limiter and voice pool. */
import { engine, gameBus } from '../audio/engine';
import type { FxId } from '../types';
import type { GameAudio, PlayOptions, Tone, ToneOptions } from './types';

let noise: AudioBuffer | null = null;
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (noise?.sampleRate === ctx.sampleRate) return noise;
  noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noise;
}
const ok = (v: number | undefined, lo: number, hi: number, fallback: number) => (v === undefined || !Number.isFinite(v) ? fallback : Math.min(hi, Math.max(lo, v)));

class LiveTone implements Tone {
  private gain: GainNode; private mute: GainNode; private filter: BiquadFilterNode; private pan: StereoPannerNode;
  private sources: (OscillatorNode | AudioBufferSourceNode)[] = [];
  private done = false;
  constructor(private ctx: AudioContext, bus: NonNullable<ReturnType<typeof gameBus>>, o: ToneOptions, private forget: (t: LiveTone) => void) {
    const t = ctx.currentTime;
    this.gain = ctx.createGain(); this.mute = ctx.createGain(); this.filter = ctx.createBiquadFilter(); this.pan = ctx.createStereoPanner();
    this.gain.gain.value = 0; this.gain.gain.setTargetAtTime(ok(o.gain, 0, 1, 0.1), t, 0.03);
    this.filter.type = 'lowpass'; this.filter.frequency.value = ok(o.cutoff, 20, 20000, 20000); this.filter.Q.value = ok(o.q, 0, 24, 0.5);
    this.pan.pan.value = ok(o.pan, -1, 1, 0);
    for (const cents of o.wave !== 'noise' && o.detune ? [0, o.detune] : [0]) {
      if (o.wave === 'noise') { const s = ctx.createBufferSource(); s.buffer = noiseBuffer(ctx); s.loop = true; this.sources.push(s); }
      else { const s = ctx.createOscillator(); s.type = o.wave ?? 'sine'; s.frequency.value = ok(o.freq, 1, 18000, 220); s.detune.value = cents; this.sources.push(s); }
    }
    for (const s of this.sources) { s.connect(this.filter); s.start(t); }
    this.filter.connect(this.gain).connect(this.mute).connect(this.pan).connect(bus.input);
    if (o.reverb && bus.reverbIn) { const send = ctx.createGain(); send.gain.value = ok(o.reverb, 0, 1, 0); this.pan.connect(send).connect(bus.reverbIn); }
  }
  private to(p: AudioParam, v: number, glide: number) { const t = this.ctx.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, Math.max(0.004, glide / 3)); }
  set(o: Pick<ToneOptions, 'freq' | 'gain' | 'pan' | 'cutoff' | 'q'>, glide = 0.05): void {
    if (this.done) return;
    if (o.freq !== undefined) for (const s of this.sources) { if ('frequency' in s) this.to(s.frequency, ok(o.freq, 1, 18000, 220), glide); else this.to(s.playbackRate, ok(o.freq / 1000, 0.05, 4, 1), glide); }
    if (o.gain !== undefined) this.to(this.gain.gain, ok(o.gain, 0, 1, 0), glide);
    if (o.pan !== undefined) this.to(this.pan.pan, ok(o.pan, -1, 1, 0), glide);
    if (o.cutoff !== undefined) this.to(this.filter.frequency, ok(o.cutoff, 20, 20000, 20000), glide);
    if (o.q !== undefined) this.to(this.filter.Q, ok(o.q, 0, 24, 0.5), glide);
  }
  hush(on: boolean): void { this.to(this.mute.gain, on ? 0 : 1, 0.06); }
  stop(fade = 0.08): void {
    if (this.done) return;
    this.done = true;
    this.to(this.gain.gain, 0, fade);
    const end = this.ctx.currentTime + fade * 2.5 + 0.05;
    this.sources[0].onended = () => { this.pan.disconnect(); };
    for (const s of this.sources) s.stop(end);
    this.forget(this);
  }
}
const SILENT: Tone = { set() {}, stop() {} };

export class ArcadeAudio implements GameAudio {
  private tones = new Set<LiveTone>();
  private effects = new Map<FxId, number>();
  private sleeping = false;
  constructor(private later: (seconds: number, fn: () => void) => () => void) {}

  play(id: string, o: PlayOptions = {}): { stop(): void } {
    if (this.sleeping) return { stop() {} };
    const melodic = id.startsWith('synth:');
    const v = engine.trigger({ instrumentId: id, note: o.note ?? (id.startsWith('kit:') ? 36 : 60), velocity: o.velocity ?? 0.9, gain: o.gain ?? 0.8, pan: o.pan, pitch: o.pitch, reverb: o.reverb, delay: o.delay, reverse: o.reverse, time: o.time, duration: o.duration ?? (melodic ? 0.4 : undefined) });
    return { stop: () => v.stop() };
  }
  chord(id: string, notes: number[], o: PlayOptions & { strum?: number } = {}): void {
    const t = o.time ?? engine.now();
    notes.forEach((note, i) => this.play(id, { ...o, note, gain: (o.gain ?? 0.8) / Math.sqrt(notes.length), time: t + i * (o.strum ?? 0) }));
  }
  tone(o: ToneOptions): Tone {
    const bus = gameBus(), { ctx } = engine;
    if (!bus || !ctx || this.tones.size >= 24) return SILENT;
    const t = new LiveTone(ctx, bus, o, (x) => this.tones.delete(x));
    if (this.sleeping) t.hush(true);
    this.tones.add(t);
    return t;
  }
  fx(id: FxId, seconds: number): void {
    const n = (this.effects.get(id) ?? 0) + 1;
    this.effects.set(id, n);
    engine.fxDown(id);
    // Only the latest request lets go, so overlapping ones extend the effect.
    this.later(seconds, () => { if (this.effects.get(id) === n) { this.effects.delete(id); engine.fxUp(id); } });
  }
  filter(value: number): void { engine.setGameMix({ filter: value }); }
  preload(ids: string[]): Promise<void> { return engine.preload(ids); }

  /* ---- host ---- */
  sleep(on: boolean): void {
    this.sleeping = on;
    this.tones.forEach((t) => t.hush(on));
    if (on) engine.stopAll();
    else this.effects.forEach((_n, id) => engine.fxDown(id));
  }
  end(): void { [...this.tones].forEach((t) => t.stop(0.15)); this.effects.forEach((_n, id) => engine.fxUp(id)); this.effects.clear(); }
}
