/** Offline rendering, encoders and live capture. */
import { uid } from '../defaults';
import { flattenProject } from '../seq/flatten';
import { getState } from '../store';
import type { Project, ScheduledNote } from '../types';
import { SampleCache } from './cache';
import { engine, masterOutput } from './engine';
import { BACKING, isAudible, MixGraph } from './graph';
import { mp3Encode } from './mp3';
import { isMelodic } from './sources';
import { VoicePool } from './voices';
import { WavWriter } from './wav';
import { loadWorklets, worklet } from './worklets';

export interface RenderOptions {
  /** 'song' plays the arrangement; 'pattern' plays one pattern 'loops' times. */
  mode: 'song' | 'pattern'; patternId?: string; loops?: number; includeBacking?: boolean;
  /** onProgress may throw to cancel: the render stops and rejects with that error. */
  tailSeconds?: number; normalize?: boolean; soloTrackId?: string; onProgress?: (fraction: number) => void;
}
export interface Take { id: string; name: string; blob: Blob; duration: number; createdAt: number }

const RATE = 44100;
const WINDOW = 0.5; // seconds of notes scheduled at a time, so long songs do not build every voice up front
const NORMAL_PEAK = 0.98;

const flatten = (p: Project, o: RenderOptions) =>
  flattenProject(p, { mode: o.mode, patternId: o.patternId, loops: o.loops, includeBacking: o.includeBacking ?? true });
const unmuted = (p: Project): Project => ({ ...p, tracks: p.tracks.map((t) => ({ ...t, mute: false, solo: false })) });

/** Prepare every buffer the notes need, so nothing has to load while the clock runs. */
async function gather(notes: ScheduledNote[], cache: SampleCache, tick: (f: number) => void): Promise<void> {
  const jobs = new Map<string, ScheduledNote>();
  for (const n of notes) if (!isMelodic(n.instrumentId) || n.reverse) jobs.set([n.instrumentId, n.note, !!n.reverse].join('|'), n);
  let done = 0;
  await Promise.all([...jobs.values()].map(async (n) => { await cache.load(n.instrumentId, n.note, n.reverse); tick(++done / jobs.size); }));
}

async function renderNotes(p: Project, notes: ScheduledNote[], seconds: number, cache: SampleCache, o: { linear: boolean; fade: number; tick: (f: number) => void }): Promise<AudioBuffer> {
  const frames = Math.max(1, Math.round(seconds * RATE)), sorted = [...notes].sort((a, b) => a.time - b.time);
  const ctx = new OfflineAudioContext(2, frames + 1024, RATE);
  const graph = await MixGraph.create(ctx, { live: false, linear: o.linear, ceiling: getState().settings.masterCeiling });
  graph.apply(p, false);
  graph.output.connect(ctx.destination);
  const pool = new VoicePool(ctx, graph, cache);
  let next = 0, failure: unknown = null;
  const schedule = (until: number) => { while (next < sorted.length && sorted[next].time < until) pool.start(sorted[next++]); };
  const canPause = typeof ctx.suspend === 'function';
  if (canPause) {
    schedule(WINDOW * 1.5);
    const step = (at: number): void => {
      if (at >= seconds) return;
      ctx.suspend(at).then(() => {
        try { o.tick(at / seconds); pool.reap(); schedule(at + WINDOW * 1.5); step(at + WINDOW); }
        catch (err) { failure = err; for (const v of [...pool.voices]) v.drop(); graph.output.disconnect(); }
        void ctx.resume();
      }, () => { schedule(Infinity); });
    };
    step(WINDOW);
  } else schedule(Infinity);
  const raw = await ctx.startRendering();
  if (failure) throw failure;

  const skip = Math.round(graph.latency * RATE), out = new AudioBuffer({ numberOfChannels: 2, length: frames, sampleRate: RATE });
  const fade = Math.min(frames, Math.round(o.fade * RATE));
  for (let c = 0; c < 2; c++) {
    const data = out.getChannelData(c);
    data.set(raw.getChannelData(c).subarray(skip, skip + frames));
    for (let i = 0; i < fade; i++) data[frames - 1 - i] *= i / fade;
  }
  o.tick(1);
  return out;
}

const peakOf = (b: AudioBuffer): number => {
  let peak = 0;
  for (let c = 0; c < b.numberOfChannels; c++) for (const x of b.getChannelData(c)) { const a = Math.abs(x); if (a > peak) peak = a; }
  return peak;
};
const scale = (b: AudioBuffer, k: number): void => { for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= k; } };
const tailOf = (o: RenderOptions) => { const tail = Math.max(0, o.tailSeconds ?? 2); return { tail, fade: Math.min(0.3, tail / 2) }; };

