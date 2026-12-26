/** The controller replica. Used by Play, Controller, Learn and the cheat sheet. */
import { memo, useEffect, useRef, type CSSProperties, type KeyboardEvent as RKeyboardEvent, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent, type ReactNode, type RefObject } from 'react';
import { bus } from '../../bus';
import { BANK_COLORS } from '../../defaults';
import { COMMANDS, runCommand } from '../../input/commands';
import { moveControl, pressControl, releaseControl, takeoverOf } from '../../input/controls';
import { PAD_KEYS } from '../../input/keyboard';
import { useLive } from '../../input/live';
import { getParam, PARAMS } from '../../input/params';
import { activePad, describePad, heldPads, padDown, padUp } from '../../input/perform';
import { SHIFT_PADS } from '../../input/shift';
import { getState, useStore } from '../../store';
import type { BankIndex, ButtonControlId, CommandId, ContinuousControlId, ControlId } from '../../types';
import { canDrop, readDrop, setPadDrag } from '../common/dnd';
import { reducedMotion } from '../common/motion';
import { assignInstrument, BANK_LETTERS, swapPads } from './assign';
import './starrypad.css';

export interface Props {
  /** play = pads sound; edit = clicks select and drops assign (pads still sound); static = display only */
  mode: 'play' | 'edit' | 'static';
  /** Only the 4x4 grid, no knobs or buttons */
  padsOnly?: boolean;
  /** Lesson hooks */
  highlight?: Record<number, string>;
  dimmed?: Set<number>;
}
type Mode = Props['mode'];

/** Rows top to bottom, so DOM order matches what you see; pad 1 is bottom-left. */
const ORDER = [12, 13, 14, 15, 8, 9, 10, 11, 4, 5, 6, 7, 0, 1, 2, 3];
const DEVICE_ONLY = 'The button on the real unit works inside the unit and never tells the computer, so this one runs StarJam’s own version.';

/** What the edit-mode click does: change the painting selection when painting, otherwise pick the pad for the inspector. */
export function selectPad(pad: number): void {
  const { multi } = useLive.getState();
  if (!multi) { getState().set({ selection: { kind: 'pad', pad } }); return; }
  const next = new Set(multi);
  if (!next.delete(pad)) next.add(pad);
  useLive.setState({ multi: next });
}

/* ---------- pads ---------- */
const Pad = memo(function Pad({ pad, mode, highlight, dim }: { pad: number; mode: Mode; highlight?: string; dim?: boolean }) {
  const cfg = useStore((s) => s.project.pads[pad]);
  const override = useLive((s) => (s.override ? s.override[pad] ?? null : undefined));
  const shown = override === undefined ? cfg : override ?? activePad(pad);
  const label = useStore(() => describePad(shown).label);
  const { emoji } = describePad(shown);
  const selected = useStore((s) => mode === 'edit' && s.selection?.kind === 'pad' && s.selection.pad === pad);
  const painting = useLive((s) => mode === 'edit' && s.multi !== null);
  const picked = useLive((s) => mode === 'edit' && !!s.multi?.has(pad));
  const latched = useLive((s) => s.latched.has(pad));
  const shift = useLive((s) => s.shift && mode === 'play');
  // Second functions light up when their setting is active, so follow those settings while shift is on.
  useLive((s) => (shift ? s.repeatRate : null));
  useStore((s) => (shift ? s.noteRepeat + '|' + s.project.swing : ''));
  const second = shift ? SHIFT_PADS[pad % 16] : undefined;
  const n = (pad % 16) + 1;
  const cls = 'sp-pad' + ((painting ? picked : selected) ? ' is-selected' : '') + (latched ? ' is-latched' : '') + (dim || override === null ? ' is-dim' : '') + (highlight ? ' is-next' : '')
    + (shown.action.type === 'none' && !override ? ' is-empty' : '') + (shift ? ' is-shift' : '') + (second?.on?.() ? ' is-on' : '');
  const style = { '--c': shown.color, ...(highlight ? { '--next': highlight } : {}) } as CSSProperties;
  const inner = (
    <span className="sp-face">
      <span className="sp-num">{n}</span>
      {mode !== 'static' && !shift && <kbd className="sp-key" aria-hidden="true">{PAD_KEYS[pad % 16]}</kbd>}
      {shift ? <span className="sp-second">{second?.label ?? ''}</span> : <>
        <span className="sp-emoji" aria-hidden="true">{emoji.trim()}</span>
        <span className="sp-label">{label || (mode === 'edit' ? 'Empty' : '')}</span>
      </>}
    </span>
  );
  if (mode === 'static') return <div className={cls} style={style} data-pad={pad}>{inner}</div>;
  return (
    <button type="button" className={cls} style={style} data-pad={pad} aria-label={'Pad ' + n + ': ' + (shift ? second?.label ?? 'no second function' : label || 'empty')}
      aria-pressed={mode === 'edit' ? (painting ? picked : selected) : undefined} draggable={mode === 'edit' && !painting}
      onDragStart={(e) => { padUp(pad, 'pointer'); setPadDrag(e.dataTransfer, pad); }}
      onDragOver={(e) => { if (canDrop(e.dataTransfer)) { e.preventDefault(); e.currentTarget.toggleAttribute('data-drop', true); } }}
      onDragLeave={(e) => e.currentTarget.removeAttribute('data-drop')}
      onDrop={(e) => {
        e.currentTarget.removeAttribute('data-drop');
        const d = readDrop(e.dataTransfer);
        if (!d || useLive.getState().override) return;
        e.preventDefault();
        if (d.kind === 'pad') swapPads(d.pad, pad); else assignInstrument(pad, d.id, d.note);
        if (mode === 'edit' && !painting) getState().set({ selection: { kind: 'pad', pad } });
      }}>
      {inner}
    </button>
  );
});

