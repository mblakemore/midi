/** Plays one lesson: takes over the pads, runs the session, draws the stage and shows results. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { engine } from '../../audio/engine';
import { bus, toast } from '../../bus';
import { makePad } from '../../defaults';
import { PAD_KEYS } from '../../input/keyboard';
import { describePad, setPadOverride } from '../../input/perform';
import type { LearnLesson } from '../../learn/dsl';
import { accuracy, multiplier, starsFor, tendency, type LessonMode, type Tally, type Verdict } from '../../learn/judge';
import { nextLesson } from '../../learn/lessons';
import { useLearn } from '../../learn/progress';
import { LessonSession, lessonInstruments, padGain } from '../../learn/session';
import { transport } from '../../seq/transport';
import { getState, useStore } from '../../store';
import type { PadConfig } from '../../types';
import { Button, Icon, type IconName } from '../common';
import { reducedMotion } from '../common/motion';
import Starrypad from '../controller/Starrypad';
import { createPort } from './clock';
import { drawHighway, drawRings, Feedback, readPalette, VERDICT_TEXT, verdictColor, type Lane, type Rect } from './highway';
import Results, { type Outcome } from './Results';
import TimingDialog from './TimingDialog';

type Phase = 'ready' | 'running' | 'paused' | 'done';
const MODES: { id: LessonMode; icon: IconName; name: string; blurb: string }[] = [
  { id: 'watch', icon: 'eye', name: 'Watch', blurb: 'See and hear it first' },
  { id: 'practice', icon: 'tap', name: 'Practice', blurb: 'The music waits for you' },
  { id: 'play', icon: 'play', name: 'Play', blurb: 'In time, for three stars' },
];

const PauseIcon = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1.5" /><rect x="14" y="4" width="5" height="16" rx="1.5" /></svg>;

function padConfigs(lesson: LearnLesson): Record<number, PadConfig> {
  return Object.fromEntries(Object.entries(lesson.pads).map(([i, p]) => {
    const melodic = p.action.type === 'note' || p.action.type === 'chord';
    // Closed and open hats cut each other off, as on a real kit.
    const hat = p.action.type === 'sound' && p.action.instrumentId.startsWith('kit:') && (p.action.note === 42 || p.action.note === 46);
    return [i, makePad(p.action, p.color, { label: p.label, volume: padGain(p.action), reverb: melodic ? 0.15 : 0, chokeGroup: hat ? 1 : 0 })];
  }));
}

export default function Player({ lesson, onExit, onOpen }: { lesson: LearnLesson; onExit: () => void; onOpen: (id: string) => void }) {
  const record = useLearn((s) => s.lessons[lesson.id]);
  const prefs = useLearn((s) => s.prefs);
  const deviceName = useStore((s) => s.midi.deviceName);
  const themeId = useStore((s) => s.settings.themeId);
  const [mode, setMode] = useState<LessonMode>(record?.stars ? 'play' : 'practice');
  const [phase, setPhase] = useState<Phase>('ready');
  const [speed, setSpeed] = useState(1);
  const [looping, setLooping] = useState(false);
  const [loop, setLoop] = useState<{ from: number; to: number }>({ from: 0, to: Math.min(2, lesson.bars) });
  const [tally, setTally] = useState<Tally | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [timing, setTiming] = useState(false);
  const [hint, setHint] = useState('');

  const session = useRef<LessonSession | null>(null);
  const fb = useRef(new Feedback());
  const road = useRef<HTMLCanvasElement>(null), rings = useRef<HTMLCanvasElement>(null), padBox = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null), count = useRef<HTMLDivElement>(null);
  const palette = useRef(readPalette());

  const configs = useMemo(() => padConfigs(lesson), [lesson]);
  const lanes = useMemo<Lane[]>(() => Object.entries(configs).map(([i, c]) => ({ pad: Number(i), label: c.label ?? '', emoji: describePad(c).emoji, color: c.color, key: PAD_KEYS[Number(i)] })), [configs]);
  const colorOf = useMemo(() => new Map(lanes.map((l) => [l.pad, l.color])), [lanes]);
  const dimmed = useMemo(() => new Set(Array.from({ length: 16 }, (_, i) => i).filter((i) => !configs[i])), [configs]);

  /* ---- running a session ---- */
  const halt = useCallback(() => { session.current?.stop(); session.current = null; engine.stopAll('backing'); }, []);

  const begin = useCallback(async (m: LessonMode, range: { from: number; to: number } | null, atSpeed: number) => {
    if (!engine.ready) {
      try { await engine.init(); } catch { toast('Sound could not start. Click the page and try again.', 'error'); return; }
    }
    halt();
    const p = useLearn.getState().prefs;
    const s: LessonSession = new LessonSession(lesson, { mode: m, speed: atSpeed, loop: range, metronome: p.metronome, backing: p.backing, calibration: p.calibration }, createPort(), {
      judged(note, v: Verdict) {
        const good = v === 'perfect' || v === 'good';
        const text = m === 'practice' && good ? (s.tally.combo % 8 === 0 ? s.tally.combo + ' in a row!' : 'Yes!') : VERDICT_TEXT[v];
        fb.current.pop(note.pad, text, verdictColor(v, palette.current), v === 'perfect');
        if (good) fb.current.burst(note.pad, colorOf.get(note.pad) ?? '#fff', v === 'perfect' ? 14 : 7);
        setTally({ ...s.tally }); setHint('');
      },
      stray(pad) {
        const next = s.upcoming()[0];
        if (m === 'practice' && next) { fb.current.pop(pad, 'Not yet', palette.current.warn); setHint('Try pad ' + (next.pad + 1) + ', ' + (lesson.pads[next.pad].label) + '. It is the glowing one.'); }
        setTally({ ...s.tally });
      },
      shown(note) {
        bus.emit('pad:down', { pad: note.pad, velocity: 0.85, source: 'learn', time: performance.now() });
        window.setTimeout(() => bus.emit('pad:up', { pad: note.pad, source: 'learn' }), Math.min(700, Math.max(110, (note.d ?? 0) * s.secondsPerTick * 700)));
        fb.current.press(note.pad); fb.current.burst(note.pad, colorOf.get(note.pad) ?? '#fff', 6);
      },
      finished() {
        const total = s.notes.length, stars = starsFor(m, s.tally, total, s.options.speed);
        const saved = m === 'watch' ? { newBest: false, moreStars: false } : useLearn.getState().record(lesson.id, stars, s.tally.points);
        setOutcome({ mode: m, stars, tally: { ...s.tally }, total, accuracy: accuracy(s.tally, total), speed: s.options.speed, tendency: m === 'play' ? tendency(s.notes) : null, ...saved });
        setPhase('done');
        if (m === 'play' && stars === 3) engine.trigger({ instrumentId: 'fx:ta-da', note: 60, velocity: 0.7, trackId: 'preview' });
      },
    });
    session.current = s;
    setMode(m); setOutcome(null); setTally(null); setHint(''); setPhase('running');
    s.start();
  }, [lesson, halt, colorOf]);

  const range = looping ? loop : null;
  const go = (m = mode, r = range, sp = speed) => void begin(m, r, sp);
  const toggle = useCallback(() => {
    const s = session.current;
    if (s?.state === 'running') { s.pause(); setPhase('paused'); }
    else if (s?.state === 'paused') { s.resume(); setPhase('running'); }
    else void begin(mode, range, speed);
  }, [begin, mode, range, speed]);
  const toggleRef = useRef(toggle); toggleRef.current = toggle;
  const restartRef = useRef(() => {}); restartRef.current = () => { if (!timing) go(); };

  /* ---- take over the pads while the lesson is open, and always give them back ---- */
  useEffect(() => {
    // Our own stop calls must not be mistaken for someone pressing Stop.
    let own = false;
    const quiet = () => { own = true; transport.stop(); own = false; };
    quiet();
    const before = getState().bank;
    if (before !== 0) getState().set({ bank: 0 });
    setPadOverride(configs);
    void engine.preload(lessonInstruments(lesson)).catch(() => { /* sounds then load on first use */ });
    const offs = [
      bus.on('pad:down', (e) => {
        fb.current.press(e.pad);
        if (e.source === 'learn' || e.source === 'repeat') return;
        const s = session.current;
        if (s) s.hit(e.pad, Math.min(0.2, Math.max(0, (performance.now() - e.time) / 1000)));
        else if (configs[e.pad]) fb.current.burst(e.pad, configs[e.pad].color, 6);
      }),
      // Play on the Starrypad, the space bar or the top bar runs the lesson, not the project.
      bus.on('transport:start', () => queueMicrotask(() => { quiet(); toggleRef.current(); })),
      bus.on('lesson:restart', () => restartRef.current()),
      bus.on('transport:stop', () => { if (!own && session.current?.state === 'running') { session.current.pause(); setPhase('paused'); } }),
    ];
    const hide = () => { if (document.hidden && session.current?.state === 'running') { session.current.pause(); setPhase('paused'); } };
    document.addEventListener('visibilitychange', hide);
    return () => {
      offs.forEach((off) => off());
      document.removeEventListener('visibilitychange', hide);
      halt();
      setPadOverride(null);
      if (before !== 0) getState().set({ bank: before });
    };
  }, [lesson, configs, halt]);

  useEffect(() => { const t = window.setTimeout(() => { palette.current = readPalette(); }, 60); return () => window.clearTimeout(t); }, [themeId]);

  /* ---- clockwork ---- */
  useEffect(() => { const t = window.setInterval(() => session.current?.pump(), 20); return () => window.clearInterval(t); }, []);
  useEffect(() => {
    const idle = new LessonSession(lesson, { mode: 'play', speed: 1, loop: null, metronome: false, backing: 0, calibration: 0 }, createPort());
    let frame = 0, rects = new Map<number, Rect>(), measured = 0;
    const measure = () => {
      const host = padBox.current; if (!host || !rings.current) return;
      const o = rings.current.getBoundingClientRect(), next = new Map<number, Rect>();
      host.querySelectorAll<HTMLElement>('[data-pad]').forEach((el) => { const r = el.getBoundingClientRect(); next.set(Number(el.dataset.pad) % 16, { x: r.x - o.x, y: r.y - o.y, w: r.width, h: r.height }); });
      rects = next;
    };
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - measured > 400) { measured = now; measure(); fb.current.calm = reducedMotion(); }
      const s = session.current ?? idle, live = !!session.current;
      const tick = live ? s.position() : 0;
      if (road.current) drawHighway(road.current, s, lanes, tick, fb.current, palette.current, now);
      if (rings.current) drawRings(rings.current, s, lanes, rects, tick, fb.current, palette.current, now, live && s.state === 'running');
      if (fill.current) fill.current.style.transform = 'scaleX(' + Math.max(0, Math.min(1, tick / s.totalTicks)) + ')';
      if (count.current) {
        const start = s.options.loop ? s.options.loop.from * s.barTicks : 0;
        const left = live && s.state === 'running' && tick < start && s.options.mode !== 'practice' ? Math.ceil((start - tick) / s.beatTicks) : 0;
        const text = left ? String(left) : '';
        if (count.current.textContent !== text) count.current.textContent = text;
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [lesson, lanes]);

  /* ---- controls ---- */
  const changeSpeed = (v: number) => { setSpeed(v); session.current?.setSpeed(v); };
  const applyPrefs = (p: Partial<typeof prefs>) => {
    useLearn.getState().setPrefs(p);
    const s = session.current; if (s) { const next = useLearn.getState().prefs; s.options = { ...s.options, metronome: next.metronome, backing: next.backing, calibration: next.calibration }; }
  };
  const pickBar = (bar: number) => {
    if (!looping) return;
    const next = bar < loop.from || loop.to - loop.from > 1 ? { from: bar, to: bar + 1 } : { from: loop.from, to: bar + 1 };
    setLoop(next);
    if (phase === 'running') go(mode, next);
  };
  const switchLoop = () => { const on = !looping; setLooping(on); setHint(on ? 'Pick a bar above, then another one to stretch the loop.' : ''); if (phase === 'running') go(mode, on ? loop : null); };
  const chooseMode = (m: LessonMode) => { setMode(m); if (phase !== 'ready') go(m); };
  const after = nextLesson(lesson.id);
  const running = phase === 'running';

  return (
    <div className="lr-player" style={{ ['--c' as string]: lesson.color }} data-phase={phase}>
      <header className="lr-bar">
        <Button variant="ghost" onClick={onExit} aria-label="Back to all lessons"><Icon name="left" /><span className="lr-wide">Lessons</span></Button>
        <h1><span aria-hidden="true">{lesson.emoji}</span> {lesson.title}</h1>
        <div className="sj-segment lr-modes" role="group" aria-label="Lesson mode">
          {MODES.map((m) => <button type="button" key={m.id} title={m.blurb} aria-pressed={mode === m.id} onClick={() => chooseMode(m.id)}>{m.name}</button>)}
        </div>
        <label className="lr-speed"><span className="lr-wide">Speed</span><input type="range" aria-label="Speed" min={50} max={120} step={5} value={Math.round(speed * 100)} onChange={(e) => changeSpeed(Number(e.target.value) / 100)} aria-valuetext={Math.round(speed * 100) + ' percent'} /><output>{Math.round(speed * 100)}%</output></label>
        <Button on={looping} onClick={switchLoop} aria-label="Loop some bars"><Icon name="repeat" /><span className="lr-wide">Loop</span></Button>
        <Button on={prefs.metronome} onClick={() => applyPrefs({ metronome: !prefs.metronome })} icon aria-label="Metronome click"><Icon name="metronome" /></Button>
        <Button icon onClick={() => { if (running) toggle(); setTiming(true); }} aria-label="Sound and timing"><Icon name="settings" /></Button>
        <div className="lr-run">
          {phase !== 'ready' && <Button icon onClick={() => go()} aria-label="Start again">↺</Button>}
          <Button variant="primary" className="lr-main" data-testid="lesson-toggle" onClick={toggle}>{running ? <><PauseIcon /> Pause</> : <><Icon name="play" /> {phase === 'paused' ? 'Carry on' : 'Start'}</>}</Button>
        </div>
      </header>

      <div className={'lr-timeline' + (looping ? ' looping' : '')}>
        <div className="lr-fill" ref={fill} />
        <div className="lr-bars" role="group" aria-label={looping ? 'Pick the bars to repeat' : 'Bars'}>
          {Array.from({ length: lesson.bars }, (_, i) => (
            <button type="button" key={i} disabled={!looping} className={looping && i >= loop.from && i < loop.to ? 'in' : ''} aria-label={'Bar ' + (i + 1)} aria-pressed={looping && i >= loop.from && i < loop.to} onClick={() => pickBar(i)}>{i + 1}</button>
          ))}
        </div>
      </div>

      <div className="lr-stage">
        <div className="lr-road">
          <canvas ref={road} aria-hidden="true" />
          <div className="lr-hud" aria-hidden="true">
            <div className="lr-combo" key={tally?.combo ?? 0} data-hot={(tally?.combo ?? 0) >= 10}>{(tally?.combo ?? 0) > 2 && <><b>{tally?.combo}</b><span>in a row{multiplier(tally?.combo ?? 0) > 1 ? ' ×' + multiplier(tally?.combo ?? 0) : ''}</span></>}</div>
            <div className="lr-points">{mode !== 'watch' && tally ? <><b>{tally.points.toLocaleString()}</b><span>points</span></> : null}</div>
          </div>
          <div className="lr-countin" ref={count} aria-hidden="true" />
        </div>
        <div className="lr-side">
          <div className="lr-pads" ref={padBox}>
            <Starrypad mode="play" padsOnly dimmed={dimmed} />
            <canvas ref={rings} aria-hidden="true" />
          </div>
          <p className="lr-tip" role="status">{hint || lesson.tips[(record?.plays ?? 0) % lesson.tips.length]}</p>
        </div>
        {phase === 'ready' && (
          <div className="lr-card" role="region" aria-label="Before you start">
            <p className="lr-intro">{lesson.intro}</p>
            <div className="lr-choices">
              {MODES.map((m) => (
                <button type="button" key={m.id} className={'lr-choice' + (m.id === (record?.stars ? 'play' : 'practice') ? ' best' : '')} data-testid={'start-' + m.id} onClick={() => go(m.id)}>
                  <Icon name={m.icon} size={34} /><strong>{m.name}</strong><small>{m.blurb}</small>
                </button>
              ))}
            </div>
            <p className="lr-how sj-dim">{deviceName ? 'Your ' + deviceName + ' is ready. Hit the lit pads.' : matchMedia('(pointer: coarse)').matches ? 'Tap the lit pads on the screen.' : 'Click the pads, or use the keys ' + lanes.map((l) => l.key).join(' ') + '.'}</p>
          </div>
        )}
        {phase === 'paused' && <div className="lr-card lr-small"><strong>Paused</strong><Button variant="primary" onClick={toggle}><Icon name="play" /> Carry on</Button></div>}
        {phase === 'done' && outcome && <Results lesson={lesson} outcome={outcome} next={after} onAgain={(m, sp) => { setSpeed(sp); go(m, range, sp); }} onNext={() => (after ? onOpen(after.id) : onExit())} onExit={onExit} />}
      </div>
      {timing && <TimingDialog prefs={prefs} onChange={applyPrefs} onClose={() => setTiming(false)} />}
    </div>
  );
}
