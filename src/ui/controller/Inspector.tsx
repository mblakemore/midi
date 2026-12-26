/** Everything about the selected pad, knob, fader or button. */
import { useEffect, useState, type ReactNode } from 'react';
import { bus } from '../../bus';
import { BANK_COLORS, defaultControls } from '../../defaults';
import { COMMAND_IDS, COMMANDS } from '../../input/commands';
import { isButton, takeoverOf } from '../../input/controls';
import { FX_IDS, FX_INFO } from '../../input/fx';
import { getParam, PARAM_IDS, PARAMS } from '../../input/params';
import { describePad, previewAction } from '../../input/perform';
import { midi } from '../../midi/midi';
import { CHORDS, chordName, inScale, NOTE_NAMES, noteName, SCALES, snapToScale } from '../../music/theory';
import { getState, useStore } from '../../store';
import type { ChordQuality, ControlId, PadAction, PadConfig, PadMode, ParamId, RepeatRate } from '../../types';
import { Button, Knob, Segmented } from '../common';
import { currentTheme } from '../shell/themes';
import { actionFor, BANK_LETTERS, clearPad, copyPad, hasCopied, padName, pastePad, remember, swapPads } from './assign';
import { keyChords } from './layouts';
import SoundPicker from './SoundPicker';

const TYPES: { type: PadAction['type']; name: string; emoji: string }[] = [
  { type: 'sound', name: 'Sound', emoji: '🔊' }, { type: 'note', name: 'Note', emoji: '🎵' }, { type: 'chord', name: 'Chord', emoji: '🎹' }, { type: 'pattern', name: 'Pattern', emoji: '🔁' },
  { type: 'fx', name: 'Live FX', emoji: '🌪️' }, { type: 'command', name: 'Command', emoji: '⚡' }, { type: 'none', name: 'Nothing', emoji: '💤' },
];
const MODES: { value: PadMode; label: string; text: string }[] = [
  { value: 'oneshot', label: 'Tap', text: 'Tap and it plays to the end.' }, { value: 'gate', label: 'Hold', text: 'Sounds only while you hold the pad.' },
  { value: 'toggle', label: 'Latch', text: 'Press to start, press again to stop.' }, { value: 'repeat', label: 'Repeat', text: 'Hold to repeat in time with the beat.' },
];
export const RATES: RepeatRate[] = ['1/4', '1/8', '1/8T', '1/16', '1/16T', '1/32'];
const QUALITIES: ChordQuality[] = ['maj', 'min', '7', 'maj7', 'min7', '5', 'sus2', 'sus4', 'add9', 'maj9', 'min9', '6', 'min6', 'dim', 'dim7', 'm7b5', 'aug'];
const EMOJI = [...'🥁👏🔔🎹🎸🎺🎻🎤🔊💥⚡🔥🌊🌙⭐🚀👾🤖👻🦆🐱🐶🐸🐮🦄🍕🍩🎉🎈❤️😂😱😎💩🤘👊'.matchAll(/\p{Emoji}️?/gu)].map((m) => m[0]);

