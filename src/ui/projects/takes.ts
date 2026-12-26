/** Live takes: record everything you hear while you play. The recorder keeps going while its window is closed,
 *  so a small "recording" pill stays on screen until you stop. */
import { create } from 'zustand';
import { masterRecorder, type Take } from '../../audio/export';
import { toast } from '../../bus';
import { useStore } from '../../store';
import { clockTime } from './files';
import './projects.css';

export const useTakes = create<{ takes: Take[]; since: number | null }>()(() => ({ takes: [], since: null }));

let pill: HTMLButtonElement | null = null, timer: ReturnType<typeof setInterval> | undefined;
function showPill(since: number): void {
  pill = document.createElement('button');
  pill.type = 'button';
  pill.className = 'take-pill';
  pill.setAttribute('aria-label', 'Stop recording this take');
  const dot = document.createElement('i'), time = document.createElement('span'), stop = document.createElement('b');
  stop.textContent = 'Stop';
  pill.append(dot, time, stop);
  pill.onclick = () => void stopTake();
  document.body.append(pill);
  const tick = () => {
    time.textContent = clockTime((performance.now() - since) / 1000);
    if (!masterRecorder.active) clear(); // stopped by a pad or button on the controller
  };
  tick();
  timer = setInterval(tick, 500);
}
function clear(): void {
  clearInterval(timer);
  pill?.remove(); pill = null;
  useTakes.setState({ since: null });
}

export async function startTake(): Promise<void> {
  if (masterRecorder.active) throw new Error('A recording is already running.');
  await masterRecorder.start();
  const since = performance.now();
  useTakes.setState({ since });
  showPill(since);
}
export async function stopTake(): Promise<void> {
  const take = await masterRecorder.stop();
  clear();
  if (!take) { toast('Nothing was recorded.'); return; }
  useTakes.setState((s) => ({ takes: [take, ...s.takes] }));
  if (useStore.getState().dialog !== 'export') toast('Got it! ' + clockTime(take.duration) + ' recorded.', 'fun', { label: 'Listen', run: openTakes });
}
export const openTakes = () => { startTab.current = 'live'; useStore.getState().set({ dialog: 'export' }); };
/** Which tab the export window opens on next. */
export const startTab: { current: 'song' | 'live' | 'video' } = { current: 'song' };
