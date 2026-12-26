import { useState } from 'react';
import { useStore } from '../../store';
import { padName } from './sounds';
import './library.css';

/** Three banks of 4 x 4 pads, laid out like the hardware, for click-to-assign. */
export function PadPicker({ pad, onPick, verb = 'Put on' }: { pad: number | null; onPick: (pad: number) => void; verb?: string }) {
  const storeBank = useStore((s) => s.bank);
  const [bank, setBank] = useState<number>(pad === null ? storeBank : Math.floor(pad / 16));
  const pads = useStore((s) => s.project.pads);
  return (
    <div className="lib-choose">
      <div className="lib-banks" role="group" aria-label="Pad bank">
        {['A', 'B', 'C'].map((b, i) => <button type="button" key={b} aria-pressed={bank === i} aria-label={'Bank ' + b} onClick={() => setBank(i)}>{b}</button>)}
      </div>
      <div className="lib-pads">
        {[12, 13, 14, 15, 8, 9, 10, 11, 4, 5, 6, 7, 0, 1, 2, 3].map((i) => bank * 16 + i).map((i) => (
          <button type="button" key={i} aria-label={verb + ' pad ' + padName(i)} aria-pressed={pad === i} style={{ ['--c' as string]: pads[i].color }} onClick={() => onPick(i)}>{(i % 16) + 1}</button>
        ))}
      </div>
    </div>
  );
}
