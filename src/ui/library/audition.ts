import { engine } from '../../audio/engine';
import { previewAction } from '../../input/perform';
import { defaultNote, padActionFor, type Entry } from './sounds';

let stops: (() => void)[] = [];
let timers: ReturnType<typeof setTimeout>[] = [];
export function stopAudition(): void {
  timers.forEach(clearTimeout); timers = [];
  stops.forEach((f) => f()); stops = [];
}
/** Plays a sound on its own. Instruments play a tiny riff unless one note is asked for; kits play kick, hat, snare. */
export async function audition(e: Entry, note?: number): Promise<void> {
  stopAudition();
  if (!engine.ready) await engine.init().catch(() => {});
  const play = (n?: number, whole: Entry = e) => { stops.push(previewAction(padActionFor(whole, n))); };
  if (e.kind === 'melodic' && note === undefined) {
    const root = defaultNote(e);
    [0, 7, 12].forEach((step, i) => timers.push(setTimeout(() => play(root + step), i * 140)));
  } else if (e.kind === 'drumkit' && e.note === undefined) {
    [36, 42, 38, 42].forEach((n, i) => timers.push(setTimeout(() => play(undefined, { ...e, note: n }), i * 150)));
  } else play(note);
}
