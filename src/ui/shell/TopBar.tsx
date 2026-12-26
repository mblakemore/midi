import { useEffect, useRef, useState } from 'react';
import { engine } from '../../audio/engine';
import { bus } from '../../bus';
import { runCommand } from '../../input/commands';
import { getParam, setParam } from '../../input/params';
import { saveNow } from '../../persist/projects';
import { transport } from '../../seq/transport';
import { getState, useStore } from '../../store';
import { Button, Icon, Popover, Segmented, useFrame } from '../common';

const BPM_MIN = 40, BPM_MAX = 240;
const SAVE_TEXT = { saved: 'Saved', saving: 'Saving…', dirty: 'Saving soon', error: 'Not saved' } as const;

export function Star({ size = 30 }: { size?: number }) {
  return (
    <svg className="shell-star" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24 3.6c1.5 0 2.6.8 3.3 2.4l4.2 9.8 10.6 1c3.5.3 4.6 3.8 2 6.1l-8 7 2.4 10.4c.8 3.4-2.2 5.5-5.2 3.7L24 38.5 14.7 44c-3 1.8-6-.3-5.2-3.7l2.4-10.4-8-7c-2.6-2.3-1.5-5.8 2-6.1l10.6-1L20.7 6c.7-1.6 1.8-2.4 3.3-2.4z" />
      <path className="tri" d="M20 18.2v11.6a1 1 0 0 0 1.5.9l9.4-5.8a1 1 0 0 0 0-1.8l-9.4-5.8a1 1 0 0 0-1.5.9z" />
    </svg>
  );
}

function ProjectChip() {
  const name = useStore((s) => s.project.name), emoji = useStore((s) => s.project.emoji), save = useStore((s) => s.saveState);
  const { edit, set } = getState();
  return (
    <Popover label={'Project: ' + name} className="shell-project" panelClass="shell-menu" trigger={
      <><Star /><span className="txt"><b>{name}</b><small className={save}><i />{SAVE_TEXT[save]}</small></span><Icon name="down" size={16} /></>
    }>
      {(close) => (
        <>
          <label className="sj-field"><span>Project name</span>
            <input className="sj-input" value={name} maxLength={60} onChange={(e) => edit((p) => { p.name = e.target.value; }, { key: 'project-name' })}
              onBlur={() => { if (!getState().project.name.trim()) edit((p) => { p.name = 'Untitled jam'; }, { key: 'project-name' }); }} onKeyDown={(e) => { if (e.key === 'Enter') close(); }} />
          </label>
          <MenuItem icon="projects" text="Projects and demos" onClick={() => { close(); set({ dialog: 'projects' }); }} extra={emoji} />
          <MenuItem icon="export" text="Export and share" onClick={() => { close(); set({ dialog: 'export' }); }} />
          <MenuItem icon="check" text="Save now" onClick={() => { close(); void saveNow().catch(() => {}); }} />
        </>
      )}
    </Popover>
  );
}
export function MenuItem({ icon, text, extra, onClick, on }: { icon: Parameters<typeof Icon>[0]['name']; text: string; extra?: string; onClick: () => void; on?: boolean }) {
  return <button type="button" className="shell-item" aria-pressed={on} onClick={onClick}><Icon name={icon} /><span>{text}</span>{extra && <small>{extra}</small>}</button>;
}

