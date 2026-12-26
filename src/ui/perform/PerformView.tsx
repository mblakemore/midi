/** The jam screen: the instrument in the middle, everything you reach for while playing around it. */
import { useEffect, useRef, useState } from 'react';
import { bus } from '../../bus';
import { runCommand } from '../../input/commands';
import { getParam, PARAMS, setParam } from '../../input/params';
import { activePad, describePad } from '../../input/perform';
import { useLive } from '../../input/live';
import { transport } from '../../seq/transport';
import { getState, useStore } from '../../store';
import { makePattern } from '../../defaults';
import { TICKS_PER_BAR, type BankIndex, type ParamId, type Pattern, type RepeatRate } from '../../types';
import { Button, Icon, Knob, Popover, Segmented, useFrame } from '../common';
import Starrypad from '../controller/Starrypad';
import { setPadAnchor, VISUALS } from '../viz/Visualizer';
import FxDeck from './FxDeck';
import './perform.css';

const BANKS: { value: BankIndex; label: string }[] = [{ value: 0, label: 'A' }, { value: 1, label: 'B' }, { value: 2, label: 'C' }];
const RATES: RepeatRate[] = ['1/4', '1/8', '1/8T', '1/16', '1/16T', '1/32'];
const MACROS: { id: ParamId; color: string }[] = [
  { id: 'master.filter', color: 'var(--accent)' }, { id: 'master.delay', color: 'var(--accent-2)' }, { id: 'master.reverb', color: 'var(--good)' }, { id: 'master.drive', color: 'var(--warn)' },
];
const isPhone = () => matchMedia('(max-width: 720px)').matches;
function usePhone(): boolean {
  const [phone, setPhone] = useState(isPhone);
  useEffect(() => { const q = matchMedia('(max-width: 720px)'), fn = () => setPhone(q.matches); q.addEventListener('change', fn); return () => q.removeEventListener('change', fn); }, []);
  return phone;
}

/** A tiny drawing of the notes, so patterns are recognisable at a glance. */
function Notes({ p }: { p: Pattern }) {
  const all = Object.values(p.notes).flat();
  if (!all.length) return <em>Empty</em>;
  const len = p.bars * TICKS_PER_BAR, lo = Math.min(...all.map((n) => n.n)), span = Math.max(12, Math.max(...all.map((n) => n.n)) - lo);
  const d = all.slice(0, 400).map((n) => 'M' + ((n.t / len) * 100).toFixed(1) + ' ' + (22 - ((n.n - lo) / span) * 20).toFixed(1) + 'h' + Math.max(1.4, (Math.min(n.d, len - n.t) / len) * 100 - 0.6).toFixed(1)).join('');
  return <svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path d={d} stroke="currentColor" strokeWidth="2.2" vectorEffect="non-scaling-stroke" /></svg>;
}

function Launcher() {
  const patterns = useStore((s) => s.project.patterns), id = useStore((s) => s.patternId), playing = useStore((s) => s.playing);
  const row = useRef<HTMLDivElement>(null);
  const paint = () => {
    const pos = transport.position(), queued = transport.queuedPatternId;
    row.current?.querySelectorAll<HTMLElement>('[data-pattern]').forEach((el) => {
      const p = patterns.find((x) => x.id === el.dataset.pattern), live = pos.playing && pos.patternId === el.dataset.pattern;
      el.style.setProperty('--at', live && p ? ((pos.tick / (p.bars * TICKS_PER_BAR)) * 100).toFixed(1) + '%' : '0%');
      el.classList.toggle('live', live); el.classList.toggle('queued', playing && queued === el.dataset.pattern);
    });
  };
  useFrame(paint, playing);
  useEffect(paint, [playing, patterns]);
  const add = () => {
    const s = getState(), colors = ['#9b5cff', '#ff5cc8', '#22d3ee', '#ffb35c', '#3ddc97', '#4d8dff'], p = makePattern('Pattern ' + (patterns.length + 1), 1, colors[patterns.length % colors.length]);
    s.edit((d) => { d.patterns.push(p); });
    if (playing) transport.launchPattern(p.id); else s.set({ patternId: p.id });
    requestAnimationFrame(() => row.current?.scrollTo({ left: 1e6 }));
  };
  return (
    <div className="perform-launch" ref={row} role="group" aria-label="Patterns">
      {patterns.map((p) => (
        <button type="button" key={p.id} data-pattern={p.id} className={'tile' + (p.id === id ? ' picked' : '')} style={{ ['--c' as string]: p.color }} aria-pressed={p.id === id}
          title={playing ? 'Switches at the next bar' : 'Play this pattern'} onClick={() => { transport.launchPattern(p.id); if (!playing) transport.play(); }}>
          <span className="top"><Icon name="play" size={13} /><b>{p.name}</b></span><Notes p={p} />
        </button>
      ))}
      <button type="button" className="add" aria-label="Add an empty pattern" onClick={add}><Icon name="plus" /></button>
    </div>
  );
}

