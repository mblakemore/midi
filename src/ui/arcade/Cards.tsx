/** Pause, result and trouble cards. All of them also work from the pads (see PAUSE_PADS and donePads in host.ts). */
import { useEffect, useRef, useState } from 'react';
import { donePads, useStage, type Host } from '../../arcade/host';
import { levelKey, useArcade } from '../../arcade/progress';
import type { GameMeta } from '../../arcade/types';
import { bus } from '../../bus';
import { useLive } from '../../input/live';
import { Button, reducedMotion, Toggle } from '../common';
import { StarShape, Ticket } from './Bits';
import { chime } from './chime';
import { overrideOf, type Looks } from './hands';
import { DONE_PAD, ENTRY_LETTERS, entryLooks, startEntry, tap, type Entry } from './initials';
import { jamToStudio } from './jam';
import { useArcadeNav, type Run } from './nav';

export function PauseCard({ host, onRestart, onLeave }: { host: Host; onRestart: () => void; onLeave: () => void }) {
  const why = useStage((s) => s.why), prefs = useArcade((s) => s.prefs), set = useArcade((s) => s.setPrefs);
  return (
    <div className="ar-veil"><section className="ar-card" role="dialog" aria-label="Paused">
      <h2>Paused</h2>{why && <p className="ar-why">{why}</p>}
      <div className="ar-actions"><Button variant="primary" autoFocus onClick={() => host.resume()}>Carry on</Button><Button onClick={onRestart}>Restart</Button><Button onClick={onLeave}>Leave</Button></div>
      <Toggle checked={prefs.captions} onChange={(captions) => set({ captions })} label="Sound captions" hint="Describe the sounds that matter" />
      <Toggle checked={prefs.bigLegend} onChange={(bigLegend) => set({ bigLegend })} label="Large pad map" />
      <p className="sj-dim ar-tip">On the controller: Play carries on, Record starts again.</p>
    </section></div>
  );
}
export function ErrorCard({ onRestart, onLeave }: { onRestart: () => void; onLeave: () => void }) {
  const error = useStage((s) => s.error);
  return (
    <div className="ar-veil"><section className="ar-card" role="alertdialog" aria-label="This game stopped">
      <h2>This game stopped</h2><p>{error}</p>
      <div className="ar-actions"><Button variant="primary" autoFocus onClick={onRestart}>Try again</Button><Button onClick={onLeave}>Leave</Button></div>
    </section></div>
  );
}

/** Milliseconds from the end of a level until the card listens (as in host.ts), and how long the pads must rest before that. */
const GUARD = 1300, REST = 700, SIGN_PAD = 2;
/**
 * The host refuses pads on this card until 1.3 s after doneAt. Moving that moment is what keeps a drum roll, or somebody
 * writing initials, from choosing a button.
 */
const hold = (host: Host, until: number) => host.holdCard(until);
const show = (looks: Looks) => { useLive.setState({ override: overrideOf(looks) }); useStage.setState({ looks }); };

