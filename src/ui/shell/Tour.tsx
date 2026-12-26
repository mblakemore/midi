/** First-run coach. Never blocks the app: each step completes by simply doing the thing. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { bus } from '../../bus';
import { useStore } from '../../store';
import { Button } from '../common';

interface Step { target: string; title: string; text: string; done?: (next: () => void) => () => void }
const STEPS: Step[] = [
  { target: 'pads', title: 'Hit a few pads', text: 'Use your Starrypad, tap the screen, or play the keys from Z up to 4.',
    done: (next) => { let n = 0; return bus.on('pad:down', () => { if (++n === 4) setTimeout(next, 500); }); } },
  { target: 'surprise', title: 'Need a band?', text: 'Surprise me writes a whole jam you can play over and change.',
    done: (next) => { const el = document.querySelector('[data-tour="surprise"]'); el?.addEventListener('click', next); return () => el?.removeEventListener('click', next); } },
  { target: 'fx', title: 'Hold an effect', text: 'Keep one pressed while the music plays. Let go and it snaps back.',
    done: (next) => { const el = document.querySelector('[data-tour="fx"]'), go = () => setTimeout(next, 900); el?.addEventListener('pointerup', go); return () => el?.removeEventListener('pointerup', go); } },
  { target: 'nav', title: 'Make it yours', text: 'Controller changes what every pad does, Studio builds the song, Learn teaches you to play. Press ? any time for the cheat sheet.' },
];

export default function Tour() {
  const [i, setI] = useState(0);
  const [box, setBox] = useState<DOMRect | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ left: 0, top: 0 });
  const step = STEPS[i];
  const finish = () => useStore.getState().setSettings({ tourDone: true });
  const next = () => { if (i + 1 < STEPS.length) setI(i + 1); else finish(); };

  useEffect(() => step.done?.(next), [i]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const place = () => {
      const visible = [...document.querySelectorAll('[data-tour="' + step.target + '"]')].map((e) => e.getBoundingClientRect()).find((r) => r.width > 0);
      const c = card.current;
      setBox(visible ?? null);
      if (!c) return;
      const W = innerWidth, H = innerHeight, w = c.offsetWidth, h = c.offsetHeight, m = 16;
      if (!visible) return setAt({ left: (W - w) / 2, top: H - h - 90 });
      const midY = visible.top + visible.height / 2 - h / 2, midX = visible.left + visible.width / 2 - w / 2;
      const spots = [
        { left: visible.right + m, top: midY }, { left: visible.left - w - m, top: midY },
        { left: midX, top: visible.top - h - m }, { left: midX, top: visible.bottom + m },
      ];
      const fits = spots.find((p) => p.left >= 8 && p.left + w <= W - 8 && p.top + h > 40 && p.top >= 8 && p.top + h <= H - 8)
        ?? spots.slice(0, 2).find((p) => p.left >= 8 && p.left + w <= W - 8) ?? { left: W - w - m, top: H - h - m };
      setAt({ left: Math.max(8, Math.min(W - w - 8, fits.left)), top: Math.max(8, Math.min(H - h - 8, fits.top)) });
    };
    place();
    const again = setInterval(place, 400);
    addEventListener('resize', place);
    return () => { clearInterval(again); removeEventListener('resize', place); };
  }, [i, step.target]);

  return (
    <>
      {box && <div className="shell-ring" aria-hidden="true" style={{ left: box.left - 6, top: box.top - 6, width: box.width + 12, height: box.height + 12 }} />}
      <div ref={card} className="shell-tour" role="region" aria-label="Quick tour" style={at}>
        <strong>{step.title}</strong>
        <p>{step.text}</p>
        <div className="sj-row">
          <span className="dots" aria-label={'Step ' + (i + 1) + ' of ' + STEPS.length}>{STEPS.map((s, k) => <i key={s.target} className={k <= i ? 'on' : ''} />)}</span>
          {i + 1 < STEPS.length && <Button small variant="ghost" onClick={finish}>Skip tour</Button>}
          <Button small variant="primary" onClick={next}>{i + 1 < STEPS.length ? 'Next' : 'Got it'}</Button>
        </div>
      </div>
    </>
  );
}
