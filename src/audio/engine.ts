/** Live audio: owns the AudioContext, the mixer graph and the voice pool. */
import { bus } from '../bus';
import { describeInstrument } from '../instruments';
import { getBacking } from '../music/backing';
import { transport } from '../seq/transport';
import { createProject } from '../defaults';
import { DRUM_PIECES } from '../sounds/catalog';
import { getState, useStore } from '../store';
import type { FxId, ParamId, Project, TriggerOptions, VoiceHandle } from '../types';
import { SampleCache } from './cache';
import { clamp } from './dsp';
import { LiveFx } from './fx';
import { MixGraph } from './graph';
import { isMelodic } from './sources';
import { VoicePool, type ActiveVoice } from './voices';

export interface AudioEngine {
  readonly ctx: AudioContext | null;
  readonly ready: boolean;
  /** Call from a user gesture. Idempotent. Sets store.audioReady and subscribes to the project for mixer changes. */
  init(): Promise<void>;
  /** Context time, 0 before init. */
  now(): number;
  /** Start a voice. Emits bus 'voice' at (approximately) the moment it sounds. Safe no-op before init. */
  trigger(o: TriggerOptions): VoiceHandle;
  /** Stop voices, optionally one strip only. Also clears live FX when called with no argument. */
  stopAll(trackId?: string): void;
  /** Drop voices scheduled in the future (transport stop / pattern change). */
  cancelScheduled(trackId?: string): void;
  /** Render or load ahead of time so the first hit is instant. */
  preload(instrumentIds: string[]): Promise<void>;
  fxDown(fx: FxId): void;
  fxUp(fx: FxId): void;
  /** Live-only parameters that are not stored in the project ('synth.cutoff', 'synth.resonance'), 0..1. */
  setLive(param: Extract<ParamId, 'synth.cutoff' | 'synth.resonance'>, value: number): void;
  /** Metronome click. */
  click(time: number, accent: boolean): void;
  /** Neutral mixer for the arcade: ignores the project's mutes, filter and levels but keeps the master volume. null gives the mixer back to the project. */
  setGameMix(o: { bpm?: number; filter?: number } | null): void;
  /** Post-limiter analyser for visuals. null before init. */
  analyser: AnalyserNode | null;
  /** Peak 0..1 for a strip id, 'pads', 'backing' or 'master'. */
  level(stripId: string): number;
  /** MediaStream of the master, for video capture. */
  stream(): MediaStream | null;
}

const noVoice: VoiceHandle = { id: 0, release() {}, stop() {} };
const RESUME_GRACE = 600; // ms a hit may wait for a suspended context to wake

interface Core { ctx: AudioContext; graph: MixGraph; pool: VoicePool; cache: SampleCache; fx: LiveFx }

let cleanMaster: Project['master'] | null = null;

class Engine implements AudioEngine {
  ctx: AudioContext | null = null;
  ready = false;
  analyser: AnalyserNode | null = null;
  private core: Core | null = null;
  private starting: Promise<void> | null = null;
  private live = { cutoff: 1, resonance: 0 };
  private announcements = new Map<number, ReturnType<typeof setTimeout>>();
  private clicks = new Set<{ osc: OscillatorNode; gain: GainNode; time: number }>();
  private known = new Set<string>();
  private streamNode: MediaStreamAudioDestinationNode | null = null;

  private gameMix: { bpm: number; filter: number } | null = null;

  /** The master output node, for the take recorder. */
  get output(): AudioNode | null { return this.core?.graph.output ?? null; }

  init(): Promise<void> {
    if (this.ctx && this.ctx.state !== 'running') void this.wake();
    this.starting ??= this.boot().catch((err: unknown) => { this.starting = null; throw err; });
    return this.starting;
  }