/** Counts the score up, then lands the stars one after another. */
function useShow(score: number, stars: number): { count: number; landed: number } {
  const calm = reducedMotion(), [at, setAt] = useState(calm ? { count: score, landed: stars } : { count: 0, landed: 0 });
  useEffect(() => {
    if (calm) { if (stars) chime.star(3); return; }
    const begin = performance.now(), length = score > 0 ? 900 : 0;
    let raf = 0, step = -1, landed = 0;
    const tick = (now: number) => {
      const t = Math.max(0, now - begin), k = length ? Math.min(1, t / length) : 1, n = Math.min(stars, Math.max(0, Math.floor((t - length) / 330)));
      const s = Math.floor(k * 14);
      if (s !== step && k < 1) { step = s; chime.tick(k); }
      if (n > landed) { landed = n; chime.star(n); }
      setAt({ count: k < 1 ? score * (1 - (1 - k) ** 3) : score, landed });
      if (k < 1 || landed < stars) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [score, stars, calm]);
  return at;
}

export function ResultCard({ game, run, host }: { game: GameMeta; run: Run; host: Host }) {
  const r = useStage((s) => s.result);
  return r && <Result game={game} run={run} host={host} r={r} />;
}
function Result({ game, run, host, r }: { game: GameMeta; run: Run; host: Host; r: NonNullable<ReturnType<typeof useStage.getState>['result']> }) {
  const rec = useStage((s) => s.recorded), jam = useStage((s) => s.jam);
  const scores = useArcade((s) => s.levels[levelKey(game.id, run.level)]?.scores), sign = useArcade((s) => s.sign), name = useArcade((s) => s.prefs.name);
  const [taken, setTaken] = useState(false), [ready, setReady] = useState(false), [entry, setEntry] = useState<Entry | null>(null);
  const input = useRef<HTMLInputElement>(null), first = useRef<HTMLDivElement>(null), signing = useRef<Entry | null>(null), until = useRef(0);
  const { count, landed } = useShow(Math.round(r.score), r.stars);
  const nav = useArcadeNav.getState(), next = host.canNext && r.stars > 0, ranked = !!rec?.rank, again = () => nav.play(run);
  const forward = () => { const l = game.levels[game.levels.findIndex((x) => x.id === run.level) + 1]; if (l) nav.play({ level: l.id, difficulty: run.difficulty }); };
  const opened = game.levels.find((l) => l.id === rec?.opened);

  const cardLooks = (off: boolean) => show(Object.fromEntries(Object.entries<Looks[number]>({ ...donePads(next), ...(ranked ? { [SIGN_PAD]: { label: 'Sign', emoji: '✍️', color: '#ff8fc3', glow: !off } } : {}) }).map(([i, l]) => [i, { ...l, off }])));
  const write = (e: Entry) => { signing.current = e; setEntry(e); show(entryLooks(e)); if (e.text) sign(game.id, run.level, r.score, e.text); };
  const begin = () => { if (signing.current) return; hold(host, Infinity); write(startEntry(useArcade.getState().prefs.name)); };
  const finish = () => {
    if (!signing.current) return;
    signing.current = null; setEntry(null); chime.news();
    // Wait again: the hit that ended the writing must not also press a button.
    until.current = performance.now() + REST; hold(host, until.current); cardLooks(false);
  };
  useEffect(() => {
    until.current = performance.now() + GUARD;
    cardLooks(true);
    let timer = 0;
    const arm = () => { const left = until.current - performance.now(); if (left > 0) { timer = window.setTimeout(arm, left); return; } setReady(true); if (!signing.current) { cardLooks(false); if (!first.current?.contains(document.activeElement) && document.activeElement !== input.current) first.current?.querySelector('button')?.focus(); } };
    arm();
    const offs = [
      bus.on('pad:down', (e) => {
        if (e.source === 'repeat' || e.source === 'learn') return;
        const now = performance.now(), pad = e.pad % 16;
        if (signing.current) { if (pad === DONE_PAD) finish(); else { const after = tap(signing.current, pad, now); if (after !== signing.current) { chime.pick(pad); write(after); } } return; }
        if (now < until.current) { until.current = Math.max(until.current, now + REST); hold(host, until.current); return; }
        // The letter keys are pads as well: with a keyboard it is easier to type.
        if (pad === SIGN_PAD && ranked) { begin(); if (e.source === 'keyboard') setTimeout(() => { input.current?.focus(); input.current?.select(); }, 0); }
      }),
      bus.on('control', (e) => {
        const now = signing.current;
        if (!now) return;
        if (e.id.startsWith('K1')) { const letter = ENTRY_LETTERS[Math.min(ENTRY_LETTERS.length - 1, Math.floor(e.value * ENTRY_LETTERS.length))], text = (now.fresh ? '' : now.text.slice(0, -1)) + letter; if (text !== now.text) write({ text, pad: null, at: performance.now(), fresh: false }); }
        else if (e.id === 'PLAY' && e.value > 0) finish();
      }),
    ];
    return () => { clearTimeout(timer); offs.forEach((f) => f()); };
  }, []);
  return (
    <div className={'ar-veil is-result' + (ready ? '' : ' hub-wait')}><section className="ar-card hub-result" role="dialog" aria-label="Result" data-testid="arcade-result" data-win={r.win} data-stars={r.stars} data-ready={ready} data-signing={!!entry}>
      {run.day && <p className="hub-tag">Today’s challenge</p>}
      <h2>{r.headline ?? (r.win ? 'Well played' : 'Not this time')}</h2>
      <div className="hub-land" role="img" aria-label={r.stars + ' of 3 stars'}>{[1, 2, 3].map((n) => <StarShape key={n} className={n <= landed ? 'on' : ''} />)}</div>
      <p className="ar-total" aria-label={Math.round(r.score).toLocaleString('en') + ' points'}>{Math.round(count).toLocaleString('en')}</p>
      <p className="hub-news">{rec?.newBest && <span className="best">New best!</span>}{!!rec && <span className="tickets"><Ticket />+{rec.tickets} tickets</span>}{opened && <span className="open">{opened.name} is open</span>}</p>
      {!!r.stats?.length && <dl>{r.stats.map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd></div>)}</dl>}
      {r.tip && <p className="ar-tip">{r.tip}</p>}
      {ranked && <div className={'hub-sign-row' + (entry ? ' is-on' : '')}>
        <label>Your initials<input ref={input} className="sj-input" type="text" maxLength={3} autoComplete="off" spellCheck={false} value={entry ? entry.text : name}
          onFocus={begin} onBlur={finish} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.currentTarget.blur(); first.current?.querySelector('button')?.focus(); } }}
          onChange={(e) => write({ text: e.target.value.toUpperCase().replace(/[^A-Z0-9 ★♥]/g, '').slice(0, 3), pad: null, at: performance.now(), fresh: false })} /></label>
        <span className="sj-dim">{entry ? 'Hit a pad again for its next letter. Pad 1 is Done.' : 'Pad 3 to sign'}</span></div>}
      {!!scores?.length && <ol className="ar-scores">{scores.map((s, i) => <li key={s.at + '-' + s.score} className={i + 1 === rec?.rank ? 'mine' : ''}><i>{i + 1}</i><span>{s.name}</span><b>{s.score.toLocaleString('en')}</b></li>)}</ol>}
      <div className="ar-actions" ref={first}>
        {next && <Button variant="primary" onClick={forward}>Next level</Button>}
        <Button variant={next ? undefined : 'primary'} onClick={again}>Play again</Button>
        {jam && <Button disabled={taken} onClick={() => { jamToStudio(jam); setTaken(true); }}>{taken ? 'In your project' : 'Take it to the studio'}</Button>}
        <Button onClick={nav.leaveRun}>Leave</Button>
      </div>
    </section></div>
  );
}
