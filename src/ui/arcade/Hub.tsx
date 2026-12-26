/** The hall of cabinets. The cabinets stand the way their pads lie: four in a row, with today's challenge on the two pads left over. */
import { useEffect, useRef, useState } from 'react';
import { dailyChallenge, gameStars, levelKey, today, useArcade } from '../../arcade/progress';
import { ARCADE } from '../../arcade/registry';
import type { GameMeta } from '../../arcade/types';
import { Button, reducedMotion } from '../common';
import { Cup, PadMark, Poster, StarShape, Ticket } from './Bits';
import { CABINET_PADS, hallColor, OPEN_PAD, PRIZES, SHELF_PAD, TODAY_PADS } from './cabinets';
import { chime } from './chime';
import { knobStep, useHands, type Looks } from './hands';
import { useArcadeNav } from './nav';

const KIND = { simulator: 'Simulator', puzzle: 'Puzzle', game: 'Action', music: 'Music' } as const;
const tint = (g: GameMeta) => ({ '--g1': g.color, '--g2': g.color2 }) as React.CSSProperties;
const ALL_STARS = ARCADE.reduce((n, g) => n + g.levels.length * 3, 0), ALL_CUPS = ARCADE.reduce((n, g) => n + g.achievements.length, 0);

function Cabinet({ game, pad, on, onSelect, onOpen }: { game: GameMeta; pad: number; on: boolean; onSelect: () => void; onOpen: () => void }) {
  const stars = useArcade((s) => gameStars(s, game));
  return (
    <button type="button" className={'hub-cab' + (on ? ' is-on' : '')} data-game={game.id} data-on={on} style={tint(game)} aria-label={game.title + '. ' + game.tagline + ' ' + stars + ' of ' + game.levels.length * 3 + ' stars'} onFocus={onSelect} onPointerMove={(e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) onSelect(); }} onClick={onOpen}>
      <b className="hub-marquee">{game.title}</b>
      <span className="hub-screen"><Poster game={game} focus={on} /></span>
      <span className="hub-deck"><PadMark pad={pad} /><span className="hub-count"><StarShape className={stars ? 'on' : ''} />{stars}/{game.levels.length * 3}</span></span>
    </button>
  );
}

function Shelf() {
  const won = useArcade((s) => s.achievements), tickets = useArcade((s) => s.tickets), next = PRIZES.find((p) => p.at > tickets);
  return (
    <section className="hub-shelf" id="hub-shelf" aria-labelledby="hub-shelf-title" tabIndex={-1}>
      <h2 id="hub-shelf-title">Trophy shelf</h2><p className="sj-dim">{next ? next.at - tickets + ' more tickets for the ' + next.name.toLowerCase() : 'Every prize is yours'}</p>
      <ul className="hub-prizes" aria-label="Prizes">{PRIZES.map((p) => <li key={p.name} className={tickets >= p.at ? 'won' : ''}><i aria-hidden="true">{p.emoji}</i><b>{p.name}</b><span><Ticket />{p.at.toLocaleString('en')}</span></li>)}</ul>
      <div className="hub-boards">{ARCADE.filter((g) => g.achievements.length).map((g) => (
        <section key={g.id} style={tint(g)} aria-label={g.title}><h3>{g.title}<span>{g.achievements.filter((a) => won[levelKey(g.id, a.id)]).length}/{g.achievements.length}</span></h3>
          <ul>{g.achievements.map((a) => { const has = !!won[levelKey(g.id, a.id)]; return <li key={a.id} className={has ? 'won' : ''}><Cup won={has} emoji={a.emoji} /><span><b>{a.name}</b>{a.how}</span></li>; })}</ul></section>))}</div>
    </section>
  );
}