/** Lights pads from bus events without React renders. State goes in data attributes because React owns className. */
function usePadGlow(root: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const level = new Map<number, number>();
    let raf = 0, last = 0;
    const el = (pad: number) => root.current?.querySelector<HTMLElement>('[data-pad="' + pad + '"]');
    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000); last = now;
      const rate = reducedMotion() ? 12 : 5;
      for (const [pad, v] of level) {
        const node = el(pad);
        const next = heldPads.has(pad) ? Math.max(Math.min(v, 0.55), v * Math.exp(-dt * 3)) : v * Math.exp(-dt * rate);
        if (next < 0.01) { level.delete(pad); node?.style.removeProperty('--g'); }
        else { level.set(pad, next); node?.style.setProperty('--g', next.toFixed(3)); }
      }
      raf = level.size ? requestAnimationFrame(frame) : 0;
    };
    const offs = [
      bus.on('pad:down', (e) => {
        const v = 0.3 + 0.7 * e.velocity, node = el(e.pad);
        level.set(e.pad, v);
        node?.style.setProperty('--g', v.toFixed(3));
        if (e.source !== 'repeat') node?.toggleAttribute('data-down', true);
        if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
      }),
      bus.on('pad:up', (e) => el(e.pad)?.removeAttribute('data-down')),
    ];
    return () => { offs.forEach((f) => f()); cancelAnimationFrame(raf); };
  }, [root]);
}