/** Big, short-lived name of the last thing you hit. */
function NowPlaying() {
  const box = useRef<HTMLDivElement>(null), emoji = useRef<HTMLSpanElement>(null), label = useRef<HTMLElement>(null), detail = useRef<HTMLElement>(null);
  const empty = useStore((s) => s.project.patterns.every((p) => Object.values(p.notes).every((l) => !l.length)));
  useEffect(() => bus.on('pad:down', (e) => {
    const pad = activePad(e.pad); if (!pad || !box.current) return;
    const d = describePad(pad);
    if (emoji.current) emoji.current.textContent = d.emoji || '🎵';
    if (label.current) label.current.textContent = d.label || 'Empty pad';
    if (detail.current) detail.current.textContent = 'Pad ' + ((e.pad % 16) + 1) + ', bank ' + 'ABC'[Math.floor(e.pad / 16)] + ', ' + Math.round(e.velocity * 100) + '%';
    box.current.style.setProperty('--c', pad.color);
    emoji.current?.animate([{ transform: 'scale(' + (1.05 + e.velocity * 0.25) + ') rotate(-8deg)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.4)' });
  }), []);
  return (
    <div className="perform-now" ref={box} aria-hidden="true">
      <span ref={emoji}>👋</span>
      <div><b ref={label}>{empty ? 'Hit a pad' : 'Ready to jam'}</b><small ref={detail}>{empty ? 'Or press Surprise me for a whole band' : 'Tap a pattern above and play along'}</small></div>
    </div>
  );
}

function Macros() {
  useStore((s) => s.project.master); // re-render when the hardware moves one of these
  return <div className="perform-macros">{MACROS.map((m) => <Knob key={m.id} label={PARAMS[m.id].short} size={62} color={m.color} bipolar={m.id === 'master.filter'} value={getParam(m.id)} reset={PARAMS[m.id].neutral} format={PARAMS[m.id].format} onChange={(v) => setParam(m.id, v)} />)}</div>;
}

function Repeat() {
  const on = useStore((s) => s.noteRepeat), rate = useLive((s) => s.repeatRate);
  return (
    <div className="perform-repeat">
      <Button on={on} title="Hold a pad to repeat it in time (N)" onClick={() => runCommand('noteRepeat')}><Icon name="repeat" /><span>Repeat</span></Button>
      <select className="sj-input" aria-label="Repeat speed" value={rate ?? 'own'} onChange={(e) => useLive.setState({ repeatRate: e.target.value === 'own' ? null : (e.target.value as RepeatRate) })}>
        <option value="own">Pad's own</option>{RATES.map((r) => <option key={r} value={r}>{r.replace('T', ' triplet')}</option>)}
      </select>
    </div>
  );
}

export default function PerformView() {
  const phone = usePhone();
  const stage = useRef<HTMLDivElement>(null);
  const bank = useStore((s) => s.bank), full = useStore((s) => s.fullLevel), octave = useStore((s) => s.octave), visual = useStore((s) => s.settings.visual);
  useEffect(() => setPadAnchor((pad) => {
    const box = stage.current?.querySelector('[data-pad="' + pad + '"]')?.getBoundingClientRect();
    return box?.width ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null;
  }), []);
  return (
    <div className="perform">
      <Launcher />
      <div className="perform-stage" ref={stage}><div className={'perform-unit' + (phone ? ' square' : '')} data-tour="pads"><Starrypad mode="play" padsOnly={phone} /></div></div>
      <aside className="perform-deck">
        <NowPlaying />
        <FxDeck />
        <Macros />
      </aside>
      <div className="perform-dock">
        <div className="group"><span className="cap">Bank</span><Segmented label="Pad bank" value={bank} options={BANKS} onChange={(b) => runCommand((['bankA', 'bankB', 'bankC'] as const)[b])} /></div>
        <Repeat />
        <Button on={full} title="Every hit at full strength (L)" onClick={() => runCommand('fullLevel')}><Icon name="full" /><span>Full level</span></Button>
        <div className="group octave"><Button icon aria-label="Octave down" onClick={() => runCommand('octaveDown')}><Icon name="minus" /></Button><span className="cap">Octave<b>{octave > 0 ? '+' + octave : octave}</b></span><Button icon aria-label="Octave up" onClick={() => runCommand('octaveUp')}><Icon name="plus" /></Button></div>
        <Popover label="Choose visuals" align="end" side="top" className="sj-btn" panelClass="shell-menu" trigger={<><Icon name="eye" /><span>{VISUALS.find((v) => v.id === visual)?.name}</span></>}>
          {(close) => VISUALS.map((v) => <button type="button" key={v.id} className="shell-item" aria-pressed={v.id === visual} onClick={() => { getState().setSettings({ visual: v.id }); close(); }}><span>{v.name}</span></button>)}
        </Popover>
        <button type="button" className="perform-surprise" data-tour="surprise" data-testid="surprise" title="Writes a new jam into this project. You can undo it." onClick={() => { runCommand('surprise'); if (!getState().playing) transport.play(); }}><Icon name="sparkle" size={22} /><span>Surprise<i> me</i></span></button>
      </div>
    </div>
  );
}