export default function Hub() {
  const nav = useArcadeNav.getState(), save = useArcade();
  const [sel, setSel] = useState(() => Math.max(0, ARCADE.findIndex((g) => g.id === nav.last)));
  const [day] = useState(today), [daily] = useState(() => dailyChallenge(day)), best = save.daily[day], level = daily.game.levels.find((l) => l.id === daily.level)!;
  /** The cabinet chosen by its pad: a second hit opens it. */
  const picked = useRef<number | null>(null), root = useRef<HTMLDivElement>(null), game = ARCADE[sel];
  const stars = ARCADE.reduce((n, g) => n + gameStars(save, g), 0), cups = Object.keys(save.achievements).length;
  const show = (i: number) => root.current?.querySelector('[data-game=' + ARCADE[i].id + ']')?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
  const select = (i: number, sound: boolean) => { if (i === sel) return; setSel(i); picked.current = null; if (sound) { chime.pick(i); show(i); } };
  const open = (i: number) => { chime.open(i); nav.openGame(ARCADE[i].id); };
  const playToday = () => { chime.open(6); nav.openGame(daily.game.id); nav.play({ level: daily.level, difficulty: 'normal', seed: daily.seed, day }); };
  const shelf = () => { chime.pick(12); const el = document.getElementById('hub-shelf'); el?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' }); el?.focus({ preventScroll: true }); };
  useEffect(chime.preload, []);

  const looks: Looks = {};
  CABINET_PADS.forEach((pad, i) => { looks[pad] = { label: ARCADE[i].title, emoji: ARCADE[i].emoji, color: ARCADE[i].color, glow: i === sel }; });
  for (const p of TODAY_PADS) looks[p] = { label: 'Today', emoji: '📅', color: hallColor(p)! };
  looks[OPEN_PAD] = { label: 'Open', emoji: '▶️', color: hallColor(OPEN_PAD)! }; looks[SHELF_PAD] = { label: 'Trophies', emoji: '🏆', color: hallColor(SHELF_PAD)! };
  useHands(looks, {
    pad(pad) {
      const i = CABINET_PADS.indexOf(pad);
      if (i >= 0) { if (picked.current === i && sel === i) { open(i); return; } if (sel === i) { chime.pick(i); show(i); } else select(i, true); picked.current = i; }
      else if (TODAY_PADS.includes(pad)) playToday(); else if (pad === OPEN_PAD) open(sel); else if (pad === SHELF_PAD) shelf();
    },
    axis(id, value) { if (id === 'K1') select(knobStep(value, ARCADE.length, sel), true); },
    button(id, down) { if (down && (id === 'A' || id === 'PLAY')) open(sel); },
  });
  const keys = (e: React.KeyboardEvent) => {
    const wide = matchMedia('(min-width: 721px)').matches ? 4 : 2, step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -wide, ArrowDown: wide }[e.key];
    if (!step || !(e.target as HTMLElement).matches('[data-game]')) return;
    e.preventDefault();
    const to = sel + step;
    if (ARCADE[to]) { select(to, true); root.current?.querySelector<HTMLElement>('[data-game=' + ARCADE[to].id + ']')?.focus(); }
  };
  return (
    <div className="hub" data-testid="arcade-hub" ref={root}>
      <div className="hub-hall">
        <header className="hub-top">
          <h1 className="hub-sign">Arcade</h1>
          <dl className="hub-purse"><div><dt>Stars</dt><dd><StarShape className="on" />{stars}<small>/{ALL_STARS}</small></dd></div><div><dt>Trophies</dt><dd>{cups}<small>/{ALL_CUPS}</small></dd></div><div className="tickets"><dt>Tickets</dt><dd data-testid="arcade-tickets"><Ticket />{save.tickets.toLocaleString('en')}</dd></div></dl>
        </header>
        <div className="hub-grid" onKeyDown={keys}>
          {ARCADE.map((g, i) => <Cabinet key={g.id} game={g} pad={CABINET_PADS[i]} on={i === sel} onSelect={() => select(i, false)} onOpen={() => open(i)} />)}
          <button type="button" className="hub-today" data-testid="arcade-today" style={tint(daily.game)} onClick={playToday}>
            <span className="hub-today-art"><Poster game={daily.game} /></span>
            <span className="hub-today-text"><small>Today’s challenge</small><b>{level.name}</b><span>{daily.game.title}. The same for everyone today.</span></span>
            <span className="hub-deck"><PadMark pads={TODAY_PADS} /><span className="hub-count">{best === undefined ? <><Ticket />+50</> : 'Best ' + best.toLocaleString('en')}</span></span>
          </button>
        </div>
        <footer className="hub-counter" style={tint(game)}>
          <div className="hub-about"><b>{game.title}</b><span>{game.tagline}</span><small>{KIND[game.kind]}, about {game.minutes} min a level</small></div>
          <p className="hub-how sj-dim">Hit a pad to choose, again to open. K1 scrolls.</p>
          <Button onClick={shelf}>Trophies <PadMark pad={SHELF_PAD} /></Button>
          <Button variant="primary" onClick={() => open(sel)}>Open <PadMark pad={OPEN_PAD} /></Button>
        </footer>
      </div>
      <Shelf />
    </div>
  );
}