function PadGrid({ mode, highlight, dimmed }: Pick<Props, 'mode' | 'highlight' | 'dimmed'>) {
  const root = useRef<HTMLDivElement>(null);
  const storeBank = useStore((s) => s.bank);
  const lesson = useLive((s) => s.override !== null);
  const bank = lesson ? 0 : storeBank;
  const pointers = useRef(new Map<number, number>());
  usePadGlow(root);

  useEffect(() => {
    if (mode === 'static') return;
    const held = pointers.current;
    const lift = (e: PointerEvent) => { const pad = held.get(e.pointerId); if (pad !== undefined) { held.delete(e.pointerId); padUp(pad, 'pointer'); } };
    window.addEventListener('pointerup', lift);
    window.addEventListener('pointercancel', lift);
    return () => {
      window.removeEventListener('pointerup', lift);
      window.removeEventListener('pointercancel', lift);
      held.forEach((pad) => padUp(pad, 'pointer'));
      held.clear();
    };
  }, [mode]);

  const padAt = (t: Element | null) => { const n = t?.closest<HTMLElement>('[data-pad]'); return n && root.current?.contains(n) ? n : null; };
  const press = (id: number, node: HTMLElement, x: number, y: number) => {
    const pad = Number(node.dataset.pad);
    if (useLive.getState().shift && mode === 'play') { SHIFT_PADS[pad % 16]?.run(); return; }
    const r = node.getBoundingClientRect();
    const off = Math.max(Math.abs(x - r.left - r.width / 2) / r.width, Math.abs(y - r.top - r.height / 2) / r.height) * 2;
    pointers.current.set(id, pad);
    padDown(pad, 1 - 0.4 * Math.min(1, off), 'pointer'); // the centre is loudest
  };
  const KEY = -1; // pointer id for Enter and Space
  const liftKey = () => { const pad = pointers.current.get(KEY); if (pad === undefined) return false; pointers.current.delete(KEY); padUp(pad, 'pointer'); return true; };
  const handlers = mode === 'static' ? {} : {
    onPointerDown: (e: RPointerEvent) => {
      const t = e.target as Element, node = padAt(t);
      if (!node || e.button !== 0) return;
      if (t.hasPointerCapture(e.pointerId)) t.releasePointerCapture(e.pointerId);
      press(e.pointerId, node, e.clientX, e.clientY);
    },
    // Slide across pads to run through them.
    onPointerMove: (e: RPointerEvent) => {
      const now = pointers.current.get(e.pointerId);
      if (mode !== 'play' || now === undefined) return;
      const node = padAt(document.elementFromPoint(e.clientX, e.clientY));
      if (node && Number(node.dataset.pad) !== now) { padUp(now, 'pointer'); press(e.pointerId, node, e.clientX, e.clientY); }
    },
    onClick: (e: RMouseEvent) => { const node = padAt(e.target as Element); if (node && mode === 'edit') selectPad(Number(node.dataset.pad)); },
    onContextMenu: (e: RMouseEvent) => e.preventDefault(),
    onKeyDown: (e: RKeyboardEvent) => {
      const node = padAt(e.target as Element);
      if (!node || (e.key !== 'Enter' && e.key !== ' ')) return;
      // Space belongs to the transport unless the pad was reached with the Tab key.
      if (e.key === ' ' && !node.matches(':focus-visible')) return;
      e.stopPropagation();
      if (e.repeat || mode === 'play') e.preventDefault();
      if (e.repeat) return;
      const r = node.getBoundingClientRect();
      press(KEY, node, r.left + r.width / 2, r.top + r.height / 2);
    },
    onKeyUp: (e: RKeyboardEvent) => { if ((e.key === 'Enter' || e.key === ' ') && liftKey()) e.stopPropagation(); },
    onBlur: () => { liftKey(); },
  };
  return (
    <div ref={root} className="sp-grid" role={mode === 'static' ? undefined : 'group'} aria-label={mode === 'static' ? undefined : 'Pads'} {...handlers}>
      {ORDER.map((i) => { const pad = bank * 16 + i; return <Pad key={pad} pad={pad} mode={mode} highlight={highlight?.[i]} dim={dimmed?.has(i)} />; })}
    </div>
  );
}

/* ---------- knobs and faders ---------- */
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export function targetLabel(id: ControlId): string {
  const t = getState().project.controls[id];
  return t.type === 'param' ? PARAMS[t.param].short : t.type === 'command' ? COMMANDS[t.command].name : 'Not set';
}

