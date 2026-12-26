/** One game's lobby: story, controls to try, levels, difficulty, scores and trophies. All of it works from the controller. */
import { useEffect, useRef, useState } from 'react';
import { gameStars, isOpen, levelKey, useArcade } from '../../arcade/progress';
import type { Axis, Difficulty, GameMeta } from '../../arcade/types';
import { getState } from '../../store';
import { Button, Icon, reducedMotion, Toggle } from '../common';
import { Cup, Lock, PadMark, Poster, Stars, StarShape } from './Bits';
import { levelPads } from './cabinets';
import { chime } from './chime';
import { knobStep, useHands, type Looks } from './hands';
import { useArcadeNav } from './nav';

const DIFFICULTIES: { id: Difficulty; name: string; line: string; color: string }[] = [
  { id: 'chill', name: 'Chill', line: 'You cannot lose. Slower, with more help.', color: '#4cc9f0' },
  { id: 'normal', name: 'Normal', line: 'Mistakes count. The way it is meant to be played.', color: '#a3e635' },
  { id: 'expert', name: 'Expert', line: 'Faster and stricter. Half as many tickets again.', color: '#ff5c79' },
];
const PLAY = 0, LEVEL = 1, TRY = 2, BACK = 3, ROWS = [12, 8, 4, 0];
/** Seconds without a touch after which trying ends by itself. */
const TRY_ENDS = 5;
/** The level played last in each game, so that leaving a run comes back to it. */
const lastLevel = new Map<string, string>();
useArcadeNav.subscribe((s) => { if (s.game && s.run) lastLevel.set(s.game, s.run.level); });

/** The controller, drawn so that the parts this game uses stand out. Everything lights up when it is touched. */
function Device({ game, trying, looks, box }: { game: GameMeta; trying: boolean; looks: Looks; box: React.RefObject<HTMLDivElement | null> }) {
  const uses = new Set(game.controls.map((c) => c.what as string)), cls = (id: string) => (uses.has(id) ? 'used' : 'idle');
  return (
    <div className={'hub-device' + (trying ? ' is-trying' : '')} ref={box} aria-hidden="true">
      <div className="hub-knobs">{(['K1', 'K2'] as const).map((k) => <span key={k} data-part={k} className={'hub-knob ' + cls(k)}><i /><b>{k}</b></span>)}</div>
      <div className="hub-faders">{(['F1', 'F2'] as const).map((k) => <span key={k} data-part={k} className={'hub-fader ' + cls(k)}><i /><b>{k}</b></span>)}</div>
      <div className="hub-keys">{(['A', 'B'] as const).map((k) => <span key={k} data-part={k} className={'hub-key ' + cls(k)}>{k}</span>)}</div>
      <div className={'hub-pads ' + cls('Pads')}>{ROWS.flatMap((r) => [0, 1, 2, 3].map((c) => r + c)).map((p) => <span key={p} data-part={p} style={{ '--c': trying ? game.color : looks[p]?.color ?? 'transparent' } as React.CSSProperties}>{!trying && (looks[p]?.label === 'Locked' ? <Lock /> : looks[p]?.label)}</span>)}</div>
    </div>
  );
}

