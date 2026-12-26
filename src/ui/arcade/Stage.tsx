/** Fullscreen frame around a running game: HUD, coach line, captions, pad legend, pause and results. */
import { useEffect, useRef, useState } from 'react';
import { Host, useStage } from '../../arcade/host';
import { useArcade } from '../../arcade/progress';
import type { GameMeta } from '../../arcade/types';
import { Icon, reducedMotion } from '../common';
import { PauseCard, ErrorCard, ResultCard } from './Cards';
import Legend from './Legend';
import { useArcadeNav, type Run } from './nav';

function HudBar({ game, level, onPause }: { game: GameMeta; level: string; onPause: () => void }) {
  const hud = useStage((s) => s.hud), phase = useStage((s) => s.phase);
  const root = document.fullscreenElement !== null;
  const [full, setFull] = useState(root);
  useEffect(() => { const f = () => setFull(document.fullscreenElement !== null); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  const toggle = () => { (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => { /* not allowed here */ }); };
  return (
    <header className="ar-hud">
      <div className="ar-where"><b>{game.levels.find((l) => l.id === level)?.name}</b>{hud.goal && <span>{hud.goal}</span>}</div>
      <div className="ar-meters" aria-live="off">
        {hud.maxLives !== undefined && <span className="ar-lives" role="img" aria-label={(hud.lives ?? 0) + ' of ' + hud.maxLives + ' lives'}>{Array.from({ length: hud.maxLives }, (_, i) => <i key={i} className={i < (hud.lives ?? 0) ? 'on' : ''} />)}</span>}
        {hud.note && <span className="ar-note">{hud.note}</span>}
        {(hud.combo ?? 0) > 1 && <span className="ar-combo" key={hud.combo}>×{hud.combo}</span>}
        {hud.score !== undefined && <span className="ar-score" data-testid="arcade-score">{hud.score.toLocaleString('en')}</span>}
      </div>
      <div className="ar-tools">
        {document.fullscreenEnabled && <button type="button" onClick={toggle} aria-label={full ? 'Leave full screen' : 'Full screen'} title="Full screen"><Icon name={full ? 'minus' : 'plus'} size={20} /></button>}
        <button type="button" onClick={onPause} data-testid="arcade-pause" aria-label="Pause" title="Pause (Esc, or Play on the controller)" disabled={phase !== 'running' && phase !== 'countdown'}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1.6" /><rect x="14" y="4" width="5" height="16" rx="1.6" /></svg></button>
      </div>
      {hud.progress !== undefined && <div className="ar-progress" role="progressbar" aria-label="Level progress" aria-valuenow={Math.round(hud.progress * 100)}><i style={{ scale: Math.min(1, Math.max(0, hud.progress)) + ' 1' }} /></div>}
    </header>
  );
}

export default function Stage({ game, run }: { game: GameMeta; run: Run }) {
  const box = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<Host | null>(null);
  const nav = useArcadeNav.getState();
  const phase = useStage((s) => s.phase), count = useStage((s) => s.count), prompt = useStage((s) => s.prompt), caption = useStage((s) => s.caption), banner = useStage((s) => s.banner);
  const captions = useArcade((s) => s.prefs.captions);
  useEffect(() => {
    const again = () => { const now = useArcadeNav.getState(); if (now.run) now.play(now.run); };
    const next = () => { const l = game.levels[game.levels.findIndex((x) => x.id === run.level) + 1]; if (l) useArcadeNav.getState().play({ level: l.id, difficulty: run.difficulty }); };
    const stage = document.createElement('div');
    stage.className = 'ar-canvas';
    box.current?.append(stage);
    const h = new Host(game, run, stage, { restart: again, next, leave: () => useArcadeNav.getState().leaveRun() });
    (window as unknown as { __starjam: Record<string, unknown> }).__starjam.arcade = h;
    setHost(h);
    void h.start();
    return () => { h.destroy(); stage.remove(); };
  }, [game, run]);
  const shown = phase === 'running' || phase === 'countdown';
  return (
    <div className={'ar-stage is-' + phase + (reducedMotion() ? ' is-calm' : '')} style={{ '--g1': game.color, '--g2': game.color2 } as React.CSSProperties} data-testid="arcade-stage" data-phase={phase}>
      <div ref={box} className="ar-world" />
      {phase === 'loading' && <div className="ar-loading"><h1>{game.title}</h1><p>{game.tagline}</p><i /></div>}
      <HudBar game={game} level={run.level} onPause={() => host?.pause()} />
      {shown && banner && <div className="ar-banner" key={banner.id} role="status"><h2>{banner.title}</h2>{banner.sub && <p>{banner.sub}</p>}</div>}
      {host && <Legend host={host} />}
      <div className="ar-words">
        {shown && captions && caption && <p className="ar-caption" role="status">{caption}</p>}
        {shown && prompt && <p className="ar-prompt" key={prompt.text} role="status">{prompt.text}</p>}
      </div>
      {phase === 'countdown' && count > 0 && <div className="ar-count" key={count} aria-live="assertive">{count}</div>}
      {phase === 'paused' && host && <PauseCard host={host} onRestart={() => { const n = useArcadeNav.getState(); if (n.run) n.play(n.run); }} onLeave={nav.leaveRun} />}
      {phase === 'error' && <ErrorCard onRestart={() => { const n = useArcadeNav.getState(); if (n.run) n.play(n.run); }} onLeave={nav.leaveRun} />}
      {phase === 'done' && host && <ResultCard game={game} run={run} host={host} />}
    </div>
  );
}