function Continuous({ base, bank, mode }: { base: 'K1' | 'K2' | 'F1' | 'F2'; bank: BankIndex; mode: Mode }) {
  const id: ContinuousControlId = `${base}:${bank}`;
  const el = useRef<HTMLDivElement>(null);
  const target = useStore((s) => s.project.controls[id]);
  const read = () => (target.type === 'param' ? getParam(target.param, target.trackId) : takeoverOf(id)?.hw ?? 0);
  useLive((s) => s.cutoff + 2 * s.resonance); // these two live outside the project
  const value = useStore(read);
  const selected = useStore((s) => mode === 'edit' && s.selection?.kind === 'control' && s.selection.id === id);
  const text = target.type === 'param' ? PARAMS[target.param].format(value) : '';
  const name = target.type === 'param' ? PARAMS[target.param].name : targetLabel(id);

  // The ghost marker shows where the hardware is while it has not caught up with the screen yet.
  useEffect(() => {
    const paint = () => {
      const n = el.current, t = takeoverOf(id);
      n?.toggleAttribute('data-waiting', !!t?.waiting);
      if (t) n?.style.setProperty('--hw', String(t.hw));
    };
    paint();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = bus.on('control', (e) => {
      if (e.id !== id) return;
      paint();
      if (target.type !== 'param') el.current?.style.setProperty('--v', String(e.value));
      el.current?.toggleAttribute('data-live', true);
      clearTimeout(timer);
      timer = setTimeout(() => el.current?.removeAttribute('data-live'), 500);
    });
    return () => { off(); clearTimeout(timer); };
  }, [id, target, value]);

  const set = (v: number) => moveControl(id, clamp01(v), 'pointer');
  const select = () => { if (mode === 'edit') getState().set({ selection: { kind: 'control', id } }); };
  const interactive = mode === 'static' ? {} : {
    role: 'slider', tabIndex: 0, 'aria-label': base + ' bank ' + BANK_LETTERS[bank] + ': ' + name, 'aria-orientation': 'vertical' as const, 'aria-valuemin': 0, 'aria-valuemax': 1, 'aria-valuenow': Number(value.toFixed(3)), 'aria-valuetext': text || undefined,
    onDoubleClick: () => { if (target.type === 'param') set(PARAMS[target.param].neutral); },
    onKeyDown: (e: RKeyboardEvent) => {
      const d = { ArrowUp: 0.02, ArrowRight: 0.02, ArrowDown: -0.02, ArrowLeft: -0.02, PageUp: 0.1, PageDown: -0.1 }[e.key];
      if (d) { e.preventDefault(); set(read() + d); }
      if (e.key === 'Enter') select();
    },
    onPointerDown: (e: RPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      const n = e.currentTarget, y0 = e.clientY, v0 = read();
      n.setPointerCapture(e.pointerId);
      select();
      const slot = n.querySelector('.sp-slot')?.getBoundingClientRect().height;
      const travel = slot ? slot * 0.82 : 170;
      const move = (m: PointerEvent) => { if (m.pointerId === e.pointerId) set(v0 + (y0 - m.clientY) / (m.shiftKey ? travel * 4 : travel)); };
      const up = (m: PointerEvent) => { if (m.pointerId !== e.pointerId) return; n.removeEventListener('pointermove', move); n.removeEventListener('pointerup', up); n.removeEventListener('pointercancel', up); };
      n.addEventListener('pointermove', move); n.addEventListener('pointerup', up); n.addEventListener('pointercancel', up);
    },
  };
  return (
    <div ref={el} className={(base[0] === 'K' ? 'sp-knob' : 'sp-fader') + (selected ? ' is-selected' : '')} data-control={id} style={{ '--v': value, '--c': BANK_COLORS[bank] } as CSSProperties} title={name + (text ? ': ' + text : '')} {...interactive}>
      {base[0] === 'K' ? <Dial value={value} /> : <span className="sp-slot"><span className="sp-rail" /><span className="sp-hw" /><span className="sp-cap" /></span>}
      <span className="sp-tag"><b>{base}</b><span className="sp-fn">{targetLabel(id)}</span></span>
    </div>
  );
}
function Dial({ value }: { value: number }) {
  const pt = (f: number) => { const a = ((-135 + 270 * f) * Math.PI) / 180; return (50 + 44 * Math.sin(a)).toFixed(2) + ' ' + (50 - 44 * Math.cos(a)).toFixed(2); };
  const arc = (to: number) => 'M' + pt(0) + 'A44 44 0 ' + (to > 2 / 3 ? 1 : 0) + ' 1 ' + pt(to);
  return (
    <span className="sp-dial">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <path d={arc(1)} className="sp-arc" />
        {value > 0.004 && <path d={arc(value)} className="sp-arc on" />}
      </svg>
      <span className="sp-turn"><i /></span><span className="sp-hw" />
    </span>
  );
}

