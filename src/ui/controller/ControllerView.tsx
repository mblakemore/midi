/** Program the controller: replica on one side, inspector, layouts and colours on the other. */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { bus, toast } from '../../bus';
import { BANK_COLORS } from '../../defaults';
import { isButton } from '../../input/controls';
import { runCommand } from '../../input/commands';
import { useLive } from '../../input/live';
import { describePad } from '../../input/perform';
import { NOTE_NAMES, SCALES } from '../../music/theory';
import { KITS, SYNTHS } from '../../sounds/catalog';
import { getState, useStore } from '../../store';
import type { BankIndex, ButtonControlId, ContinuousControlId } from '../../types';
import { Button, Segmented } from '../common';
import { Icon } from '../common/icons';
import { currentTheme } from '../shell/themes';
import { BANK_LETTERS } from './assign';
import Inspector, { controlName, Swatches } from './Inspector';
import { buildLayout, fillColor, LAYOUTS, SFX_SETS, type FillId, type LayoutId } from './layouts';
import Starrypad, { selectPad, targetLabel } from './Starrypad';
import './controller.css';

type Tab = 'assign' | 'layouts' | 'colours';
const undoable = (text: string) => toast(text, 'success', { label: 'Undo', run: () => getState().undo() });

function Layouts() {
  const bank = useStore((s) => s.bank);
  const key = useStore((s) => s.project.key), scale = useStore((s) => s.project.scale);
  const [kitId, setKit] = useState(KITS[0].id);
  const [instrumentId, setInstrument] = useState('synth:electric-piano');
  const [sfx, setSfx] = useState(SFX_SETS[0]);
  const apply = (id: LayoutId, name: string) => {
    getState().edit((p) => { buildLayout(id, p, { kitId, instrumentId, sfx, palette: currentTheme().padPalette }).forEach((pad, i) => { p.pads[bank * 16 + i] = pad; }); });
    undoable(name + ' is on bank ' + BANK_LETTERS[bank]);
  };
  return (
    <>
      <p className="sj-dim">Fills all 16 pads of bank {BANK_LETTERS[bank]}. Notes follow your song key, {NOTE_NAMES[key]} {SCALES[scale].name}.</p>
      <ul className="sc-layouts">
        {LAYOUTS.map((l) => (
          <li key={l.id}>
            <span className="sc-layout-emoji" aria-hidden="true">{l.emoji}</span>
            <div><b>{l.name}</b><span className="sj-dim">{l.text}</span>
              {l.option === 'kit' && <select className="sj-input" aria-label={'Drum kit for ' + l.name} value={kitId} onChange={(e) => setKit(e.target.value)}>{KITS.map((k) => <option key={k.id} value={k.id}>{k.emoji} {k.name}</option>)}</select>}
              {l.option === 'instrument' && <select className="sj-input" aria-label={'Instrument for ' + l.name} value={instrumentId} onChange={(e) => setInstrument(e.target.value)}>{SYNTHS.map((k) => <option key={k.id} value={k.id}>{k.emoji} {k.name}</option>)}</select>}
              {l.option === 'sfx' && <select className="sj-input" aria-label="Kind of sounds" value={sfx} onChange={(e) => setSfx(e.target.value)}>{SFX_SETS.map((c) => <option key={c}>{c}</option>)}</select>}
            </div>
            <Button variant="primary" aria-label={'Use ' + l.name} onClick={() => apply(l.id, l.name)}>Use</Button>
          </li>
        ))}
      </ul>
    </>
  );
}

