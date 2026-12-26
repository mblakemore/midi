/** Getting audio files in: picking, decoding, and handing them to the sampler dialog. */
import { engine } from '../../audio/engine';
import { MAX_SAMPLE_SECONDS, type SampleData } from '../../persist/samples';

const MAX_BYTES = 100 * 1024 * 1024;
let waiting: File | null = null;
/** The file chosen before the dialog opened, once. */
export const takeWaitingFile = (): File | null => { const f = waiting; waiting = null; return f; };

export function pickAudioFile(onPicked: (f: File) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'audio/*,.wav,.mp3,.ogg,.m4a,.flac,.aac';
  input.onchange = () => { const f = input.files?.[0]; if (f) { waiting = f; onPicked(f); } };
  input.click();
}

export function fromBuffer(b: AudioBuffer): SampleData {
  const length = Math.min(b.length, Math.floor(b.sampleRate * MAX_SAMPLE_SECONDS));
  return { sampleRate: b.sampleRate, channels: Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i).slice(0, length)) };
}
/** cut is true when only the first minute was kept. */
export async function decodeFile(f: File): Promise<{ data: SampleData; name: string; cut: boolean }> {
  if (f.size > MAX_BYTES) throw new Error('That file is too big. Try one under 100 MB.');
  let b: AudioBuffer;
  try { b = await (engine.ctx ?? new OfflineAudioContext(1, 1, 44100)).decodeAudioData(await f.arrayBuffer()); } catch { throw new Error('This browser cannot read that file as audio. WAV and MP3 work everywhere.'); }
  if (!b.length) throw new Error('That file has no sound in it.');
  return { data: fromBuffer(b), name: f.name.replace(/\.[^.]+$/, '').slice(0, 40), cut: b.duration > MAX_SAMPLE_SECONDS };
}