/* ---------- buttons ---------- */
function Key({ lit, color, className = '', label, title, onPress, onRelease, selected, control, mode, children }: {
  lit?: boolean; color: string; className?: string; label: string; title?: string; onPress: () => void; onRelease?: () => void; selected?: boolean; control?: ButtonControlId; mode: Mode; children: ReactNode;
}) {
  const el = useRef<HTMLElement>(null);
  useEffect(() => (control ? bus.on('control', (e) => { if (e.id === control) el.current?.toggleAttribute('data-down', e.value > 0); }) : undefined), [control]);
  const cls = 'sp-btn ' + className + (lit ? ' is-lit' : '') + (selected ? ' is-selected' : '');
  const style = { '--c': color } as CSSProperties;
  if (mode === 'static') return <span ref={el as RefObject<HTMLSpanElement>} className={cls} style={style} data-control={control}>{children}</span>;
  return (
    <button ref={el as RefObject<HTMLButtonElement>} type="button" className={cls} style={style} data-control={control} aria-label={label} aria-pressed={control ? undefined : !!lit} title={title ?? label}
      onPointerDown={(e) => { if (e.button === 0 && onRelease) { e.currentTarget.setPointerCapture(e.pointerId); onPress(); } }}
      onLostPointerCapture={() => onRelease?.()}
      onClick={(e) => { if (!onRelease) onPress(); else if (e.detail === 0) { onPress(); onRelease(); } }}>
      {children}
    </button>
  );
}
const BUTTON_NAMES: Record<ButtonControlId, string> = { A: 'Button A', B: 'Button B', PLAY: 'Play button', REC: 'Record button' };
function ControlButton({ id, mode, color, lit, children }: { id: ButtonControlId; mode: Mode; color: string; lit?: boolean; children: ReactNode }) {
  const text = useStore(() => targetLabel(id));
  const selected = useStore((s) => mode === 'edit' && s.selection?.kind === 'control' && s.selection.id === id);
  const shared = { color, lit, selected, control: id, mode, label: BUTTON_NAMES[id] + ': ' + text };
  const body = <>{children}<small>{text}</small></>;
  // In edit mode a click chooses the button instead of running it, so nobody starts a recording by accident.
  return mode === 'edit'
    ? <Key {...shared} onPress={() => getState().set({ selection: { kind: 'control', id } })}>{body}</Key>
    : <Key {...shared} onPress={() => pressControl(id, 'pointer')} onRelease={() => releaseControl(id, 'pointer')}>{body}</Key>;
}
const Dots = ({ bank }: { bank: BankIndex }) => <span className="sp-dots" aria-hidden="true">{BANK_COLORS.map((c, i) => <i key={c} className={i === bank ? 'on' : ''} style={{ '--c': c } as CSSProperties} />)}</span>;
const Glyph = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 14" fill="currentColor" aria-hidden="true">{children}</svg>;

