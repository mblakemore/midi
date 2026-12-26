/** What every control does right now. Opens over any screen. */
import { useEffect, useRef, type ReactNode } from 'react';
import { BANK_COLORS } from '../../defaults';
import { COMMAND_IDS, COMMANDS } from '../../input/commands';
import { PARAMS } from '../../input/params';
import { getState, useStore } from '../../store';
import type { BankIndex, ControlId, ControlTarget, Track } from '../../types';
import { Button, Segmented } from '../common';
import { BANK_LETTERS } from './assign';
import Starrypad from './Starrypad';
import './cheatsheet.css';

const close = () => getState().set({ cheatSheet: false });
function describe(t: ControlTarget, tracks: Track[]): string {
  if (t.type === 'none') return 'Not set';
  if (t.type === 'command') return COMMANDS[t.command].name;
  const track = t.trackId ? tracks.find((x) => x.id === t.trackId)?.name : undefined;
  return PARAMS[t.param].name + (track ? ' (' + track + ')' : '');
}

export default function CheatSheet() {
  const ref = useRef<HTMLDivElement>(null);
  const bank = useStore((s) => s.bank);
  const controls = useStore((s) => s.project.controls);
  const tracks = useStore((s) => s.project.tracks);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      if (e.key === 'Tab') { // keep focus inside while it covers the app
        const all = [...(ref.current?.querySelectorAll<HTMLElement>('button') ?? [])], i = all.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        all[(i + (e.shiftKey ? -1 + all.length : 1)) % all.length]?.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); before?.focus?.(); };
  }, []);
  const row = (name: ReactNode, id: ControlId) => <li key={id}><b>{name}</b><span>{describe(controls[id], tracks)}</span></li>;
  return (
    <div ref={ref} className="cs" role="dialog" aria-modal="true" aria-label="Cheat sheet" tabIndex={-1} onClick={close}>
      <div className="cs-in">
        <header>
          <h2>What everything does</h2>
          <div onClick={(e) => e.stopPropagation()}><Segmented label="Pad bank" value={bank} options={BANK_LETTERS.map((l, i) => ({ value: i as BankIndex, label: 'Bank ' + l }))} onChange={(b) => getState().set({ bank: b })} /></div>
          <Button onClick={close}>Close</Button>
        </header>
        <div className="cs-main">
          <Starrypad mode="static" />
          <div className="cs-lists">
            <section><h3>Knobs and faders</h3>
              {([0, 1, 2] as BankIndex[]).map((b) => <ul key={b} style={{ ['--c' as string]: BANK_COLORS[b] }}><li className="cs-bank">Bank {BANK_LETTERS[b]}</li>{(['K1', 'K2', 'F1', 'F2'] as const).map((c) => row(c, (c + ':' + b) as ControlId))}</ul>)}
            </section>
            <section><h3>Buttons</h3><ul>{row('A', 'A')}{row('B', 'B')}{row('Play', 'PLAY')}{row('Rec', 'REC')}</ul>
              <p>Bank, Note Repeat, Full Level, Shift and the arrows work inside the real unit. On screen they run StarJam’s own versions.</p>
            </section>
            <section><h3>Computer keyboard</h3><ul>
              <li><b><kbd>Z</kbd> to <kbd>V</kbd></b><span>Pads 1 to 4</span></li><li><b><kbd>A</kbd> to <kbd>F</kbd></b><span>Pads 5 to 8</span></li>
              <li><b><kbd>Q</kbd> to <kbd>R</kbd></b><span>Pads 9 to 12</span></li><li><b><kbd>1</kbd> to <kbd>4</kbd></b><span>Pads 13 to 16</span></li>
              {COMMAND_IDS.filter((c) => COMMANDS[c].shortcut).map((c) => <li key={c}><b><kbd>{COMMANDS[c].shortcut}</kbd></b><span>{COMMANDS[c].name}</span></li>)}
            </ul></section>
          </div>
        </div>
        <footer>Press Esc or ? or click anywhere to close</footer>
      </div>
    </div>
  );
}