export async function renderProject(p: Project, o: RenderOptions): Promise<AudioBuffer> {
  const progress = o.onProgress ?? (() => {}), { tail, fade } = tailOf(o);
  const project = o.soloTrackId ? unmuted(p) : p, flat = flatten(project, o);
  const notes = o.soloTrackId ? flat.notes.filter((n) => n.trackId === o.soloTrackId) : flat.notes;
  const cache = new SampleCache(RATE);
  progress(0);
  await gather(notes, cache, (f) => progress(f * 0.15));
  const out = await renderNotes(project, notes, flat.duration + tail, cache, { linear: false, fade, tick: (f) => progress(0.15 + f * 0.85) });
  if (o.normalize) { const peak = peakOf(out); if (peak > 1e-4) scale(out, NORMAL_PEAK / peak); }
  return out;
}

/** One buffer per audible track that has notes, all the same length and at the same relative level. Drive, crush and the limiter are left out so the stems add up. */
export async function renderStems(p: Project, o: RenderOptions): Promise<{ name: string; buffer: AudioBuffer }[]> {
  const progress = o.onProgress ?? (() => {}), { tail, fade } = tailOf(o), solo = p.tracks.some((t) => t.solo), open = unmuted(p), flat = flatten(open, o);
  const lanes = [
    ...p.tracks.filter((t) => (o.soloTrackId ? t.id === o.soloTrackId : isAudible(t, solo))).map((t) => ({ id: t.id, name: t.name })),
    ...(o.soloTrackId ? o.soloTrackId === BACKING : !solo) ? [{ id: BACKING, name: 'Backing' }] : [],
  ].map((l) => ({ ...l, notes: flat.notes.filter((n) => n.trackId === l.id) })).filter((l) => l.notes.length);
  const cache = new SampleCache(RATE), used = new Set<string>(), stems: { name: string; buffer: AudioBuffer }[] = [];
  progress(0);
  await gather(lanes.flatMap((l) => l.notes), cache, (f) => progress(f * 0.1));
  for (const [i, lane] of lanes.entries()) {
    const buffer = await renderNotes(open, lane.notes, flat.duration + tail, cache, { linear: true, fade, tick: (f) => progress(0.1 + (0.9 * (i + f)) / lanes.length) });
    let name = lane.name.trim() || 'Track', n = 2;
    while (used.has(name.toLowerCase())) name = lane.name + ' ' + n++;
    used.add(name.toLowerCase());
    stems.push({ name, buffer });
  }
  // One shared scale keeps the balance. Only turn up when asked, but never let a file clip.
  const peak = Math.max(0, ...stems.map((s) => peakOf(s.buffer)));
  if (peak > NORMAL_PEAK || (o.normalize && peak > 1e-4)) for (const s of stems) scale(s.buffer, NORMAL_PEAK / peak);
  progress(1);
  return stems;
}

const channelsOf = (b: AudioBuffer): Float32Array[] => Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, c) => b.getChannelData(c));

export function encodeWav(b: AudioBuffer, bits: 16 | 24 = 16): Blob {
  const chans = channelsOf(b), writer = new WavWriter(chans.length, b.sampleRate, bits), block = 65536;
  for (let i = 0; i < b.length; i += block) writer.push(chans.map((c) => c.subarray(i, i + block)));
  return writer.finish();
}

export async function encodeMp3(b: AudioBuffer, kbps = 192, onProgress?: (f: number) => void): Promise<Blob> {
  const channels = channelsOf(b), blob = (parts: Uint8Array<ArrayBuffer>[]) => new Blob(parts, { type: 'audio/mpeg' });
  let worker: Worker | null = null;
  try { worker = new Worker(new URL('./mp3.worker.ts', import.meta.url), { type: 'module' }); } catch { /* encode on the page instead */ }
  if (worker) {
    const w = worker;
    try {
      const parts = await new Promise<Uint8Array<ArrayBuffer>[] | null>((resolve, reject) => {
        w.onmessage = (e: MessageEvent<{ progress?: number; parts?: Uint8Array<ArrayBuffer>[]; error?: string }>) => {
          const { progress, parts: done, error } = e.data;
          if (error) reject(new Error('The MP3 could not be made. ' + error));
          else if (done) resolve(done);
          else if (progress !== undefined) { try { onProgress?.(progress); } catch (err) { reject(err); } }
        };
        w.onerror = (e) => { e.preventDefault(); resolve(null); }; // the worker file did not load
        w.postMessage({ channels, sampleRate: b.sampleRate, kbps });
      });
      if (parts) return blob(parts);
    } finally { w.terminate(); }
  }
  const parts: Uint8Array<ArrayBuffer>[] = [];
  for (const f of mp3Encode(channels, b.sampleRate, kbps, parts)) { onProgress?.(f); await new Promise((r) => setTimeout(r)); }
  return blob(parts);
}

/* ---------- live capture ---------- */