function Controls({ mode }: { mode: Mode }) {
  const bank = useStore((s) => s.bank);
  const playing = useStore((s) => s.playing);
  const recording = useStore((s) => s.recording);
  const fullLevel = useStore((s) => s.fullLevel);
  const noteRepeat = useStore((s) => s.noteRepeat);
  const octave = useStore((s) => s.octave);
  const knobBank = useLive((s) => s.knobBank);
  const faderBank = useLive((s) => s.faderBank);
  const shift = useLive((s) => s.shift);
  const next = (b: BankIndex) => ((b + 1) % 3) as BankIndex;
  const cmd = (id: CommandId) => () => runCommand(id);
  const local = (name: string) => ({ label: name, title: name + '. ' + DEVICE_ONLY, mode });
  return (
    <div className="sp-controls">
      <div className="sp-knobs"><Continuous base="K1" bank={knobBank} mode={mode} /><Continuous base="K2" bank={knobBank} mode={mode} /></div>
      <div className="sp-faders"><Continuous base="F1" bank={faderBank} mode={mode} /><Continuous base="F2" bank={faderBank} mode={mode} /></div>
      <div className="sp-stack">
        <ControlButton id="A" mode={mode} color="#c99bff">A</ControlButton>
        <ControlButton id="B" mode={mode} color="#35c8ff">B</ControlButton>
        <Key {...local('Full level')} color="#ff4058" lit={fullLevel} className="sp-words" onPress={cmd('fullLevel')}>Full<br />level</Key>
      </div>
      <div className="sp-keys">
        <Key {...local('Knob bank ' + BANK_LETTERS[knobBank])} color={BANK_COLORS[knobBank]} lit className="sp-words" onPress={() => useLive.setState({ knobBank: next(knobBank) })}>Knob<br />bank<Dots bank={knobBank} /></Key>
        <Key {...local('Fader bank ' + BANK_LETTERS[faderBank])} color={BANK_COLORS[faderBank]} lit className="sp-words" onPress={() => useLive.setState({ faderBank: next(faderBank) })}>Fader<br />bank<Dots bank={faderBank} /></Key>
        <Key {...local('Pad bank ' + BANK_LETTERS[bank])} color={BANK_COLORS[bank]} lit className="sp-words" onPress={cmd('nextBank')}>Pad<br />bank<Dots bank={bank} /></Key>
        <ControlButton id="PLAY" mode={mode} color="#2ee88a" lit={playing}><Glyph><path d="M3 1.5v11L12 7zM15 2h2.4v10H15zM19.6 2H22v10h-2.4z" /></Glyph></ControlButton>
        <Key {...local('Note repeat')} color="#ffd166" lit={noteRepeat} className="sp-words" onPress={cmd('noteRepeat')}>Note<br />repeat</Key>
        <Key {...local('Octave up')} color="#e8e6f5" lit={octave > 0} onPress={cmd('octaveUp')}><Glyph><path d="m12 2 7 10H5z" /></Glyph></Key>
        <ControlButton id="REC" mode={mode} color="#ff3347" lit={recording}><Glyph><circle cx="12" cy="7" r="5.4" /></Glyph></ControlButton>
        <Key {...local('Shift: pads run their second function')} color="#e8e6f5" lit={shift} className="sp-words" onPress={() => useLive.setState({ shift: !shift })}>Shift</Key>
        <Key {...local('Octave down')} color="#e8e6f5" lit={octave < 0} onPress={cmd('octaveDown')}><Glyph><path d="M12 12 5 2h14z" /></Glyph></Key>
      </div>
    </div>
  );
}

function Heading() {
  const bank = useStore((s) => s.bank);
  const octave = useStore((s) => s.octave);
  const transpose = useLive((s) => s.transpose);
  const lesson = useLive((s) => s.override !== null);
  const connected = useStore((s) => s.midi.deviceName !== null);
  const signed = (n: number) => (n > 0 ? '+' : '−') + Math.abs(n);
  return (
    <div className="sp-heading">
      <span className={'sp-link' + (connected ? ' on' : '')} title={connected ? 'Controller connected' : 'No controller connected'}>Starrypad layout</span>
      <span className="sp-status">
        {octave !== 0 && <span>Octave {signed(octave)}</span>}
        {transpose !== 0 && <span>Transpose {signed(transpose)}</span>}
        {!lesson && <span className="sp-bank" style={{ '--c': BANK_COLORS[bank] } as CSSProperties}>Bank {BANK_LETTERS[bank]}</span>}
      </span>
    </div>
  );
}

export default function Starrypad({ mode, padsOnly, highlight, dimmed }: Props) {
  return (
    <div className={'sp sp-' + mode + (padsOnly ? ' sp-padsonly' : '')}>
      <div className="sp-body">
        {!padsOnly && <Controls mode={mode} />}
        <div className="sp-right">
          {!padsOnly && <Heading />}
          <PadGrid mode={mode} highlight={highlight} dimmed={dimmed} />
        </div>
      </div>
    </div>
  );
}
