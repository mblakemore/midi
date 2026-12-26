/** Momentary effects. Hold with a finger, the mouse or Space; Latch keeps them on so both hands stay free. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { engine } from '../../audio/engine';
import { FX_IDS, FX_INFO } from '../../input/fx';
import type { FxId } from '../../types';

/** Each picture is what the effect does to a wave. */
const SHAPE: Record<FxId, string> = {
  stutter: 'M3 13V5h5v8M13 13V5h5v8M23 13V5h5v8',
  tapestop: 'M2 9c1-7 2-7 3 0s2 7 3.5 0 3.2-6 5.2 0 4.3 5 7.3 0 5-1.5 9 0',
  filterdown: 'M2 4.5h13c6 0 7 9 15 9', filterup: 'M2 13.5c8 0 9-9 15-9h13',
  echoout: 'M4 2v14M11 4.5v9M18 6.5v5M24.5 7.8v2.4M30 8.9v.2',
  reverbwash: 'M5 9h.1M10 5a6 6 0 0 1 0 8M16 3a10 10 0 0 1 0 12M22 1.5a14 14 0 0 1 0 15',
  crush: 'M2 14h4V9h5V4h6v5h5v5h8', gate: 'M2 9h5M13.5 9h5M25 9h5', wobble: 'M2 9c2-9 5-9 7 0s5 9 7 0 5-9 7 0 5 9 7 0',
};

export default function FxDeck() {
  const [on, setOn] = useState<ReadonlySet<FxId>>(new Set());
  const [latch, setLatch] = useState(false);
  const held = useRef(new Set<FxId>());
  const put = useCallback((fx: FxId, down: boolean) => {
    if (held.current.has(fx) === down) return;
    if (down) { held.current.add(fx); engine.fxDown(fx); } else { held.current.delete(fx); engine.fxUp(fx); }
    setOn(new Set(held.current));
  }, []);
  useEffect(() => {
    const clear = () => { [...held.current].forEach((fx) => put(fx, false)); };
    const hide = () => { if (document.hidden) clear(); };
    addEventListener('blur', clear); document.addEventListener('visibilitychange', hide);
    return () => { removeEventListener('blur', clear); document.removeEventListener('visibilitychange', hide); clear(); };
  }, [put]);
  const flip = () => { if (latch) [...held.current].forEach((fx) => put(fx, false)); setLatch(!latch); };
  return (
    <section className="perform-fx" data-tour="fx" aria-label="Live effects">
      <header><b>{latch ? 'Tap for effects' : 'Hold for effects'}</b><button type="button" aria-pressed={latch} title="Effects stay on until you tap them again" onClick={flip}>Latch</button></header>
      <div className="keys">
        {FX_IDS.map((fx) => (
          <button type="button" key={fx} data-fx={fx} className={on.has(fx) ? 'on' : ''} aria-pressed={on.has(fx)} title={FX_INFO[fx].hint} style={{ ['--c' as string]: FX_INFO[fx].color }}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => { if (e.button) return; if (latch) put(fx, !held.current.has(fx)); else { e.currentTarget.setPointerCapture(e.pointerId); put(fx, true); } }}
            onLostPointerCapture={() => { if (!latch) put(fx, false); }}
            onKeyDown={(e) => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) put(fx, latch ? !held.current.has(fx) : true); }}
            onKeyUp={(e) => { if (!latch && (e.key === ' ' || e.key === 'Enter')) put(fx, false); }} onBlur={() => { if (!latch) put(fx, false); }}>
            <svg viewBox="0 0 32 18" aria-hidden="true"><path d={SHAPE[fx]} /></svg><span>{FX_INFO[fx].name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
