/** Momentary performance effects. Each one starts on press, follows the tempo, and puts every node back on release. */
import type { FxId } from '../types';
import { beatSeconds } from './dsp';
import { glide, hold, type FxNodes, type MixGraph } from './graph';

export interface FxClock {
  bpm(): number;
  /** Seconds until the next grid line of this many ticks, or 0 when nothing is playing. */
  untilGrid(ticks: number): number;
}

type Punch = 'stutter' | 'tapestop';

export class LiveFx {
  private held = new Set<FxId>();
  private stops = new Map<FxId, () => void>();
  private punches: Punch[] = [];
  private nodes: FxNodes;
  constructor(private graph: MixGraph, private clock: FxClock) { this.nodes = graph.fx!; }

  private get t(): number { return this.graph.ctx.currentTime; }
  private get beat(): number { return beatSeconds(this.clock.bpm()); }

  down(fx: FxId): void {
    if (this.held.has(fx)) return;
    this.held.add(fx);
    this.stops.set(fx, this.start(fx));
  }
  up(fx: FxId): void {
    if (!this.held.delete(fx)) return;
    const stop = this.stops.get(fx);
    this.stops.delete(fx);
    stop?.();
  }
  clear(): void { for (const fx of [...this.held]) this.up(fx); }

  /** Also silences echo and wash tails. */
  panic(): void {
    this.clear();
    const { returns, echoLoop, echoOut, echoIn } = this.nodes, t = this.t;
    hold(returns.gain, t); returns.gain.setTargetAtTime(0, t, 0.006); returns.gain.setTargetAtTime(1, t + 5, 0.05);
    for (const [p, v] of [[echoLoop.gain, 0], [echoOut.gain, 0], [echoIn.gain, 1]] as const) glide(p, v, t, 0.006);
  }

  private start(fx: FxId): () => void {
    switch (fx) {
      case 'stutter': case 'tapestop': return this.punch(fx);
      case 'filterdown': return this.sweep(this.nodes.low, 14000, 190, this.graph.ctx.sampleRate / 2);
      case 'filterup': return this.sweep(this.nodes.high, 40, 5200, 0);
      case 'crush': this.graph.setCrushBoost(0.72); return () => this.graph.setCrushBoost(0);
      case 'gate': return this.gate();
      case 'wobble': return this.wobble();
      case 'echoout': return this.echo();
      case 'reverbwash': return this.wash();
    }
  }

  private punch(kind: Punch): () => void {
    const { punch } = this.nodes;
    if (!punch) return kind === 'stutter' ? this.gate(24) : this.sweep(this.nodes.low, 9000, 40, this.graph.ctx.sampleRate / 2, 1);
    const send = () => {
      const mode = this.punches.at(-1) ?? 'off';
      punch.port.postMessage({ mode, seconds: mode === 'stutter' ? this.beat / 4 : Math.min(1.6, this.beat * 1.5) });
    };
    this.punches.push(kind); send();
    return () => { this.punches = this.punches.filter((p) => p !== kind); send(); };
  }

  private sweep(node: BiquadFilterNode, from: number, to: number, neutral: number, beats = 2): () => void {
    const t = this.t;
    node.Q.cancelScheduledValues(t); node.Q.setTargetAtTime(7, t, 0.03);
    node.frequency.cancelScheduledValues(t);
    node.frequency.setValueAtTime(from, t);
    node.frequency.exponentialRampToValueAtTime(to, t + this.beat * beats);
    return () => this.rest(node, neutral);
  }
  private rest(node: BiquadFilterNode, neutral: number): void {
    const t = this.t;
    hold(node.frequency, t);
    node.frequency.setTargetAtTime(neutral, t, 0.02);
    node.frequency.setValueAtTime(neutral, t + 0.25); // the glide only approaches it; this lands exactly
    glide(node.Q, 0, t, 0.02);
  }

  /** Rhythmic chop: a looped envelope subtracts from an open gain, lined up with the beat when the transport runs. */
  private gate(ticks = 48): () => void {
    const { ctx } = this.graph, period = (this.beat * ticks) / 96, n = Math.max(64, Math.round(period * ctx.sampleRate));
    const shape = ctx.createBuffer(1, n, ctx.sampleRate), d = shape.getChannelData(0), edge = Math.round(ctx.sampleRate * 0.003);
    for (let i = 0; i < n; i++) d[i] = i < n * 0.5 ? -Math.max(0, (i - n * 0.5 + edge) / edge) : -Math.min(1, (n - i) / edge);
    const src = ctx.createBufferSource(), depth = ctx.createGain(), t = this.t;
    src.buffer = shape; src.loop = true;
    src.connect(depth).connect(this.nodes.gate.gain);
    src.start(t, (period - (this.clock.untilGrid(ticks) % period)) % period);
    return () => { glide(depth.gain, 0, this.t, 0.004); src.stop(this.t + 0.06); src.onended = () => depth.disconnect(); };
  }

  private wobble(): () => void {
    const { ctx } = this.graph, { wobble } = this.nodes, lfo = ctx.createOscillator(), depth = ctx.createGain(), t = this.t;
    lfo.frequency.value = 2 / this.beat; depth.gain.value = 0;
    lfo.connect(depth).connect(wobble.detune);
    depth.gain.setTargetAtTime(2000, t, 0.02);
    wobble.frequency.cancelScheduledValues(t); wobble.frequency.setValueAtTime(6000, t); wobble.frequency.exponentialRampToValueAtTime(700, t + 0.06);
    glide(wobble.Q, 11, t, 0.03);
    lfo.start(t);
    return () => {
      this.rest(wobble, ctx.sampleRate / 2);
      glide(depth.gain, 0, this.t, 0.01);
      lfo.stop(this.t + 0.12); lfo.onended = () => depth.disconnect();
    };
  }

  private level(): void {
    const dry = this.held.has('echoout') ? 0 : this.held.has('reverbwash') ? 0.3 : 1;
    glide(this.nodes.dry.gain, dry, this.t, 0.01);
  }

  /** The echo line always listens, so pressing it repeats what was just played while the dry sound drops out. */
  private echo(): () => void {
    const { echoIn, echoOut, echoDelay, echoLoop } = this.nodes, t = this.t;
    echoDelay.delayTime.cancelScheduledValues(t); echoDelay.delayTime.setValueAtTime(this.beat * 0.75, t);
    glide(echoLoop.gain, 0.72, t, 0.005); glide(echoOut.gain, 0.9, t, 0.005); glide(echoIn.gain, 0, t, 0.005);
    glide(this.nodes.returns.gain, 1, t, 0.005); // a recent panic may still be holding tails down
    this.level();
    return () => {
      const u = this.t;
      this.level();
      glide(echoOut.gain, 0, u, 0.35);
      echoLoop.gain.cancelScheduledValues(u); echoLoop.gain.setTargetAtTime(0, u + 2, 0.01);
      echoIn.gain.cancelScheduledValues(u); echoIn.gain.setTargetAtTime(1, u + 2.1, 0.01);
      echoOut.gain.setValueAtTime(0, u + 2);
    };
  }

  private wash(): () => void {
    glide(this.nodes.washIn.gain, 1, this.t, 0.01);
    glide(this.nodes.returns.gain, 1, this.t, 0.005);
    this.level();
    return () => { this.level(); glide(this.nodes.washIn.gain, 0, this.t, 0.01); };
  }
}