const FILLS: { id: FillId; name: string; colors: () => string[] }[] = [
  { id: 'palette', name: 'Theme colours', colors: () => currentTheme().padPalette.slice(0, 5) }, { id: 'rows', name: 'Theme, by row', colors: () => currentTheme().padPalette.slice(0, 4) },
  { id: 'rainbow', name: 'Rainbow', colors: () => ['#f0405b', '#f0c640', '#40f07b', '#4095f0', '#c640f0'] }, { id: 'category', name: 'By kind of sound', colors: () => ['#ff4d6d', '#ff9f1c', '#ffe14d', '#3ddc97', '#22d3ee'] },
  { id: 'hardware', name: 'Match hardware banks', colors: () => [...BANK_COLORS] },
];
function Colours() {
  const bank = useStore((s) => s.bank);
  const multi = useLive((s) => s.multi);
  useStore((s) => s.settings.themeId);
  useEffect(() => { useLive.setState({ multi: new Set() }); return () => useLive.setState({ multi: null }); }, []);
  const inBank = Array.from({ length: 16 }, (_, i) => bank * 16 + i);
  const chosen = [...(multi ?? [])];
  const targets = chosen.length ? chosen : inBank;
  const paint = (color: string, key?: string) => getState().edit((p) => { for (const i of targets) p.pads[i].color = color; }, { key: key && 'paint' });
  const fill = (id: FillId, name: string) => {
    getState().edit((p) => {
      const sample = (sid: string) => p.samples.find((s) => s.id === sid)?.color ?? '#94a3b8';
      for (const i of targets) p.pads[i].color = fillColor(id, i, p.pads[i], currentTheme().padPalette, sample);
    });
    undoable(name + ' applied');
  };
  return (
    <>
      <p className="sj-dim">Tap pads to choose which ones to paint. {chosen.length ? chosen.length + (chosen.length === 1 ? ' pad' : ' pads') + ' chosen.' : 'None chosen, so the whole bank gets painted.'}</p>
      <div className="sc-actions">
        <Button onClick={() => useLive.setState({ multi: new Set([...chosen, ...inBank]) })}>Choose all</Button>
        <Button disabled={!chosen.length} onClick={() => useLive.setState({ multi: new Set() })}>Choose none</Button>
      </div>
      <Button onClick={() => getState().set({ dialog: 'lights' })}>Colour the real Starrypad too</Button>
      <h3 className="sc-h3">Paint</h3>
      <Swatches colors={currentTheme().padPalette} onPick={paint} />
      <h3 className="sc-h3">Fill</h3>
      <div className="sc-fills">
        {FILLS.map((f) => <button type="button" key={f.id} className="sc-fill" onClick={() => fill(f.id, f.name)}><span className="sc-strip" aria-hidden="true">{f.colors().map((c, i) => <i key={i} style={{ background: c }} />)}</span>{f.name}</button>)}
      </div>
    </>
  );
}

/** Paper card, hidden on screen. */
function PrintCard() {
  const project = useStore((s) => s.project);
  return createPortal(
    <div className="sc-print" aria-hidden="true">
      <h1>{project.emoji} {project.name}</h1>
      <div className="sc-print-banks">
        {([0, 1, 2] as BankIndex[]).map((b) => (
          <section key={b}>
            <h2 style={{ borderColor: BANK_COLORS[b] }}>Pad bank {BANK_LETTERS[b]}</h2>
            <div className="sc-print-grid">
              {[12, 13, 14, 15, 8, 9, 10, 11, 4, 5, 6, 7, 0, 1, 2, 3].map((i) => { const pad = project.pads[b * 16 + i], d = describePad(pad); return <div key={i} style={{ borderColor: pad.color }}><small>{i + 1}</small><span>{d.emoji}</span><b>{d.label}</b></div>; })}
            </div>
            <p>{(['K1', 'K2', 'F1', 'F2'] as const).map((c) => <span key={c}><b>{c}</b> {targetLabel((c + ':' + b) as ContinuousControlId)}</span>)}</p>
          </section>
        ))}
        <section>
          <h2>Buttons</h2>
          <ul>{(['A', 'B', 'PLAY', 'REC'] as ButtonControlId[]).map((id) => <li key={id}><b>{controlName(id)}</b> {targetLabel(id)}</li>)}</ul>
        </section>
      </div>
    </div>, document.body);
}

