import type { TriggerOptions, Voice } from '../types';
import { DRUM_PIECES } from '../sounds/catalog';
import type { SampleCache } from './cache';
import { clamp, panCompensation, synthCutoff, synthResonance, velocityGain } from './dsp';
import { glide, PADS, type MixGraph } from './graph';
import { isMelodic, sources } from './sources';

const STOP_TAU = 0.004; // hard stops fade over about 25 ms
const LET_GO_TAU = 0.035; // releasing a one-shot early
const TOO_LATE = 1.5; // a sound that took longer than this to load is not worth playing

let nextId = 1;

export class ActiveVoice {
  readonly id = nextId++;
  /** Context time after which nothing is left to hear. */
  private bufferEnd = Infinity;
  private fadeAt = Infinity;
  private fadeEnd = Infinity;
  private releasedAt: number | null = null;
  private out: GainNode | null = null;
  private nodes: AudioNode[] = [];
  private filter: BiquadFilterNode | null = null;
  private inner: Voice | null = null;
  private source: AudioBufferSourceNode | null = null;
  gone = false;

  constructor(private pool: VoicePool, readonly o: TriggerOptions, public start: number, readonly strip: string, readonly group: string) {}

  get end(): number {
    const natural = this.inner ? this.inner.endTime ?? (this.releasedAt === null ? Infinity : this.releasedAt + 10) : this.bufferEnd;
    return Math.min(natural, this.fadeEnd);
  }
  get stopping(): boolean { return this.fadeAt < Infinity; }

  private open(level: number): GainNode {
    const { o } = this, { ctx, graph } = this.pool, to = graph.target(o.trackId), pan = clamp(o.pan ?? 0, -1, 1);
    const out = ctx.createGain();
    out.gain.value = clamp(o.gain ?? 1, 0, 4) * level * panCompensation(pan);
    out.channelCount = 2; out.channelCountMode = 'explicit';
    let last: AudioNode = out;
    this.nodes.push(out);
    if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; last = out.connect(p); this.nodes.push(p); }
    last.connect(to.input);
    for (const [amount, bus] of [[o.reverb, to.reverbIn], [o.delay, to.delayIn]] as const) {
      if (!amount || !bus) continue;
      const send = ctx.createGain(); send.gain.value = clamp(amount, 0, 1);
      last.connect(send).connect(bus); this.nodes.push(send);
    }
    this.out = out;
    return out;
  }

  startMelodic(): boolean {
    const synth = sources.melodic(this.o.instrumentId);
    if (!synth) return false;
    const { ctx, cutoff, resonance } = this.pool, nyquist = ctx.sampleRate / 2;
    const f = this.filter = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = synthCutoff(cutoff, nyquist); f.Q.value = synthResonance(resonance);
    f.connect(this.open(1)); this.nodes.push(f);
    this.inner = synth.play(ctx, f, { note: this.o.note + (this.o.pitch ?? 0), velocity: clamp(this.o.velocity, 0, 1), time: this.start });
    return true;
  }

  startBuffer(buffer: AudioBuffer): void {
    const { o } = this, { ctx } = this.pool, src = ctx.createBufferSource();
    const semis = (o.pitch ?? 0) + (o.instrumentId.startsWith('kit:') || isMelodic(o.instrumentId) ? 0 : o.note - 60);
    const rate = Math.pow(2, clamp(semis, -60, 60) / 12);
    src.buffer = buffer; src.playbackRate.value = rate;
    src.connect(this.open(velocityGain(o.velocity)));
    src.start(this.start);
    this.source = src; this.nodes.push(src);
    this.bufferEnd = this.start + buffer.duration / rate;
    if (this.stopping) { const at = this.fadeAt; this.fadeAt = Infinity; this.fade(at, STOP_TAU); }
  }

  /** The very first hit of a one-shot whose buffer is still rendering: play the recipe straight into the mixer. */
  startDirect(duration: number, render: (ctx: BaseAudioContext, out: AudioNode, t: number) => void): void {
    render(this.pool.ctx, this.open(velocityGain(this.o.velocity)), this.start);
    this.bufferEnd = this.start + duration;
  }

  setFilter(cutoff: number, resonance: number): void {
    if (!this.filter) return;
    const { ctx } = this.pool, t = ctx.currentTime;
    glide(this.filter.frequency, synthCutoff(cutoff, ctx.sampleRate / 2), t);
    glide(this.filter.Q, synthResonance(resonance), t);
  }

  release(time?: number): void {
    const t = Math.max(time ?? 0, this.pool.ctx.currentTime, this.start + 0.005);
    if (this.gone || (this.releasedAt !== null && t >= this.releasedAt)) return; // letting go sooner than planned is fine
    this.releasedAt = t;
    if (this.inner) this.inner.release(t); else this.fade(t, LET_GO_TAU);
  }

  stop(time?: number): void {
    if (this.gone) return;
    const now = this.pool.ctx.currentTime, t = Math.max(time ?? 0, now);
    if (t <= this.start && this.start > now) this.drop(); else this.fade(t, STOP_TAU);
  }

  private fade(t: number, tau: number): void {
    if (t >= this.fadeAt && this.fadeEnd <= t + tau * 8) return;
    this.fadeAt = Math.min(t, this.fadeAt); this.fadeEnd = Math.min(this.fadeEnd, t + tau * 8);
    if (!this.out) return; // still loading: startBuffer applies it
    glide(this.out.gain, 0, t, tau);
    this.source?.stop(this.fadeEnd);
    this.inner?.stop(this.fadeEnd);
  }

  /** Remove at once. Only silent (finished or not yet started) voices take this path. */
  drop(): void {
    if (this.gone) return;
    this.gone = true;
    for (const n of this.nodes) n.disconnect();
    try { this.source?.stop(); } catch { /* it never started */ }
    this.inner?.stop(this.pool.ctx.currentTime);
    this.pool.forget(this);
  }
}