const Section = ({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) => (
  <section className="sc-section"><header><h3>{title}</h3>{aside}</header>{children}</section>
);

/* ---------- pickers ---------- */
function Piano({ value, onPick, octave, setOctave }: { value: number; onPick: (n: number) => void; octave: number; setOctave: (o: number) => void }) {
  const key = useStore((s) => s.project.key), scale = useStore((s) => s.project.scale), lock = useStore((s) => s.settings.scaleLock);
  const base = (octave + 1) * 12;
  const whites = [0, 2, 4, 5, 7, 9, 11, 12];
  const blacks: [number, number][] = [[1, 1], [3, 2], [6, 4], [8, 5], [10, 6]]; // semitone, white key to its right
  const one = (n: number, cls: string, left?: number) => {
    const fits = inScale(n, key, scale);
    return (
      <button type="button" key={n} className={cls + (fits ? ' fits' : '')} disabled={(lock && !fits) || n > 127} aria-pressed={n === value} aria-label={noteName(n) + (fits ? ', in key' : '')}
        style={left === undefined ? undefined : { left: left + '%' }} onClick={() => onPick(n)}><span>{noteName(n)}</span></button>
    );
  };
  return (
    <div className="sc-piano-wrap">
      <Button icon aria-label="Lower octave" disabled={octave <= 0} onClick={() => setOctave(octave - 1)}>−</Button>
      <div className="sc-piano">
        {whites.map((s) => one(base + s, 'white'))}
        {blacks.map(([s, i]) => one(base + s, 'black', (i / 8) * 100))}
      </div>
      <Button icon aria-label="Higher octave" disabled={octave >= 8} onClick={() => setOctave(octave + 1)}>+</Button>
    </div>
  );
}
function KeyLock() {
  const key = useStore((s) => s.project.key), scale = useStore((s) => s.project.scale), lock = useStore((s) => s.settings.scaleLock);
  return <label className="sc-check"><input type="checkbox" checked={lock} onChange={(e) => getState().setSettings({ scaleLock: e.target.checked })} /> Only notes in {NOTE_NAMES[key]} {SCALES[scale].name}</label>;
}

function NoteEditor({ pad, action }: { pad: number; action: Extract<PadAction, { type: 'note' }> }) {
  const [octave, setOctave] = useState(Math.floor(action.note / 12) - 1);
  useEffect(() => setOctave(Math.floor(action.note / 12) - 1), [pad]);
  const put = (note: number) => { const a = { ...action, note }; getState().editPad(pad, { action: a }); previewAction(a); };
  return (
    <>
      <Section title={'Note: ' + noteName(action.note)} aside={<KeyLock />}><Piano value={action.note} onPick={put} octave={octave} setOctave={setOctave} /></Section>
      <Section title="Instrument"><SoundPicker melodic value={action.instrumentId} note={action.note} onPick={(id) => pick(pad, id)} /></Section>
    </>
  );
}
function ChordEditor({ pad, action }: { pad: number; action: Extract<PadAction, { type: 'chord' }> }) {
  const key = useStore((s) => s.project.key), scale = useStore((s) => s.project.scale);
  const [octave, setOctave] = useState(Math.floor(action.root / 12) - 1);
  useEffect(() => setOctave(Math.floor(action.root / 12) - 1), [pad]);
  const put = (patch: Partial<typeof action>, sound = true) => { const a = { ...action, ...patch }; getState().editPad(pad, { action: a }, 'chord' + pad); if (sound) previewAction(a); };
  const size = CHORDS[action.quality].steps.length;
  return (
    <>
      <Section title={'Chord: ' + chordName(action.root, action.quality)}>
        <div className="sc-label">Fits your key ({NOTE_NAMES[key]} {SCALES[scale].name})</div>
        <div className="sc-wrap">
          {keyChords({ key, scale }, (octave + 1) * 12).map((c, i) => (
            <button type="button" className="sc-chip" key={i} aria-pressed={c.root === action.root && c.quality === action.quality} onClick={() => put({ root: c.root, quality: c.quality, inversion: 0 })}>{chordName(c.root, c.quality)}{c.roman && <small> {c.roman}</small>}</button>
          ))}
        </div>
        <div className="sc-label">Any root</div>
        <Piano value={action.root} onPick={(root) => put({ root })} octave={octave} setOctave={setOctave} />
        <KeyLock />
        <div className="sc-label">Flavour</div>
        <div className="sc-wrap">
          {QUALITIES.map((q) => <button type="button" className="sc-chip" key={q} aria-pressed={q === action.quality} onClick={() => put({ quality: q, inversion: 0 })}>{CHORDS[q].name}</button>)}
        </div>
        <div className="sc-two">
          <div><div className="sc-label">Order of notes</div><Segmented label="Inversion" value={Math.min(action.inversion ?? 0, size - 1)} options={Array.from({ length: Math.min(4, size) }, (_, i) => ({ value: i, label: i === 0 ? 'Root' : String(i) }))} onChange={(inversion) => put({ inversion })} /></div>
          <label className="sj-field"><span>Strum: {action.strumMs ? action.strumMs + ' ms' : 'off'}</span><input type="range" min={0} max={120} step={5} value={action.strumMs ?? 0} onChange={(e) => put({ strumMs: Number(e.target.value) }, false)} onPointerUp={() => previewAction(action)} /></label>
        </div>
      </Section>
      <Section title="Instrument"><SoundPicker melodic value={action.instrumentId} note={60} onPick={(id) => pick(pad, id)} /></Section>
    </>
  );
}
/** Assign from the picker; a custom name or picture goes, because it described the old sound. */
function pick(pad: number, id: string, note?: number) {
  const { action, patch } = actionFor(pad, id, note);
  getState().editPad(pad, { ...patch, action });
  remember(id);
}

export function CommandPicker({ value, onPick }: { value?: string; onPick: (c: (typeof COMMAND_IDS)[number]) => void }) {
  const groups = [...new Set(COMMAND_IDS.map((c) => COMMANDS[c].group))];
  return <>{groups.map((g) => (
    <div key={g}><div className="sc-label">{g}</div><div className="sc-tiles">
      {COMMAND_IDS.filter((c) => COMMANDS[c].group === g).map((c) => <button type="button" className="sc-tile" key={c} aria-pressed={c === value} onClick={() => onPick(c)}><span aria-hidden="true">{COMMANDS[c].emoji}</span>{COMMANDS[c].name}</button>)}
    </div></div>
  ))}</>;
}

/* ---------- pad ---------- */
function startAction(type: PadAction['type'], pad: number): { action: PadAction; mode: PadMode } {
  const { project, patternId } = getState();
  const cur = project.pads[pad].action;
  const melodic = cur.type === 'note' || cur.type === 'chord' ? cur.instrumentId : 'synth:electric-piano';
  switch (type) {
    case 'sound': return { action: { type, instrumentId: 'kit:808', note: 36 + (pad % 16) }, mode: 'oneshot' };
    case 'note': return { action: { type, instrumentId: melodic, note: cur.type === 'chord' ? cur.root : snapToScale(60 + project.key, project.key, project.scale) }, mode: 'gate' };
    case 'chord': { const c = keyChords(project)[0]; return { action: { type, instrumentId: melodic, root: cur.type === 'note' ? cur.note : c.root, quality: c.quality, strumMs: 0 }, mode: 'gate' }; }
    case 'pattern': return { action: { type, patternId }, mode: 'oneshot' };
    case 'fx': return { action: { type, fx: 'stutter' }, mode: 'gate' };
    case 'command': return { action: { type, command: 'play' }, mode: 'oneshot' };
    case 'none': return { action: { type }, mode: 'oneshot' };
  }
}

function PadInspector({ pad }: { pad: number }) {
  const cfg = useStore((s) => s.project.pads[pad]);
  const patterns = useStore((s) => s.project.patterns);
  const shown = describePad(cfg);
  const [swapping, setSwapping] = useState(false);
  const [emojis, setEmojis] = useState(false);
  useStore((s) => s.settings.themeId);
  useEffect(() => { setSwapping(false); setEmojis(false); }, [pad]);
  const put = (patch: Partial<PadConfig>, key?: string) => getState().editPad(pad, patch, key && key + pad);
  const a = cfg.action;
  const sounding = a.type === 'sound' || a.type === 'note' || a.type === 'chord';
  const knob = (label: string, k: 'volume' | 'pan' | 'pitch' | 'reverb' | 'delay', o: { min?: number; max?: number; reset: number; format?: (v: number) => string; bipolar?: boolean; round?: boolean }) =>
    <Knob label={label} value={cfg[k]} {...o} color={cfg.color} onChange={(v) => put({ [k]: o.round ? Math.round(v) : v }, k)} />;
  return (
    <>
      <div className="sc-head" style={{ ['--c' as string]: cfg.color }}>
        <button type="button" className="sc-swatch" aria-label="Choose a picture" aria-expanded={emojis} onClick={() => setEmojis(!emojis)}>{shown.emoji || '➕'}</button>
        <div className="sc-head-text">
          <div className="sj-dim">{padName(pad)}, bank {BANK_LETTERS[Math.floor(pad / 16)]}</div>
          <input className="sj-input" aria-label="Pad name" maxLength={24} value={cfg.label ?? ''} placeholder={describePad({ ...cfg, label: undefined }).label || 'Name this pad'} onChange={(e) => put({ label: e.target.value || undefined }, 'label')} />
        </div>
      </div>
      {emojis && (
        <div className="sc-emojis">
          <button type="button" className="wide" onClick={() => { put({ emoji: undefined }); setEmojis(false); }}>Automatic</button>
          {EMOJI.map((e) => <button type="button" key={e} aria-label={'Picture ' + e} aria-pressed={cfg.emoji === e} onClick={() => { put({ emoji: e }); setEmojis(false); }}>{e}</button>)}
          <input className="sj-input" aria-label="Any emoji" placeholder="Type any emoji" value={cfg.emoji ?? ''} onChange={(e) => put({ emoji: [...new Intl.Segmenter().segment(e.target.value)].at(-1)?.segment }, 'emoji')} />
        </div>
      )}
      <div className="sc-actions">
        <Button on={swapping} onClick={() => setSwapping(!swapping)}>Swap</Button>
        <Button onClick={() => { copyPad(pad); bus.emit('toast', { text: padName(pad) + ' copied. Select another pad and paste.' }); }}>Copy</Button>
        <Button onClick={() => (hasCopied() ? pastePad(pad) : bus.emit('toast', { text: 'Copy a pad first, then paste it here.' }))}>Paste</Button>
        <Button variant="danger" onClick={() => clearPad(pad)}>Clear</Button>
      </div>
      {swapping && (
        <div className="sc-swap"><div className="sc-label">Swap with which pad?</div><div className="sc-swap-grid">
          {[12, 13, 14, 15, 8, 9, 10, 11, 4, 5, 6, 7, 0, 1, 2, 3].map((i) => { const other = Math.floor(pad / 16) * 16 + i; return (
            <button type="button" key={i} disabled={other === pad} style={{ ['--c' as string]: getState().project.pads[other].color }} aria-label={'Swap with ' + padName(other)} onClick={() => { swapPads(pad, other); getState().set({ selection: { kind: 'pad', pad: other } }); setSwapping(false); }}>{i + 1}</button>
          ); })}
        </div></div>
      )}
      <Section title="What it does">
        <div className="sc-types" role="group" aria-label="What the pad does">
          {TYPES.map((t) => (
            <button type="button" key={t.type} className="sc-tile" aria-pressed={t.type === a.type}
              onClick={() => { if (t.type === a.type) return; const s = startAction(t.type, pad); put({ ...s, label: undefined, emoji: undefined, chokeGroup: 0 }); if (t.type === 'note' || t.type === 'chord') previewAction(s.action); }}>
              <span aria-hidden="true">{t.emoji}</span>{t.name}
            </button>
          ))}
        </div>
      </Section>
      {a.type === 'sound' && <Section title="Sound"><SoundPicker melodic={false} value={a.instrumentId} note={a.note} onPick={(id, n) => pick(pad, id, n)} /></Section>}
      {a.type === 'note' && <NoteEditor pad={pad} action={a} />}
      {a.type === 'chord' && <ChordEditor pad={pad} action={a} />}
      {a.type === 'pattern' && (
        <Section title="Start this pattern"><div className="sc-tiles">
          {patterns.map((p) => <button type="button" className="sc-tile" key={p.id} aria-pressed={p.id === a.patternId} onClick={() => put({ action: { type: 'pattern', patternId: p.id } })}><i style={{ background: p.color }} />{p.name}</button>)}
        </div><p className="sj-dim">Starts right away when stopped, or on the next bar while playing. Make more patterns in the Studio.</p></Section>
      )}
      {a.type === 'fx' && (
        <Section title="Live effect"><div className="sc-tiles">
          {FX_IDS.map((fx) => <button type="button" className="sc-tile" key={fx} aria-pressed={fx === a.fx} onClick={() => put({ action: { type: 'fx', fx }, color: FX_INFO[fx].color })}><span aria-hidden="true">{FX_INFO[fx].emoji}</span>{FX_INFO[fx].name}</button>)}
        </div><p className="sj-dim">{FX_INFO[a.fx].hint}. Works on everything that is playing.</p></Section>
      )}
      {a.type === 'command' && <Section title="Command"><CommandPicker value={a.command} onPick={(command) => put({ action: { type: 'command', command } })} /></Section>}

      {a.type === 'fx' && <Section title="Feel"><Segmented label="Pad mode" value={cfg.mode === 'toggle' ? 'toggle' : 'gate'} options={MODES.filter((m) => m.value === 'gate' || m.value === 'toggle')} onChange={(mode) => put({ mode })} /></Section>}
      {sounding && (
        <Section title="Feel">
          <Segmented label="Pad mode" value={cfg.mode} options={MODES} onChange={(mode) => put({ mode })} />
          <p className="sj-dim">{MODES.find((m) => m.value === cfg.mode)?.text}</p>
          <div className="sc-label">Repeat speed {cfg.mode !== 'repeat' && '(when Note Repeat is on)'}</div>
          <Segmented label="Repeat speed" value={cfg.repeatRate} options={RATES.map((r) => ({ value: r, label: r }))} onChange={(repeatRate) => put({ repeatRate })} />
        </Section>
      )}
      {sounding && (
        <Section title="Shape the sound">
          <div className="sc-knobs">
            {knob('Volume', 'volume', { max: 1.5, reset: 1, format: (v) => Math.round(v * 100) + '%' })}
            {knob('Pan', 'pan', { min: -1, max: 1, reset: 0, bipolar: true, format: (v) => (Math.abs(v) < 0.02 ? 'Centre' : (v < 0 ? 'L' : 'R') + Math.round(Math.abs(v) * 100)) })}
            {knob('Pitch', 'pitch', { min: -24, max: 24, reset: 0, bipolar: true, round: true, format: (v) => (v > 0 ? '+' : '') + Math.round(v) })}
            {knob('Reverb', 'reverb', { reset: 0 })}
            {knob('Echo', 'delay', { reset: 0 })}
          </div>
          <div className="sc-wrap">
            {a.type === 'sound' && <Button on={cfg.reverse} onClick={() => put({ reverse: !cfg.reverse })}>Backwards</Button>}
            <Button on={cfg.fixedVelocity} title="Ignore how hard the pad is hit" onClick={() => put({ fixedVelocity: !cfg.fixedVelocity })}>Always loud</Button>
            <label className="sc-inline">Cuts off group
              <select className="sj-input" value={cfg.chokeGroup} onChange={(e) => put({ chokeGroup: Number(e.target.value) })}><option value={0}>None</option>{[1, 2, 3, 4, 5, 6, 7, 8].map((g) => <option key={g} value={g}>{g}</option>)}</select>
            </label>
          </div>
          <p className="sj-dim">Pads in the same group silence each other, like an open and a closed hi-hat.</p>
        </Section>
      )}
      <Section title="Colour"><Swatches value={cfg.color} onPick={(color, key) => put({ color }, key)} colors={currentTheme().padPalette} /></Section>
    </>
  );
}

export function Swatches({ value, colors, onPick }: { value?: string; colors: string[]; onPick: (c: string, key?: string) => void }) {
  return (
    <div className="sc-colors">
      {[...new Set([...colors, ...BANK_COLORS])].map((c) => <button type="button" key={c} style={{ background: c }} aria-label={'Colour ' + c} aria-pressed={c === value} onClick={() => onPick(c)} />)}
      <label className="sc-custom" title="Pick any colour"><input type="color" aria-label="Any colour" value={value && /^#[0-9a-f]{6}$/i.test(value) ? value : '#9b5cff'} onChange={(e) => onPick(e.target.value, 'color')} />Any</label>
    </div>
  );
}

/* ---------- knobs, faders, buttons ---------- */
const PARAM_GROUPS: { name: string; test: (p: ParamId) => boolean }[] = [
  { name: 'Whole mix', test: (p) => p.startsWith('master.') }, { name: 'Selected track', test: (p) => p.startsWith('track.') },
  { name: 'Synth tone', test: (p) => p.startsWith('synth.') }, { name: 'Time and levels', test: (p) => !/^(master|track|synth)\./.test(p) },
];
const PLACES: Record<string, string> = { K1: 'Knob 1', K2: 'Knob 2', F1: 'Fader 1', F2: 'Fader 2', A: 'Button A', B: 'Button B', PLAY: 'Play button', REC: 'Record button' };
export const controlName = (id: ControlId) => PLACES[id.split(':')[0]];

function Pickup({ id }: { id: ControlId }) {
  const [, bump] = useState(0);
  useEffect(() => bus.on('control', (e) => { if (e.id === id) bump((n) => n + 1); }), [id]);
  const target = useStore((s) => s.project.controls[id]);
  const t = takeoverOf(id);
  if (!t?.waiting || target.type !== 'param') return null;
  const now = getParam(target.param, target.trackId), f = PARAMS[target.param].format;
  return <p className="sc-note" role="status">Turn it {t.hw < now ? 'up' : 'down'} to pick up the value: the hardware is at {f(t.hw)}, the app is at {f(now)}.</p>;
}

function ControlInspector({ id }: { id: ControlId }) {
  const target = useStore((s) => s.project.controls[id]);
  const tracks = useStore((s) => s.project.tracks);
  const [showCommands, setShowCommands] = useState(target.type === 'command');
  useEffect(() => setShowCommands(getState().project.controls[id].type === 'command'), [id]);
  const put = (t: typeof target) => getState().edit((p) => { p.controls[id] = t; });
  const button = isButton(id);
  const cc = midi.activeProfile()?.cc[id];
  const commands = button || showCommands;
  return (
    <>
      <div className="sc-head"><div className="sc-head-text"><h2>{controlName(id)}</h2><div className="sj-dim">{button ? 'Runs a command' : 'Bank ' + BANK_LETTERS[Number(id.slice(3))]}{cc !== undefined && ' · MIDI control ' + cc}</div></div></div>
      <Pickup id={id} />
      <div className="sc-actions">
        <Button onClick={() => put(defaultControls()[id])}>Back to standard</Button>
        <Button variant="danger" onClick={() => put({ type: 'none' })} disabled={target.type === 'none'}>Clear</Button>
      </div>
      {!button && <Segmented label="Kind of target" value={commands ? 'command' : 'param'} options={[{ value: 'param', label: 'Changes a level' }, { value: 'command', label: 'Runs a command' }]} onChange={(v) => setShowCommands(v === 'command')} />}
      {commands ? (
        <Section title="Command">{!button && <p className="sj-dim">Runs each time you push past the middle.</p>}<CommandPicker value={target.type === 'command' ? target.command : undefined} onPick={(command) => put({ type: 'command', command })} /></Section>
      ) : PARAM_GROUPS.map((g) => (
        <Section key={g.name} title={g.name}>
          <div className="sc-tiles">
            {PARAM_IDS.filter(g.test).map((p) => <button type="button" key={p} className="sc-tile" aria-pressed={target.type === 'param' && target.param === p} onClick={() => put({ type: 'param', param: p, ...(target.type === 'param' && p.startsWith('track.') && target.trackId ? { trackId: target.trackId } : {}) })}><span aria-hidden="true">{PARAMS[p].emoji}</span>{PARAMS[p].name}</button>)}
          </div>
          {g.name === 'Selected track' && target.type === 'param' && target.param.startsWith('track.') && (
            <label className="sc-inline">Track
              <select className="sj-input" value={target.trackId ?? ''} onChange={(e) => put({ type: 'param', param: target.param, ...(e.target.value ? { trackId: e.target.value } : {}) })}>
                <option value="">Whichever is selected</option>{tracks.map((t) => <option key={t.id} value={t.id}>{t.emoji} {t.name}</option>)}
              </select>
            </label>
          )}
        </Section>
      ))}
    </>
  );
}

export default function Inspector() {
  const selection = useStore((s) => s.selection);
  if (!selection) return (
    <div className="sj-empty sc-empty"><div aria-hidden="true">👆</div><h2>Pick something to program</h2><p>Tap a pad, knob, fader or button. With your Starrypad connected, just hit or move the real thing.</p></div>
  );
  return selection.kind === 'pad' ? <PadInspector key={selection.pad} pad={selection.pad} /> : <ControlInspector key={selection.id} id={selection.id} />;
}
