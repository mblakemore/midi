/** User recordings, stored as mono or stereo Float32 PCM in IndexedDB. */
import { uid } from '../defaults';
import type { SampleMeta } from '../types';
import { db, storageError } from './db';
import { cleanColor, cleanEmoji, cleanText } from './validate';

export interface SampleData { sampleRate: number; channels: Float32Array[] }

export const MAX_SAMPLE_SECONDS = 60;
export const MIN_RATE = 8000;
export const MAX_RATE = 192000;

/** Checks shape and limits, and returns a private copy that is finite and within -1..1. Throws a readable message. */
export function cleanSampleData(data: SampleData): SampleData {
  const { sampleRate, channels } = data;
  if (!Number.isFinite(sampleRate) || sampleRate < MIN_RATE || sampleRate > MAX_RATE) throw new Error('This recording has an unsupported sample rate.');
  const length = channels[0]?.length ?? 0;
  if (!length) throw new Error('This recording is empty.');
  if (channels.length > 2 || channels.some((c) => c.length !== length)) throw new Error('This recording has an unsupported channel layout.');
  if (length > sampleRate * MAX_SAMPLE_SECONDS + 1) throw new Error('Recordings can be up to ' + MAX_SAMPLE_SECONDS + ' seconds long.');
  return {
    sampleRate,
    channels: channels.map((c) => {
      const out = new Float32Array(length);
      for (let i = 0; i < length; i++) { const v = c[i]; out[i] = v > 1 ? 1 : v < -1 ? -1 : v === v ? v : 0; }
      return out;
    }),
  };
}

/** Returns meta with id 'sample:…'; the caller adds it to project.samples. */
export async function saveSample(name: string, data: SampleData, look: { emoji?: string; color?: string } = {}): Promise<SampleMeta> {
  const clean = cleanSampleData(data);
  const id = 'sample:' + uid('rec');
  const createdAt = Date.now();
  try { await (await db()).put('samples', { id, createdAt, ...clean }); } catch (err) { throw storageError(err); }
  return {
    id, createdAt, name: cleanText(name, 40, 'My sound'), emoji: cleanEmoji(look.emoji, '🎤'), color: cleanColor(look.color, '#ff5cc8'),
    duration: clean.channels[0].length / clean.sampleRate,
  };
}

/** Used by the audio engine. */
export async function loadSample(id: string): Promise<SampleData | null> {
  try {
    const r = await (await db()).get('samples', id);
    return r ? { sampleRate: r.sampleRate, channels: r.channels } : null;
  } catch { return null; }
}

/** Removes the audio itself. Other projects, versions and undo steps may still use it, so the UI only removes
 *  a sound from the project and lets collectUnusedSamples clean up later. */
export async function deleteSample(id: string): Promise<void> {
  await (await db()).delete('samples', id);
}

const DAY = 86_400_000;
/** Deletes audio no saved project or version refers to. The age limit protects work in progress in other tabs. */
export async function collectUnusedSamples(olderThan = DAY): Promise<number> {
  const d = await db();
  const tx = d.transaction(['projects', 'snapshots', 'samples'], 'readwrite');
  const used = new Set<string>();
  for (const s of ['projects', 'snapshots'] as const) {
    for (let c = await tx.objectStore(s).openCursor(); c; c = await c.continue()) c.value.project.samples.forEach((x) => used.add(x.id));
  }
  let removed = 0;
  for (const key of await tx.objectStore('samples').getAllKeys()) {
    if (used.has(key)) continue;
    const r = await tx.objectStore('samples').get(key);
    if (r && Date.now() - r.createdAt >= olderThan) { await tx.objectStore('samples').delete(key); removed++; }
  }
  await tx.done;
  return removed;
}