/** Starts, limits, chokes and cleans up voices on one graph. The exporter uses the same class as live playback. */
export class VoicePool {
  readonly voices = new Set<ActiveVoice>();
  cutoff = 1;
  resonance = 0;
  /** Told when a voice is removed before it was heard. */
  onDrop: ((v: ActiveVoice) => void) | null = null;
  constructor(readonly ctx: BaseAudioContext, readonly graph: MixGraph, readonly cache: SampleCache, private limit = 64) {}

  start(o: TriggerOptions): ActiveVoice | null {
    const now = this.ctx.currentTime, start = Math.max(o.time ?? 0, now), melodic = isMelodic(o.instrumentId) && !o.reverse;
    this.reap();
    const strip = o.trackId ?? PADS;
    const choke = o.choke ?? (o.instrumentId.startsWith('kit:') ? DRUM_PIECES.find((p) => p.note === o.note)?.choke : 0) ?? 0;
    const v = new ActiveVoice(this, o, start, strip, choke ? strip + ':' + choke : '');
    this.makeRoom(start);
    try { if (!(melodic ? v.startMelodic() : this.startCached(v))) return null; } catch (err) {
      // One bad recipe must not stop the song or the export.
      console.warn('StarJam could not play ' + o.instrumentId, err);
      v.drop();
      return null;
    }
    if (v.group) this.choke(v);
    this.voices.add(v);
    if (o.duration !== undefined && melodic) v.release(start + Math.max(0.01, o.duration));
    return v;
  }

  private startCached(v: ActiveVoice): true {
    const { o } = v, buffer = this.cache.get(o.instrumentId, o.note, o.reverse);
    if (buffer) { v.startBuffer(buffer); return true; }
    const loading = this.cache.load(o.instrumentId, o.note, o.reverse, true);
    const natural = !o.pitch && !o.reverse && !o.instrumentId.startsWith('sample:');
    const recipe = !natural ? undefined : o.instrumentId.startsWith('kit:') ? sources.kitPiece(o.instrumentId, o.note)
      : o.note === 60 ? sources.oneShot(o.instrumentId) : undefined;
    if (recipe) { v.startDirect(recipe.duration, (c, out, t) => recipe.render(c, out, t)); return true; }
    const asked = v.start;
    void loading.then((b) => {
      if (v.gone) return;
      const now = this.ctx.currentTime;
      if (!b || v.end < now || now - asked > TOO_LATE) { v.drop(); return; }
      v.start = Math.max(asked, now);
      v.startBuffer(b);
    });
    return true;
  }

  private makeRoom(at: number): void {
    const sounding = [...this.voices].filter((v) => !v.stopping && v.end > at).sort((a, b) => a.start - b.start || a.id - b.id);
    for (let i = 0; i <= sounding.length - this.limit; i++) sounding[i].stop(at);
  }

  /** Earlier voices of the group stop when the new one starts; a new one that is early stops when the next begins. */
  private choke(v: ActiveVoice): void {
    let next = Infinity;
    for (const other of [...this.voices]) {
      if (other.group !== v.group || other.end <= v.start) continue;
      if (other.start <= v.start) other.stop(v.start); else next = Math.min(next, other.start);
    }
    if (next < Infinity) v.stop(next);
  }

  setFilter(cutoff: number, resonance: number): void {
    this.cutoff = cutoff; this.resonance = resonance;
    for (const v of this.voices) v.setFilter(cutoff, resonance);
  }

  reap(): void {
    const now = this.ctx.currentTime;
    for (const v of [...this.voices]) if (v.end + 0.05 < now) v.drop();
  }
  forget(v: ActiveVoice): void {
    this.voices.delete(v);
    if (v.start > this.ctx.currentTime) this.onDrop?.(v);
  }
  stopAll(strip?: string): void { for (const v of [...this.voices]) if (strip === undefined || v.strip === strip) v.stop(); }
  cancelScheduled(strip?: string): void {
    const now = this.ctx.currentTime;
    for (const v of [...this.voices]) if (v.start > now && (strip === undefined || v.strip === strip)) v.drop();
  }
}