export default function ControllerView() {
  const bank = useStore((s) => s.bank);
  const device = useStore((s) => s.midi.deviceName);
  const follow = useStore((s) => s.settings.followController);
  const [tab, setTab] = useState<Tab>('assign');
  const selection = useStore((s) => s.selection);
  const byHardware = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!follow) return;
    const offs = [
      bus.on('pad:down', (e) => { if (e.source === 'midi' && !useLive.getState().testing) { byHardware.current = true; selectPad(e.pad); } }),
      bus.on('control', (e) => {
        if (e.source !== 'midi' || useLive.getState().testing || (isButton(e.id) && e.value === 0)) return;
        const cur = getState().selection;
        if (cur?.kind !== 'control' || cur.id !== e.id) { byHardware.current = true; getState().set({ selection: { kind: 'control', id: e.id } }); }
      }),
    ];
    return () => offs.forEach((f) => f());
  }, [follow]);
  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
    if (selection) document.querySelector(selection.kind === 'pad' ? '.sc [data-pad="' + selection.pad + '"]' : '.sc [data-control="' + selection.id + '"]')?.scrollIntoView({ block: 'nearest' });
    // Playing the real pads to try out a new layout should not close the Layouts panel; a click on the replica means "edit this".
    if (selection && !useLive.getState().multi && !byHardware.current) setTab('assign');
    byHardware.current = false;
  }, [selection]);

  return (
    <div className="sc">
      <div className="sc-stage">
        <div className="sc-bar">
          <Segmented label="Pad bank" value={bank} options={BANK_LETTERS.map((l, i) => ({ value: i as BankIndex, label: 'Bank ' + l }))} onChange={(b) => getState().set({ bank: b })} />
          <Button className="sc-wide" on={follow} title="Hit a pad or move a knob on the hardware to select it here" onClick={() => getState().setSettings({ followController: !follow })}>Follow hardware</Button>
          <span className="sc-gap" />
          <Button aria-label={device ? 'Controller setup, ' + device + ' connected' : 'Connect a controller'} onClick={() => getState().set({ dialog: 'midi' })}><Icon name="midi" size={18} /><span className="sc-wide">{device ? 'Setup' : 'Connect'}</span></Button>
          <Button aria-label="Starrypad lights" title="Colour the real pads" onClick={() => getState().set({ dialog: 'lights' })}><Icon name="themes" size={18} /><span className="sc-wide">Lights</span></Button>
          <Button className="sc-wide" icon aria-label="Print a pad card" title="Print a pad card" onClick={() => window.print()}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M7 8V3.5h10V8M7 17H4.5a1.5 1.5 0 0 1-1.5-1.5v-6A1.5 1.5 0 0 1 4.5 8h15A1.5 1.5 0 0 1 21 9.5v6a1.5 1.5 0 0 1-1.5 1.5H17M7 14h10v6.5H7z" /></svg></Button>
          <Button icon aria-label="Cheat sheet" title="Cheat sheet (?)" onClick={() => runCommand('cheatSheet')}><Icon name="help" size={19} /></Button>
        </div>
        <Starrypad mode="edit" />
        <p className="sc-hint">Drag a pad onto another to swap them. Bank, Note Repeat, Full Level, Shift and the arrows never tell the computer when you press them on the real unit, so here they run StarJam’s own versions.</p>
      </div>
      <aside className="sc-panel" aria-label="Programming">
        <div className="sc-tabs"><Segmented label="Panel" value={tab} options={[{ value: 'assign', label: 'Assign' }, { value: 'layouts', label: 'Layouts' }, { value: 'colours', label: 'Colours' }]} onChange={setTab} /></div>
        <div className="sc-scroll" ref={scroller}>{tab === 'assign' ? <Inspector /> : tab === 'layouts' ? <Layouts /> : <Colours />}</div>
      </aside>
      <PrintCard />
    </div>
  );
}
