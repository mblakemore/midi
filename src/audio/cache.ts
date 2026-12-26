import type { OneShotSynth } from '../types';
import { isMelodic, sources } from './sources';

const SILENCE = 0.0004; // about -68 dB
const PARALLEL = 4;

/** Drops the silent tail, folds identical channels to mono, removes bad samples. */
function tidy(src: AudioBuffer): AudioBuffer | null {
  const chans = Array.from({ length: src.numberOfChannels }, (_, c) => src.getChannelData(c));
  let last = -1, same = true;
  for (const data of chans) {
    for (let i = 0; i < data.length; i++) {
      if (!Number.isFinite(data[i])) data[i] = 0;
      if (Math.abs(data[i]) > SILENCE && i > last) last = i;
    }
  }
  if (last < 0) return null;
  const length = Math.min(src.length, last + 1 + 256);
  if (chans[1]) for (let i = 0; i < length && same; i++) same = chans[0][i] === chans[1][i];
  const keep = same ? 1 : 2;
  const out = new AudioBuffer({ numberOfChannels: keep, length, sampleRate: src.sampleRate });
  for (let c = 0; c < keep; c++) {
    const data = out.getChannelData(c);
    data.set(chans[c].subarray(0, length));
    for (let i = 0, n = Math.min(length, 128); i < n; i++) data[length - 1 - i] *= i / n;
  }
  return out;
}

/** One-shots, kit pieces and user samples as buffers, rendered once. Least recently used go first when over the memory cap. */
export class SampleCache {
  private ready = new Map<string, AudioBuffer>();
  private pending = new Map<string, Promise<AudioBuffer | null>>();
  private running = 0;
  private queue: (() => void)[] = [];
  bytes = 0;
  renders = 0;
  constructor(private sampleRate: number, private capBytes = 160 * 1024 * 1024) {}

  private key = (id: string, note: number, reverse: boolean): string => id + (id.startsWith('kit:') || isMelodic(id) ? '|' + note : '') + (reverse ? '|r' : '');

  get(id: string, note: number, reverse = false): AudioBuffer | undefined {
    const key = this.key(id, note, reverse), hit = this.ready.get(key);
    if (hit) { this.ready.delete(key); this.ready.set(key, hit); }
    return hit;
  }

  load(id: string, note: number, reverse = false, urgent = false): Promise<AudioBuffer | null> {
    const hit = this.get(id, note, reverse);
    if (hit) return Promise.resolve(hit);
    const key = this.key(id, note, reverse);
    let job = this.pending.get(key);
    if (!job) {
      job = (reverse ? this.load(id, note, false, urgent).then((b) => b && this.flip(b)) : this.make(id, note, urgent))
        .catch((err: unknown) => { console.warn('StarJam could not prepare ' + id, err); return null; })
        .then((b) => { this.pending.delete(key); if (b) this.store(key, b); return b; });
      this.pending.set(key, job);
    }
    return job;
  }

  private store(key: string, b: AudioBuffer): void {
    this.ready.set(key, b);
    this.bytes += b.length * b.numberOfChannels * 4;
    for (const [k, old] of this.ready) {
      if (this.bytes <= this.capBytes || k === key) break;
      this.ready.delete(k);
      this.bytes -= old.length * old.numberOfChannels * 4;
    }
  }

  private flip(b: AudioBuffer): AudioBuffer {
    const out = new AudioBuffer({ numberOfChannels: b.numberOfChannels, length: b.length, sampleRate: b.sampleRate });
    for (let c = 0; c < b.numberOfChannels; c++) { out.getChannelData(c).set(b.getChannelData(c)); out.getChannelData(c).reverse(); }
    return out;
  }

  private slot(urgent: boolean): Promise<void> {
    if (this.running < PARALLEL) { this.running++; return Promise.resolve(); }
    return new Promise((go) => { if (urgent) this.queue.unshift(go); else this.queue.push(go); });
  }
  private free(): void {
    const next = this.queue.shift();
    if (next) next(); else this.running--;
  }

  private async make(id: string, note: number, urgent: boolean): Promise<AudioBuffer | null> {
    if (id.startsWith('sample:')) {
      const data = await sources.sample(id), length = data?.channels[0]?.length ?? 0;
      if (!data || !length) return null;
      const b = new AudioBuffer({ numberOfChannels: Math.min(2, data.channels.length), length, sampleRate: data.sampleRate });
      for (let c = 0; c < b.numberOfChannels; c++) b.getChannelData(c).set(data.channels[c].subarray(0, length));
      return b;
    }
    await this.slot(urgent);
    try {
      const synth = this.recipe(id, note);
      if (!synth) return null;
      const off = new OfflineAudioContext(2, Math.max(1, Math.ceil(Math.min(30, synth.duration) * this.sampleRate)), this.sampleRate);
      synth.render(off, off.destination, 0);
      this.renders++;
      return tidy(await off.startRendering());
    } finally { this.free(); }
  }

  /** Melodic notes only come here to be played backwards. */
  private recipe(id: string, note: number): OneShotSynth | undefined {
    if (id.startsWith('kit:')) return sources.kitPiece(id, note);
    if (!isMelodic(id)) return sources.oneShot(id);
    const synth = sources.melodic(id);
    return synth && { duration: 2.5, render: (ctx, out, t) => synth.play(ctx, out, { note, velocity: 1, time: t }).release(t + 1) };
  }
}
