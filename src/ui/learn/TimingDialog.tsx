/** Backing volume and the timing test that corrects for slow speakers, Bluetooth and screens. */
import { useEffect, useRef, useState } from 'react';
import { engine } from '../../audio/engine';
import { bus } from '../../bus';
import type { LearnPrefs } from '../../learn/progress';
import { Button, Dialog } from '../common';
import { createPort } from './clock';

const BEAT = 0.6, CLICKS = 12, WARM_UP = 3;

export default function TimingDialog({ prefs, onChange, onClose }: { prefs: LearnPrefs; onChange: (p: Partial<LearnPrefs>) => void; onClose: () => void }) {
  const [state, setState] = useState<'idle' | 'running' | 'done' | 'unsure'>('idle');
  const [taps, setTaps] = useState(0);
  const run = useRef<{ start: number; port: ReturnType<typeof createPort>; offsets: number[] } | null>(null);
  const timer = useRef(0);

  const tap = (at = performance.now()) => {
    const r = run.current; if (!r) return;
    const t = r.port.now() - (performance.now() - at) / 1000 - r.port.latency() - r.start;
    const beat = Math.round(t / BEAT);
    if (beat >= WARM_UP && beat < CLICKS && Math.abs(t - beat * BEAT) < 0.28) r.offsets.push(t - beat * BEAT);
    setTaps((n) => n + 1);
  };
  const tapRef = useRef(tap); tapRef.current = tap;
  const cancel = () => { if (run.current) engine.cancelScheduled(); run.current = null; window.clearTimeout(timer.current); };
  useEffect(() => {
    const off = bus.on('pad:down', (e) => { if (e.source !== 'learn' && e.source !== 'repeat') tapRef.current(e.time); });
    return () => { off(); cancel(); };
  }, []);

  const start = async () => {
    await engine.init();
    cancel();
    const port = createPort(), begin = port.now() + 0.4;
    run.current = { start: begin, port, offsets: [] };
    for (let i = 0; i < CLICKS; i++) port.click(begin + i * BEAT, i % 4 === 0);
    setTaps(0); setState('running');
    timer.current = window.setTimeout(() => {
      const o = (run.current?.offsets ?? []).sort((a, b) => a - b);
      run.current = null;
      if (o.length < 5) { setState('unsure'); return; }
      onChange({ calibration: Math.round(o[Math.floor(o.length / 2)] * 1000) / 1000 });
      setState('done');
    }, (0.4 + CLICKS * BEAT + 0.3) * 1000);
  };
  const ms = Math.round(prefs.calibration * 1000);
  return (
    <Dialog title="Sound and timing" width={520} onClose={onClose}>
      <div className="lr-timing">
        <label className="sj-field"><span>Backing band volume: {Math.round(prefs.backing * 100)}%</span>
          <input type="range" min={0} max={150} step={5} value={Math.round(prefs.backing * 100)} onChange={(e) => onChange({ backing: Number(e.target.value) / 100 })} /></label>
        <section>
          <h3>Do your hits feel late even when they sound right?</h3>
          <p className="sj-dim">Wireless speakers and some screens add a delay. Tap along with twelve clicks, on any pad or on the button, and we will correct for it.</p>
          <button type="button" className="lr-tapper" data-on={state === 'running'} onPointerDown={() => { if (state === 'running') tap(); }}
            onKeyDown={(e) => { if (state === 'running' && !e.repeat && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); tap(); } }}
            onClick={() => { if (state !== 'running') void start(); }}>
            {state === 'running' ? (taps ? 'Keep tapping… ' + taps : 'Tap here on every click') : state === 'idle' ? 'Start the timing test' : 'Test again'}
          </button>
          <p role="status">{state === 'done' ? 'Done. Your hits are now shifted by ' + ms + ' ms.' : state === 'unsure' ? 'That was not enough taps to be sure. Try again and tap on every click.' : ''}</p>
        </section>
        <label className="sj-field"><span>Correction: {ms} ms</span>
          <input type="range" min={-200} max={300} step={5} value={ms} onChange={(e) => onChange({ calibration: Number(e.target.value) / 1000 })} /></label>
        <div className="sj-row"><Button small onClick={() => onChange({ calibration: 0 })} disabled={ms === 0}>Reset correction</Button></div>
      </div>
    </Dialog>
  );
}