/** Pulls raw samples from a node until closed. */
async function openTap(ctx: AudioContext, from: AudioNode, onData: (block: Float32Array[]) => void): Promise<() => Promise<void>> {
  if (await loadWorklets(ctx)) {
    const tap = worklet(ctx, 'sj-tap', false);
    let finished = () => {};
    const done = new Promise<void>((r) => { finished = r; });
    tap.port.onmessage = (e: MessageEvent<Float32Array[] | null>) => { if (e.data) onData(e.data); else finished(); };
    from.connect(tap);
    return async () => {
      tap.port.postMessage('stop');
      await Promise.race([done, new Promise((r) => setTimeout(r, 400))]); // a suspended context never answers
      from.disconnect(tap); tap.port.close();
    };
  }
  const node = ctx.createScriptProcessor(4096, 2, 2);
  node.onaudioprocess = (e) => onData([e.inputBuffer.getChannelData(0).slice(), e.inputBuffer.getChannelData(1).slice()]);
  from.connect(node); node.connect(ctx.destination);
  return async () => { from.disconnect(node); node.disconnect(); node.onaudioprocess = null; };
}

let takes = 0;
let master: { writer: WavWriter; close: () => Promise<void> } | null = null;

/** Records whatever comes out of the speakers, losslessly, to WAV. */
export const masterRecorder = {
  active: false,
  async start(): Promise<void> {
    if (this.active) return;
    this.active = true;
    try {
      await engine.init();
      const { ctx } = engine, output = masterOutput();
      if (!ctx || !output) throw new Error('Audio is not running yet. Press start first.');
      const writer = new WavWriter(2, ctx.sampleRate, 24);
      master = { writer, close: await openTap(ctx, output, (block) => writer.push(block)) };
    } catch (err) { this.active = false; throw err; }
  },
  async stop(): Promise<Take | null> {
    const session = master;
    if (!this.active || !session) return null;
    master = null;
    await session.close();
    this.active = false;
    const { writer } = session, rate = engine.ctx?.sampleRate ?? RATE;
    if (!writer.frames) return null;
    return { id: uid('take'), name: getState().project.name + ' take ' + ++takes, blob: writer.finish(), duration: writer.frames / rate, createdAt: Date.now() };
  },
};

function micError(err: unknown): Error {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return new Error('The microphone is blocked. Allow it in your browser\'s site settings, then try again.');
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return new Error('No microphone was found. Plug one in and try again.');
  if (name === 'NotReadableError' || name === 'AbortError') return new Error('The microphone is busy in another app. Close that app and try again.');
  return err instanceof Error && !name ? err : new Error('The microphone could not be started. ' + (err instanceof Error ? err.message : ''));
}

interface MicSession { stream: MediaStream; source: MediaStreamAudioSourceNode; meter: AnalyserNode; data: Float32Array<ArrayBuffer>; blocks: Float32Array[]; close: () => Promise<void>; ctx: AudioContext }
let mic: MicSession | null = null;
/** Set when stop() arrives while the permission prompt is still open. */
let micCancelled = false;
const audioSession = (type: string): void => { const s = (navigator as Navigator & { audioSession?: { type: string } }).audioSession; if (s) s.type = type; };

/** Microphone capture for the sampler. level() is 0..1 for a meter. */
export const micRecorder = {
  active: false,
  async start(): Promise<void> {
    if (this.active) return;
    this.active = true;
    micCancelled = false;
    let stream: MediaStream | null = null;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot record here. Recording needs a secure (https) page.');
      await engine.init();
      const { ctx } = engine;
      if (!ctx) throw new Error('Audio is not running yet. Press start first.');
      audioSession('play-and-record');
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (micCancelled) { stream.getTracks().forEach((t) => t.stop()); audioSession('playback'); this.active = false; return; }
      const source = ctx.createMediaStreamSource(stream), meter = ctx.createAnalyser(), blocks: Float32Array[] = [];
      meter.fftSize = 1024;
      source.connect(meter);
      // Mono: a voice or a found sound, at half the memory.
      const close = await openTap(ctx, source, ([l, r]) => { const m = new Float32Array(l.length); for (let i = 0; i < l.length; i++) m[i] = (l[i] + r[i]) / 2; blocks.push(m); });
      mic = { stream, source, meter, data: new Float32Array(1024), blocks, close, ctx };
    } catch (err) {
      stream?.getTracks().forEach((t) => t.stop());
      audioSession('playback');
      this.active = false;
      throw micError(err);
    }
  },
  async stop(): Promise<AudioBuffer | null> {
    const session = mic;
    if (!session) { micCancelled = true; return null; }
    mic = null;
    try { await session.close(); } finally {
      session.stream.getTracks().forEach((t) => t.stop());
      session.source.disconnect();
      audioSession('playback');
      this.active = false;
    }
    const length = session.blocks.reduce((n, b) => n + b.length, 0);
    if (!length) return null;
    const out = new AudioBuffer({ numberOfChannels: 1, length, sampleRate: session.ctx.sampleRate }), data = out.getChannelData(0);
    let at = 0;
    for (const b of session.blocks) { data.set(b, at); at += b.length; }
    return out;
  },
  level: (): number => {
    if (!mic) return 0;
    mic.meter.getFloatTimeDomainData(mic.data);
    let peak = 0;
    for (const x of mic.data) { const a = Math.abs(x); if (a > peak) peak = a; }
    return Math.min(1, peak);
  },
};
