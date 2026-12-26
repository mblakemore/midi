import { clamp } from './dsp';

/** Builds a WAV from blocks, so long takes never need one giant float array. */
export class WavWriter {
  private parts: Uint8Array<ArrayBuffer>[] = [];
  private bytes = 0;
  frames = 0;
  constructor(private channels: number, private sampleRate: number, private bits: 16 | 24) {}

  push(data: Float32Array[]): void {
    const n = data[0]?.length ?? 0, ch = this.channels, size = this.bits / 8;
    const block = new Uint8Array(n * ch * size), view = new DataView(block.buffer);
    let at = 0;
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < ch; c++) {
        const x = clamp((data[c] ?? data[0])[i], -1, 1);
        if (this.bits === 16) {
          // Triangular dither hides rounding distortion; digital silence stays silent.
          const dither = x === 0 ? 0 : Math.random() - Math.random();
          view.setInt16(at, clamp(Math.round(x * 32767 + dither), -32768, 32767), true);
        } else {
          const v = Math.round(x * 8388607);
          block[at] = v & 255; block[at + 1] = (v >> 8) & 255; block[at + 2] = (v >> 16) & 255;
        }
        at += size;
      }
    }
    this.parts.push(block); this.bytes += block.length; this.frames += n;
  }

  finish(): Blob {
    const h = new DataView(new ArrayBuffer(44)), align = (this.channels * this.bits) / 8;
    const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) h.setUint8(at + i, s.charCodeAt(i)); };
    text(0, 'RIFF'); h.setUint32(4, 36 + this.bytes + (this.bytes & 1), true); text(8, 'WAVEfmt ');
    h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, this.channels, true);
    h.setUint32(24, this.sampleRate, true); h.setUint32(28, this.sampleRate * align, true);
    h.setUint16(32, align, true); h.setUint16(34, this.bits, true); text(36, 'data'); h.setUint32(40, this.bytes, true);
    return new Blob([h.buffer, ...this.parts, ...(this.bytes & 1 ? [new Uint8Array(1)] : [])], { type: 'audio/wav' });
  }
}