  private async boot(): Promise<void> {
    // iOS: play through the media channel so the ring/silent switch does not mute us.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback';
    const ctx = this.ctx ?? new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    const awake = this.wake(); // must be called inside the gesture, before the first await
    const { project, settings } = getState();
    const graph = await MixGraph.create(ctx, { live: true, ceiling: settings.masterCeiling });
    graph.apply(this.mixOf(project), false);
    graph.output.connect(ctx.destination);
    const cache = new SampleCache(ctx.sampleRate), pool = new VoicePool(ctx, graph, cache);
    const fx = new LiveFx(graph, {
      bpm: () => this.gameMix?.bpm ?? getState().project.bpm,
      untilGrid: (ticks) => (!this.gameMix && getState().playing ? Math.max(0, transport.nextGridTime(ticks)) : 0),
    });
    pool.onDrop = (v) => this.hush(v.id);
    pool.setFilter(this.live.cutoff, this.live.resonance);
    this.core = { ctx, graph, pool, cache, fx };
    this.analyser = graph.analyser;
    setInterval(() => { pool.reap(); }, 250);
    this.listen(graph);
    // A context may never report running without a gesture; do not hang the start screen on it.
    await Promise.race([awake, new Promise((r) => setTimeout(r, 800))]);
    this.ready = true;
    useStore.getState().set({ audioReady: true });
    this.warm(project);
  }

  private async wake(): Promise<void> {
    const { ctx } = this;
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') { try { await ctx.resume(); } catch { /* the next gesture tries again */ } }
  }

