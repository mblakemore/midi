/** Bridges the audio engine to a lesson: a smooth clock, latency, and sounds. */
import { engine } from '../../audio/engine';
import type { SessionPort } from '../../learn/session';

/** The audio clock moves in little jumps. This follows it on average, using the page clock in between. */
function smoothClock(): () => number {
  let estimate: number | null = null, last = 0, wasReady = false;
  return () => {
    const page = performance.now() / 1000;
    const ready = engine.ready;
    const raw = ready ? engine.now() : page;
    const guess = estimate === null || ready !== wasReady ? raw : estimate + (page - last);
    const error = raw - guess;
    estimate = Math.abs(error) > 0.08 ? raw : guess + error * 0.04;
    last = page; wasReady = ready;
    return estimate;
  };
}

/** Seconds from scheduling a sound until it leaves the speaker, as far as the browser knows. */
export function outputLatency(): number {
  const c = engine.ctx;
  const v = c ? c.outputLatency || c.baseLatency || 0 : 0;
  return Number.isFinite(v) ? Math.min(0.3, Math.max(0, v)) : 0;
}

export function createPort(): SessionPort {
  return {
    now: smoothClock(),
    latency: outputLatency,
    trigger: (o) => { engine.trigger(o); },
    click: (t, accent) => engine.click(t, accent),
    cancel: () => { engine.cancelScheduled(); engine.stopAll('backing'); },
  };
}
