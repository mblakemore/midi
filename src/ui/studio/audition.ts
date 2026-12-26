/** Loops a backing track on the preview bus without touching the project or its transport. */
import { engine } from '../../audio/engine';
import { bus } from '../../bus';
import { tickToSeconds } from '../../seq/flatten';
import { TICKS_PER_BAR, type BackingTrack, type VoiceHandle } from '../../types';

export function playLoop(b: BackingTrack, muted: () => string[]): { stop(): void } {
  const len = b.bars * TICKS_PER_BAR, at = (t: number) => tickToSeconds(t, b.bpm, b.swing);
  const queue = b.parts.flatMap((part) => part.notes.filter((e) => e.t < len).map((e) => ({ part, e, start: at(e.t), end: at(Math.min(len, e.t + e.d)) }))).sort((x, y) => x.start - y.start);
  const loop = at(len), t0 = engine.now() + 0.1;
  let i = 0, round = 0, live: { v: VoiceHandle; end: number }[] = [], done = false;
  const tick = () => {
    const now = engine.now(), ahead = now + (document.hidden ? 1.4 : 0.35);
    while (queue.length && t0 + round * loop + queue[i].start < ahead) {
      const { part, e, start, end } = queue[i], time = t0 + round * loop + start;
      if (time > now - 0.05 && !muted().includes(part.id)) {
        const v = engine.trigger({ instrumentId: e.i ?? part.instrumentId, note: e.n, velocity: e.v, time, duration: end - start, trackId: 'preview', ...e.x, gain: part.volume * (e.x?.gain ?? 1), pan: part.pan ?? 0, reverb: part.reverb ?? 0 });
        live.push({ v, end: time + end - start });
      }
      if (++i >= queue.length) { i = 0; round++; }
    }
    live = live.filter((x) => x.end > now - 1);
  };
  void engine.preload([...new Set(b.parts.map((p) => p.instrumentId))]).catch(() => { /* loads on first use instead */ });
  tick();
  const timer = setInterval(tick, 100);
  const player = { stop() { if (done) return; done = true; off(); clearInterval(timer); engine.cancelScheduled('preview'); for (const x of live) x.v.release(); } };
  const off = bus.on('transport:start', player.stop);
  return player;
}
