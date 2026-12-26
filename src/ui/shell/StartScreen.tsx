/** The first thing anyone sees: the whole window is a pad grid, and the biggest pad starts the app. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { engine } from '../../audio/engine';
import { bus, toast } from '../../bus';
import { midi } from '../../midi/midi';
import { useStore } from '../../store';
import { inkOn } from '../common/color';
import { Icon } from '../common';
import { currentTheme } from './themes';

type Tile = { col: number; row: number; letter?: string; tone: number };
function layout(cols: number, rows: number, words: { text: string; col: number; row: number }[], hole: [number, number, number, number]): Tile[] {
  const out: Tile[] = [];
  for (let row = 1; row <= rows; row++) for (let col = 1; col <= cols; col++) {
    if (col >= hole[0] && col < hole[2] && row >= hole[1] && row < hole[3]) continue;
    const w = words.find((x) => x.row === row && col >= x.col && col < x.col + x.text.length);
    out.push({ col, row, letter: w?.text[col - w.col], tone: w ? col - w.col + (w.row - words[0].row) * 4 : (col * 3 + row * 5) % 8 });
  }
  return out;
}
const WIDE = layout(11, 7, [{ text: 'STARJAM', col: 3, row: 3 }], [5, 4, 8, 6]);
const TALL = layout(6, 11, [{ text: 'STAR', col: 2, row: 4 }, { text: 'JAM★', col: 2, row: 5 }], [2, 6, 6, 8]);

export default function StartScreen({ onDone }: { onDone: () => void }) {
  const [state, setState] = useState<'idle' | 'busy' | 'leaving'>('idle');
  const [nudged, setNudged] = useState(false);
  const themeId = useStore((s) => s.settings.themeId);
  const colors = useMemo(() => currentTheme().padPalette, [themeId]);
  const started = useRef(false);

  const start = async () => {
    if (started.current) return;
    started.current = true;
    setState('busy');
    // Both calls must begin inside the gesture. The MIDI permission question must not hold up the sound.
    const audio = engine.init();
    void midi.connect();
    try { await audio; } catch (e) { toast('Sound could not start: ' + (e instanceof Error ? e.message : String(e)) + '. Check your audio device, then reload.', 'error'); }
    setState('leaving');
    setTimeout(onDone, 320);
  };
  const live = useRef(start); live.current = start;

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || ['Tab', 'Shift', 'Escape', 'CapsLock'].includes(e.key) || /^F\d+$/.test(e.key)) return;
      if (useStore.getState().dialog || document.querySelector('dialog[open]')) return;
      e.preventDefault(); e.stopPropagation(); void live.current();
    };
    window.addEventListener('keydown', key, true);
    // The browser does not count a MIDI hit as a gesture, so sound cannot start from the hardware.
    const offs = [bus.on('pad:down', (e) => e.source === 'midi' && setNudged(true)), bus.on('control', (e) => e.source === 'midi' && setNudged(true))];
    return () => { window.removeEventListener('keydown', key, true); offs.forEach((f) => f()); };
  }, []);

  const tiles = (list: Tile[], kind: string) => list.map((t) => (
    <i key={kind + t.col + '-' + t.row} className={kind + (t.letter ? ' letter' : '')} aria-hidden="true"
      style={{ gridArea: t.row + ' / ' + t.col, ['--c' as string]: colors[t.tone % colors.length], ['--ink' as string]: inkOn(colors[t.tone % colors.length]), animationDelay: ((t.col + t.row) * 0.17).toFixed(2) + 's' }}>{t.letter}</i>
  ));
  return (
    <div className={'shell-start ' + state} onClick={() => void start()}>
      <h1 className="shell-sr">StarJam</h1>
      <div className="grid">
        {tiles(WIDE, 'wide')}{tiles(TALL, 'tall')}
        <button type="button" data-testid="start" autoFocus className={'go' + (nudged ? ' nudged' : '')}>
          <Icon name="play" />
          <strong>{state === 'busy' ? 'Warming up…' : nudged ? 'Tap here once' : 'Press to play'}</strong>
          <span>{nudged ? 'I can feel your pads! One tap on the screen switches the sound on.' : 'Starrypad, keyboard, mouse or touch'}</span>
        </button>
      </div>
    </div>
  );
}
