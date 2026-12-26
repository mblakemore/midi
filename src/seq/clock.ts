/** A steady wake-up call. Runs in a worker because browsers throttle page timers in background tabs. */
const SOURCE = 'let id; onmessage = (e) => { clearInterval(id); if (e.data > 0) id = setInterval(() => postMessage(0), e.data); };';

export function createClock(onTick: () => void): { start(ms: number): void; stop(): void } {
  let worker: Worker | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let running = 0;
  const startTimer = (ms: number) => { clearInterval(timer); timer = setInterval(onTick, ms); };
  const makeWorker = (): Worker | null => {
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || !URL.createObjectURL) return null;
    try {
      const url = URL.createObjectURL(new Blob([SOURCE], { type: 'text/javascript' }));
      const w = new Worker(url);
      w.onmessage = () => { if (running) onTick(); };
      // Blocked by a content policy: carry on with a page timer.
      w.onerror = () => { worker = null; if (running) startTimer(running); };
      return w;
    } catch { return null; }
  };
  return {
    start(ms) {
      running = ms;
      worker ??= makeWorker();
      if (worker) worker.postMessage(ms); else startTimer(ms);
    },
    stop() { running = 0; worker?.postMessage(0); clearInterval(timer); },
  };
}