/** Drag up or down, scroll, use arrow keys, or click to type. */
function Tempo() {
  const bpm = useStore((s) => s.project.bpm);
  const [editing, setEditing] = useState(false);
  const el = useRef<HTMLDivElement>(null);
  const put = (v: number) => { if (Number.isFinite(v)) getState().edit((p) => { p.bpm = Math.round(Math.min(BPM_MAX, Math.max(BPM_MIN, v))); }, { key: 'bpm' }); };
  useEffect(() => {
    const n = el.current; if (!n) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); put(getState().project.bpm - Math.sign(e.deltaY)); };
    n.addEventListener('wheel', wheel, { passive: false });
    return () => n.removeEventListener('wheel', wheel);
  }, [editing]);
  if (editing) return (
    <label className="shell-bpm"><input autoFocus inputMode="numeric" aria-label="Tempo in beats per minute" defaultValue={Math.round(bpm)} onFocus={(e) => e.target.select()}
      onBlur={(e) => { const v = parseFloat(e.target.value); if (v) put(v); setEditing(false); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = ''; e.currentTarget.blur(); } }} /><small>BPM</small></label>
  );
  return (
    <div ref={el} className="shell-bpm" role="spinbutton" tabIndex={0} data-testid="tempo" title="Drag, scroll or click to change the tempo" aria-label="Tempo in beats per minute" aria-valuemin={BPM_MIN} aria-valuemax={BPM_MAX} aria-valuenow={Math.round(bpm)}
      onKeyDown={(e) => {
        const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
        if (d) { e.preventDefault(); put(bpm + d); } else if (e.key === 'Enter') { e.preventDefault(); setEditing(true); }
      }}
      onPointerDown={(e) => {
        const n = e.currentTarget, y0 = e.clientY, b0 = bpm; let moved = false;
        n.setPointerCapture(e.pointerId);
        const move = (m: PointerEvent) => { if (Math.abs(m.clientY - y0) > 4) moved = true; if (moved) put(b0 + (y0 - m.clientY) / 3); };
        const up = (m: PointerEvent) => { n.removeEventListener('pointermove', move); n.removeEventListener('pointerup', up); n.removeEventListener('pointercancel', up); if (!moved && m.type === 'pointerup') setEditing(true); };
        n.addEventListener('pointermove', move); n.addEventListener('pointerup', up); n.addEventListener('pointercancel', up);
      }}><b>{Math.round(bpm)}</b><small>BPM</small></div>
  );
}

function Position() {
  const text = useRef<HTMLElement>(null), lamps = useRef<HTMLSpanElement>(null), shown = useRef('');
  const playing = useStore((s) => s.playing);
  const paint = () => {
    const p = transport.position(), on = p.playing, key = on ? p.bar + 1 + '.' + (Math.floor(p.beat) + 1) : '1.1';
    if (key + on === shown.current) return;
    shown.current = key + on;
    if (text.current) text.current.textContent = key;
    lamps.current?.childNodes.forEach((n, i) => (n as HTMLElement).classList.toggle('on', on && i === Math.floor(p.beat) % 4));
  };
  useFrame(paint, playing);
  useEffect(paint, [playing]);
  return <div className="shell-pos" aria-hidden="true"><b ref={text}>1.1</b><span ref={lamps}><i /><i /><i /><i /></span></div>;
}

function PatternPick() {
  const patterns = useStore((s) => s.project.patterns), id = useStore((s) => s.patternId), song = useStore((s) => s.songMode);
  const now = patterns.find((p) => p.id === id) ?? patterns[0];
  return (
    <Popover label={'Pattern: ' + (now?.name ?? 'none')} className="shell-pattern" panelClass="shell-menu" align="center" trigger={<><i style={{ background: now?.color }} /><span>{song ? 'Song' : now?.name}</span><Icon name="down" size={16} /></>}>
      {(close) => (
        <>
          <Segmented label="Playback mode" value={song ? 'song' : 'loop'} onChange={(v) => getState().set({ songMode: v === 'song' })} options={[{ value: 'loop', label: 'Loop pattern' }, { value: 'song', label: 'Whole song' }]} />
          {patterns.map((p) => (
            <button type="button" key={p.id} className="shell-item" aria-pressed={p.id === id} onClick={() => { transport.launchPattern(p.id); close(); }}>
              <i className="chip" style={{ background: p.color }} /><span>{p.name}</span><small>{p.bars} {p.bars === 1 ? 'bar' : 'bars'}</small>
            </button>
          ))}
        </>
      )}
    </Popover>
  );
}

/** Master volume with the live output level inside its track. */
function Master() {
  const volume = useStore((s) => s.project.master.volume);
  const fill = useRef<HTMLElement>(null), peak = useRef<HTMLElement>(null), clip = useRef<HTMLElement>(null);
  const hold = useRef({ v: 0, p: 0, at: 0, hot: 0 });
  useFrame((now) => {
    const raw = engine.level('master'), h = hold.current;
    const v = raw > 0.001 ? Math.max(0, 1 + (20 * Math.log10(raw)) / 48) : 0;
    h.v = v > h.v ? v : Math.max(0, h.v - 0.018);
    if (v >= h.p) { h.p = v; h.at = now; } else if (now - h.at > 900) h.p = Math.max(0, h.p - 0.012);
    if (raw >= 0.995) h.hot = now;
    if (fill.current) fill.current.style.transform = 'scaleX(' + h.v.toFixed(3) + ')';
    if (peak.current) { peak.current.style.left = (h.p * 100).toFixed(1) + '%'; peak.current.style.opacity = h.p > 0.02 ? '1' : '0'; }
    clip.current?.classList.toggle('on', h.hot > 0 && now - h.hot < 700);
  });
  return (
    <div className="shell-master" title="Master volume">
      <Icon name="library" size={18} />
      <div className="track"><i ref={fill} className="fill" /><i ref={peak} className="peak" />
        <input type="range" min={0} max={1} step={0.01} value={getParam('master.volume')} aria-label="Master volume" aria-valuetext={Math.round(volume * 100) + '%'} onChange={(e) => setParam('master.volume', +e.target.value)} onDoubleClick={() => setParam('master.volume', 0.68)} />
      </div>
      <i ref={clip} className="clip" aria-hidden="true" />
    </div>
  );
}

