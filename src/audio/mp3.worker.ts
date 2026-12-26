import { mp3Encode } from './mp3';

const scope = self as unknown as { onmessage: (e: MessageEvent<{ channels: Float32Array[]; sampleRate: number; kbps: number }>) => void; postMessage(m: unknown, t?: Transferable[]): void };
scope.onmessage = (e) => {
  try {
    const parts: Uint8Array<ArrayBuffer>[] = [];
    for (const progress of mp3Encode(e.data.channels, e.data.sampleRate, e.data.kbps, parts)) scope.postMessage({ progress });
    scope.postMessage({ parts }, parts.map((p) => p.buffer));
  } catch (err) {
    scope.postMessage({ error: String(err) });
  }
};