export default function Lobby({ game }: { game: GameMeta }) {
  const save = useArcade(), nav = useArcadeNav.getState(), { difficulty } = save.prefs, { levels } = game;
  const [sel, setSel] = useState(() => { const last = levels.findIndex((l) => l.id === lastLevel.get(game.id)); return last >= 0 ? last : Math.max(0, levels.findIndex((l) => isOpen(save, game, l.id) && !save.levels[levelKey(game.id, l.id)]?.stars)); });
  const [trying, setTrying] = useState(false);
  const picked = useRef<number | null>(null), device = useRef<HTMLDivElement>(null), rows = useRef<HTMLUListElement>(null), root = useRef<HTMLDivElement>(null), quiet = useRef(0);
  const level = levels[sel], open = isOpen(save, game, level.id), record = save.levels[levelKey(game.id, level.id)], pads = levelPads(levels.length);

  const select = (i: number, sound = true) => { if (i === sel) return; setSel(i); picked.current = null; if (sound) { if (isOpen(save, game, levels[i].id)) chime.pick(i + 2); else chime.locked(); root.current?.querySelector('[data-card="' + levels[i].id + '"]')?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' }); } };
  const play = (i: number) => { if (!isOpen(save, game, levels[i].id)) { chime.locked(); return; } chime.open(i + 2); nav.play({ level: levels[i].id, difficulty }); };
  const back = () => { chime.back(); nav.openGame(null); };
  const stay = () => { clearTimeout(quiet.current); quiet.current = window.setTimeout(() => setTrying(false), TRY_ENDS * 1000); };
  const tryOut = (on: boolean) => { clearTimeout(quiet.current); setTrying(on); if (on) stay(); };
  useEffect(chime.preload, []);
  useEffect(() => () => clearTimeout(quiet.current), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !getState().dialog) { e.preventDefault(); back(); } };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  /** Lights a part of the drawing and the line that explains it. */
  const light = (part: string | number, what: string) => {
    const el = device.current?.querySelector('[data-part="' + part + '"]'), row = rows.current?.querySelector('[data-what="' + what + '"]');
    el?.animate([{ filter: 'brightness(2.4) saturate(1.4)' }, { filter: 'none' }], { duration: 450, easing: 'ease-out' });
    row?.animate([{ backgroundColor: 'color-mix(in srgb, ' + game.color + ' 45%, transparent)' }, { backgroundColor: 'transparent' }], { duration: 700, easing: 'ease-out' });
  };

  const looks: Looks = {};
  if (trying) for (let i = 0; i < 16; i++) looks[i] = { color: i % 2 === Math.floor(i / 4) % 2 ? game.color : game.color2 };
  else {
    levels.slice(0, pads.length).forEach((l, i) => { const can = isOpen(save, game, l.id); looks[pads[i]] = can ? { label: l.name, emoji: l.emoji, color: i === sel ? '#ffffff' : game.color, glow: i === sel } : { label: 'Locked', emoji: '🔒', color: '#4a4560' }; });
    looks[PLAY] = { label: 'Play', emoji: '▶️', color: '#3ddc97' }; looks[LEVEL] = { label: DIFFICULTIES.find((d) => d.id === difficulty)!.name, emoji: '🎚️', color: DIFFICULTIES.find((d) => d.id === difficulty)!.color };
    looks[TRY] = { label: 'Try', emoji: '👋', color: '#ffd23f' }; looks[BACK] = { label: 'Back', emoji: '↩️', color: '#4d8dff' };
  }
  useHands(looks, {
    pad(pad) {
      light(pad, 'Pads');
      if (trying) { chime.note(pad); stay(); return; }
      const i = pads.indexOf(pad);
      if (i >= 0 && levels[i]) { if (picked.current === i && sel === i) { play(i); return; } if (sel === i) chime.pick(i + 2); else select(i); picked.current = i; }
      else if (pad === PLAY) play(sel); else if (pad === TRY) { chime.news(); tryOut(true); } else if (pad === BACK) back();
      else if (pad === LEVEL) { const next = DIFFICULTIES[(DIFFICULTIES.findIndex((d) => d.id === difficulty) + 1) % 3]; chime.pick(DIFFICULTIES.indexOf(next) * 2 + 3); save.setPrefs({ difficulty: next.id }); }
    },
    axis(id: Axis, value) {
      device.current?.style.setProperty('--' + id, value.toFixed(3)); light(id, id);
      if (trying) stay(); else if (id === 'K1') select(knobStep(value, levels.length, sel));
    },
    button(id, down) {
      if (!down) return;
      if (id === 'A' || id === 'B') { light(id, id); if (trying) stay(); chime.note(id === 'A' ? 7 : 9); }
      else if (id === 'PLAY') { if (trying) tryOut(false); else play(sel); } else if (trying) tryOut(false);
    },
  });
  return (
    <div className="lobby" data-testid="arcade-lobby" data-trying={trying} ref={root} style={{ '--g1': game.color, '--g2': game.color2 } as React.CSSProperties}>
      <header className="hub-hero">
        <Poster game={game} focus />
        <div className="hub-hero-bar"><Button onClick={back}><Icon name="left" size={18} />All games</Button><span className="hub-count"><StarShape className="on" />{gameStars(save, game)}/{levels.length * 3}</span></div>
        <div className="hub-hero-text"><h1>{game.title}</h1><p>{game.tagline}</p></div>
      </header>
      <div className="hub-lobby-grid">
        <section className="hub-levels" aria-labelledby="hub-levels-title">
          <h2 id="hub-levels-title">Levels</h2>
          <div className="hub-level-grid">{levels.map((l, i) => {
            const can = isOpen(save, game, l.id), n = save.levels[levelKey(game.id, l.id)]?.stars ?? 0;
            return (
              <div key={l.id} data-card={l.id} className={'hub-level' + (i === sel ? ' is-on' : '') + (can ? '' : ' is-locked')} onPointerMove={(e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) select(i, false); }}>
                <button type="button" data-level={l.id} disabled={!can} onFocus={() => select(i, false)} onClick={() => play(i)}>
                  <span className="hub-level-top"><i aria-hidden="true">{l.emoji}</i>{can ? <Stars n={n} /> : <Lock />}<span className="hub-hidden">{'★'.repeat(n)}</span></span>
                  <b>{l.name}</b><span>{can ? l.blurb : 'Win ' + levels[i - 1].name + ' first.'}</span>
                </button>
                {pads[i] !== undefined && <PadMark pad={pads[i]} />}{l.extra && <em>Extra</em>}
              </div>);
          })}</div>
          <fieldset className="hub-difficulty"><legend>Difficulty</legend>{DIFFICULTIES.map((d) => (
            <label key={d.id} style={{ '--c': d.color } as React.CSSProperties}><input type="radio" name="arcade-difficulty" value={d.id} checked={difficulty === d.id} onChange={() => { save.setPrefs({ difficulty: d.id }); }} /><b>{d.name}</b><span>{d.line}</span></label>))}</fieldset>
          <div className="hub-start"><div><b>{level.name}</b><span>{open ? (record?.scores[0] ? 'Best ' + record.scores[0].score.toLocaleString('en') : 'Not played yet') : 'Still locked'}</span></div>
            <Button variant="primary" disabled={!open} data-testid="arcade-play" onClick={() => play(sel)}>Play <PadMark pad={PLAY} /></Button></div>
          <Toggle checked={save.prefs.openAll} onChange={(openAll) => save.setPrefs({ openAll })} label="Open all levels" hint="For every game. Stars still have to be earned." />
        </section>
        <div className="hub-side">
          <p className="hub-story">{game.story}</p>
          <section className="hub-try" aria-labelledby="hub-try-title">
            <h2 id="hub-try-title">Controls</h2>
            <Device game={game} trying={trying} looks={looks} box={device} />
            <ul ref={rows}>{game.controls.map((c) => <li key={c.what} data-what={c.what}><b>{c.what}</b><span>{c.does}</span></li>)}</ul>
            <div className="hub-try-foot"><p className="sj-dim">{trying ? 'Hit anything. Stop for a moment to go back.' : 'Knobs and faders move here right away.'}</p><Button on={trying} onClick={() => tryOut(!trying)}>{trying ? 'Done trying' : 'Try the pads'}{!trying && <PadMark pad={TRY} />}</Button></div>
          </section>
          {game.skills.length > 0 && <p className="hub-skills"><b>Good for</b>{game.skills.map((s) => <span key={s}>{s}</span>)}</p>}
        </div>
        <section className="hub-table" aria-label={'High scores for ' + level.name}><h2>High scores</h2><p className="sj-dim">{level.name}</p>
          <ol>{Array.from({ length: 5 }, (_, i) => { const s = record?.scores[i]; return <li key={i} className={s ? '' : 'none'}><i>{i + 1}</i><b>{s?.name ?? '···'}</b><span>{s ? s.score.toLocaleString('en') : '0'}</span></li>; })}</ol></section>
        {game.achievements.length > 0 && <section className="hub-cups" aria-labelledby="hub-cups-title"><h2 id="hub-cups-title">Trophies</h2>
          <ul>{game.achievements.map((a) => { const has = !!save.achievements[levelKey(game.id, a.id)]; return <li key={a.id} className={has ? 'won' : ''}><Cup won={has} emoji={a.emoji} /><span><b>{a.name}</b>{a.how}</span></li>; })}</ul></section>}
      </div>
    </div>
  );
}