function MidiChip() {
  const midi = useStore((s) => s.midi);
  const lamp = useRef<HTMLElement>(null);
  useEffect(() => bus.on('midi:raw', (e) => {
    if (e.direction !== 'in' || !lamp.current) return;
    lamp.current.getAnimations().forEach((a) => a.cancel());
    lamp.current.animate([{ transform: 'scale(1.9)' }, { transform: 'scale(1)' }], { duration: 220 });
  }), []);
  const on = midi.state === 'ready' && !!midi.deviceName;
  const text = on ? midi.deviceName : { unsupported: 'Keys and touch', idle: 'Connect pad', pending: 'Asking…', denied: 'MIDI blocked', ready: 'Plug in pad' }[midi.state];
  const tone = on ? 'good' : midi.state === 'denied' ? 'bad' : 'off';
  return <button type="button" className={'shell-midi ' + tone} data-testid="midi-chip" aria-label={'Controller: ' + text + '. Open setup'} onClick={() => getState().set({ dialog: 'midi' })}><i ref={lamp} /><Icon name="midi" size={19} /><span>{text}</span></button>;
}

export default function TopBar() {
  const playing = useStore((s) => s.playing), recording = useStore((s) => s.recording), metronome = useStore((s) => s.settings.metronome);
  const canUndo = useStore((s) => s.past.length > 0), canRedo = useStore((s) => s.future.length > 0);
  return (
    <header className="shell-top">
      <ProjectChip />
      <div className="shell-transport" role="group" aria-label="Transport">
        <button type="button" className={'key play' + (playing ? ' on' : '')} data-testid="transport-play" aria-label={playing ? 'Stop playback' : 'Start playback'} aria-pressed={playing} title="Play or stop (Space)" onClick={() => runCommand('play')}><Icon name="play" size={26} /></button>
        <button type="button" className="key stop" data-testid="transport-stop" aria-label="Stop" title="Stop. Press again to silence everything" onClick={() => runCommand(playing ? 'stop' : 'panic')}><Icon name="stop" size={22} /></button>
        <button type="button" className={'key rec' + (recording ? ' on' : '')} data-testid="transport-record" aria-label={recording ? 'Stop recording' : 'Record'} aria-pressed={recording} title="Record what you play (K)" onClick={() => runCommand('record')}><Icon name="record" size={22} /></button>
        <div className="shell-lcd"><Position /><Tempo /></div>
        <button type="button" className="key tap" aria-label="Tap tempo" title="Tap in time to set the tempo (T)" onPointerDown={() => runCommand('tap')} onClick={(e) => { if (e.detail === 0) runCommand('tap'); }}><Icon name="tap" /></button>
        <button type="button" className={'key metro' + (metronome ? ' lit' : '')} aria-label="Metronome" aria-pressed={metronome} title="Metronome (M)" onClick={() => runCommand('metronome')}><Icon name="metronome" /></button>
      </div>
      <PatternPick />
      <Button className="shell-catch" aria-label="Catch that!" title="Saves what you just played as a pattern, even if you were not recording (G)" onClick={() => runCommand('catch')}><Icon name="catch" /><span>Catch that!</span></Button>
      <div className="shell-right">
        <Button variant="ghost" icon className="wide-only" aria-label="Undo" title="Undo (Ctrl Z)" disabled={!canUndo} onClick={() => runCommand('undo')}><Icon name="undo" /></Button>
        <Button variant="ghost" icon className="wide-only" aria-label="Redo" title="Redo (Ctrl Shift Z)" disabled={!canRedo} onClick={() => runCommand('redo')}><Icon name="redo" /></Button>
        <Master />
        <MidiChip />
      </div>
    </header>
  );
}