  private listen(graph: MixGraph): void {
    useStore.subscribe((s, prev) => {
      if (s.project !== prev.project) {
        const removed = prev.project.tracks.filter((t) => !s.project.tracks.some((x) => x.id === t.id));
        for (const t of removed) this.stopAll(t.id);
        graph.apply(this.mixOf(s.project));
        if (s.project.pads !== prev.project.pads || s.project.tracks !== prev.project.tracks || s.project.backing.id !== prev.project.backing.id) this.warm(s.project);
      }
      if (s.settings.masterCeiling !== prev.settings.masterCeiling) graph.setCeiling(s.settings.masterCeiling);
    });
    const wake = () => { void this.wake(); };
    for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(type, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
    window.addEventListener('pageshow', wake); window.addEventListener('focus', wake);
  }

  private mixOf(p: Project): Project {
    const g = this.gameMix;
    if (!g) return p;
    const clean = (cleanMaster ??= createProject().master);
    return { ...p, bpm: g.bpm, padsVolume: 1, backing: { ...p.backing, volume: 0.8 }, tracks: p.tracks.map((t) => ({ ...t, solo: false })), master: { ...clean, volume: p.master.volume, filter: g.filter } };
  }
  setGameMix(o: { bpm?: number; filter?: number } | null): void {
    this.gameMix = o && { bpm: o.bpm ?? this.gameMix?.bpm ?? 120, filter: clamp(o.filter ?? this.gameMix?.filter ?? 0.5, 0, 1) };
    this.core?.graph.apply(this.mixOf(getState().project));
  }
  /** Where a game connects its own nodes. */
  bus() { return this.core?.graph.target('pads') ?? null; }

  /** Render whatever the project can play, once per sound. */
  private warm(p: Project): void {
    const ids = new Set<string>();
    for (const pad of p.pads) if ('instrumentId' in pad.action) ids.add(pad.action.instrumentId);
    for (const t of p.tracks) ids.add(t.instrumentId);
    for (const part of getBacking(p.backing.id)?.parts ?? []) ids.add(part.instrumentId);
    const fresh = [...ids].filter((id) => !this.known.has(id));
    for (const id of fresh) this.known.add(id);
    if (fresh.length) void this.preload(fresh);
  }

  now(): number { return this.ctx?.currentTime ?? 0; }

  trigger(o: TriggerOptions): VoiceHandle {
    const { core } = this;
    if (!core) return noVoice;
    if (core.ctx.state === 'running') return this.begin(core, o);
    // Asleep. Sequenced notes are pointless now, but a hit by hand should sound as soon as we are awake.
    const asked = performance.now(), woken = this.wake();
    if (o.time !== undefined) return noVoice;
    let real: VoiceHandle | null = null, ended = false;
    void woken.then(() => { if (!ended && core.ctx.state === 'running' && performance.now() - asked < RESUME_GRACE) real = this.begin(core, o); });
    return {
      id: 0,
      release: (t) => { if (real) real.release(t); else ended = true; },
      stop: (t) => { if (real) real.stop(t); else ended = true; },
    };
  }

  private begin(core: Core, o: TriggerOptions): VoiceHandle {
    const voice = core.pool.start(o);
    if (!voice) return noVoice;
    this.announce(voice, o, voice.start - core.ctx.currentTime);
    return { id: voice.id, release: (t) => voice.release(t), stop: (t) => voice.stop(t) };
  }

  private announce(v: ActiveVoice, o: TriggerOptions, wait: number): void {
    const emit = () => {
      this.announcements.delete(v.id);
      const { project } = getState();
      const color = project.tracks.find((t) => t.id === o.trackId)?.color ?? describeInstrument(o.instrumentId, project).color;
      bus.emit('voice', { ...o, color });
    };
    if (wait < 0.004) emit(); else this.announcements.set(v.id, setTimeout(emit, wait * 1000));
  }
  private hush(id: number): void { clearTimeout(this.announcements.get(id)); this.announcements.delete(id); }

  stopAll(trackId?: string): void {
    const { core } = this;
    if (!core) return;
    core.pool.stopAll(trackId);
    if (trackId !== undefined) return;
    this.cancelClicks(false);
    core.fx.panic();
    core.graph.flush();
  }

  cancelScheduled(trackId?: string): void {
    this.core?.pool.cancelScheduled(trackId);
    if (trackId === undefined) this.cancelClicks(true);
  }
  private cancelClicks(futureOnly: boolean): void {
    for (const c of [...this.clicks]) if (!futureOnly || c.time > this.now()) { c.gain.disconnect(); c.osc.stop(); this.clicks.delete(c); }
  }

  async preload(instrumentIds: string[]): Promise<void> {
    const { core } = this;
    if (!core) return;
    await Promise.all([...new Set(instrumentIds)].filter((id) => !isMelodic(id)).flatMap((id) =>
      id.startsWith('kit:') ? DRUM_PIECES.map((p) => core.cache.load(id, p.note)) : [core.cache.load(id, 60)]));
  }

  fxDown(fx: FxId): void { this.core?.fx.down(fx); }
  fxUp(fx: FxId): void { this.core?.fx.up(fx); }

  setLive(param: Extract<ParamId, 'synth.cutoff' | 'synth.resonance'>, value: number): void {
    this.live[param === 'synth.cutoff' ? 'cutoff' : 'resonance'] = clamp(value, 0, 1);
    this.core?.pool.setFilter(this.live.cutoff, this.live.resonance);
  }

  click(time: number, accent: boolean): void {
    const { core } = this, volume = clamp(getState().settings.metronomeVolume, 0, 1);
    if (!core || core.ctx.state !== 'running' || !volume) return;
    const { ctx, graph } = core, t = Math.max(time, ctx.currentTime), osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'triangle'; osc.frequency.value = accent ? 1760 : 1175;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume * (accent ? 0.7 : 0.45), t + 0.001);
    gain.gain.setTargetAtTime(0, t + 0.004, 0.012);
    osc.connect(gain).connect(graph.click);
    osc.start(t); osc.stop(t + 0.12);
    const entry = { osc, gain, time: t };
    this.clicks.add(entry);
    osc.onended = () => { gain.disconnect(); this.clicks.delete(entry); };
  }

  level(stripId: string): number { return this.core?.graph.level(stripId) ?? 0; }

  stream(): MediaStream | null {
    const { core } = this;
    if (!core) return null;
    if (!this.streamNode) { this.streamNode = core.ctx.createMediaStreamDestination(); core.graph.output.connect(this.streamNode); }
    return this.streamNode.stream;
  }
}

const instance = new Engine();
export const engine: AudioEngine = instance;
export const gameBus = () => instance.bus();
/** The node everything audible passes through. null before init. */
export const masterOutput = (): AudioNode | null => instance.output;
