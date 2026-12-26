/** Connect, check, teach and tune the hardware. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { bus, toast } from '../../bus';
import { BANK_COLORS, BUTTON_IDS, STARRYPAD_PROFILE, uid } from '../../defaults';
import { useLive } from '../../input/live';
import { applyCurve } from '../../input/perform';
import { midi } from '../../midi/midi';
import { decode, explain } from '../../midi/parse';
import { getState, useStore } from '../../store';
import type { BankIndex, ControlId, DeviceProfile, Settings } from '../../types';
import { Button, Dialog, Segmented } from '../common';
import { BANK_LETTERS } from './assign';
import { controlName } from './Inspector';
import MidiDebug from './MidiDebug';
import { setupTab, type SetupTab as Tab } from './setupTab';
import Starrypad from './Starrypad';
import './setup.css';

/* ---------- connect ---------- */
function Connect({ go }: { go: (t: Tab) => void }) {
  const status = useStore((s) => s.midi);
  const { state, deviceName, inputs } = status;
  const profile = midi.activeProfile();
  if (state === 'unsupported') return (
    <div className="ms-status bad"><h3>This browser cannot talk to MIDI gear</h3>
      <p>Open StarJam in <b>Chrome</b>, <b>Edge</b>, <b>Opera</b> or <b>Firefox</b> on a computer or Android device. Safari, and every browser on iPhone and iPad, leaves MIDI out.</p>
      <p>Everything else still works here: play the pads by touch, mouse or computer keyboard (Z to V is the bottom row).</p></div>
  );
  if (state === 'denied') return (
    <div className="ms-status bad"><h3>The browser said no to MIDI</h3>
      <ol><li>Click the icon at the left end of the address bar.</li><li>Find <b>MIDI devices</b> and choose <b>Allow</b>.</li><li>Come back and try again, or reload the page.</li></ol>
      <Button variant="primary" onClick={() => void midi.connect()}>Try again</Button></div>
  );
  if (state !== 'ready') return (
    <div className="ms-status"><h3>Plug in and say yes</h3>
      <ol><li>Connect your Starrypad with its USB cable and check that it lights up.</li><li>Press the button below. The browser asks whether StarJam may use MIDI devices: choose <b>Allow</b>.</li></ol>
      <Button variant="primary" disabled={state === 'pending'} onClick={() => void midi.connect()}>{state === 'pending' ? 'Waiting for your answer…' : 'Connect my Starrypad'}</Button></div>
  );
  if (!deviceName) return (
    <div className="ms-status warn"><h3>Allowed, but nothing is plugged in</h3>
      <ul><li>Plug the USB cable in firmly. It will be spotted straight away.</li><li>Some cables only charge. If the pads light up but nothing appears, try another cable.</li><li>Close other music apps. On Windows only one app at a time can use the device.</li></ul>
      <Button onClick={() => void midi.connect()}>Look again</Button></div>
  );
  const known = STARRYPAD_PROFILE.match.some((m) => deviceName.toLowerCase().includes(m));
  return (
    <div className="ms-status good"><h3>{known ? 'Your Starrypad is connected' : deviceName + ' is connected'}</h3>
      <p>{known ? 'Port "' + deviceName + '", using the ' + (profile?.builtin ? 'factory' : '"' + profile?.name + '"') + ' layout.'
        : profile?.builtin ? 'It is not a Starrypad, so StarJam is guessing with the common pad layout. If pads do not match, teach it.' : 'Using your layout "' + profile?.name + '".'}</p>
      {inputs.length > 1 && <p className="sj-dim">Also plugged in: {inputs.filter((i) => i.name !== deviceName).map((i) => i.name).join(', ')}</p>}
      <div className="sj-row"><Button variant="primary" onClick={() => go('test')}>Check that it works</Button><Button onClick={() => go('teach')}>Teach a different layout</Button><Button onClick={() => go('debug')}>Nothing happens? Debug</Button></div></div>
  );
}

const NeedsDevice = ({ children }: { children: ReactNode }) => {
  const ready = useStore((s) => s.midi.deviceName !== null);
  return ready ? <>{children}</> : <p className="sj-empty">Connect a controller first. The Connect tab shows how.</p>;
};

/* ---------- test ---------- */
const STEPS = [
  { title: 'Hit pad 1', text: 'It is the bottom left pad.' }, { title: 'Turn knob K1', text: 'The left one, top left corner.' }, { title: 'Press play', text: 'The button with the triangle.' },
];
function Test({ go }: { go: (t: Tab) => void }) {
  const [step, setStep] = useState(0);
  const [note, setNote] = useState('');
  const at = useRef(0); at.current = step;
  useEffect(() => {
    useLive.setState({ testing: true });
    let mapped = false;
    const pass = (n: number) => { if (at.current === n) { setNote(''); setStep(n + 1); } };
    const offs = [
      bus.on('midi:raw', (e) => {
        const m = e.direction === 'in' && decode(e.data);
        if (!m || m.type === 'off' || m.value === 0) return;
        mapped = false;
        setTimeout(() => { if (!mapped) setNote('I heard ' + (m.type === 'cc' ? 'control ' : 'note ') + m.num + ', which is not in the layout. If that was the right one, teach it to me.'); }, 0);
      }),
      bus.on('pad:down', (e) => {
        if (e.source !== 'midi') return;
        mapped = true;
        if (at.current !== 0) return;
        if (e.pad % 16 === 0) pass(0); else setNote('That was pad ' + ((e.pad % 16) + 1) + '. Pad 1 is at the bottom left. If you did hit pad 1, teach me your layout.');
      }),
      bus.on('control', (e) => {
        if (e.source !== 'midi') return;
        mapped = true;
        if (at.current === 1) { if (e.id.startsWith('K1')) pass(1); else setNote('That was ' + controlName(e.id) + '. Try the left knob.'); }
        if (at.current === 2 && e.value > 0) { if (e.id === 'PLAY') pass(2); else if (!e.id.includes(':')) setNote('That was ' + controlName(e.id) + '. Look for the triangle.'); }
      }),
    ];
    return () => { offs.forEach((f) => f()); useLive.setState({ testing: false }); };
  }, []);
  return (
    <div className="ms-test">
      <div>
        <ol className="ms-steps">
          {STEPS.map((s, i) => <li key={s.title} className={i < step ? 'done' : i === step ? 'now' : ''}><span aria-hidden="true">{i < step ? '✓' : i + 1}</span><div><b>{s.title}</b><small>{i < step ? 'Got it' : s.text}</small></div>{i === step && <Button variant="ghost" onClick={() => { setNote(''); setStep(i + 1); }}>Skip</Button>}</li>)}
        </ol>
        <p className="ms-note" role="status">{step >= STEPS.length ? 'All done. Try the other controls and watch them light up here.' : note || 'Waiting for you. Nothing makes a sound during the check.'}</p>
        <div className="sj-row">{step >= STEPS.length ? <Button variant="primary" onClick={() => getState().set({ dialog: null })}>Start playing</Button> : null}{step > 0 && <Button onClick={() => { setStep(0); setNote(''); }}>Start over</Button>}{note && <Button onClick={() => go('teach')}>Teach</Button>}</div>
      </div>
      <Starrypad mode="static" />
    </div>
  );
}

/* ---------- teach ---------- */
/** Change the active layout, making a personal copy first when it is the factory one. */
function editProfile(recipe: (p: DeviceProfile) => void) {
  const { settings, setSettings, midi: status } = getState();
  const base = midi.activeProfile() ?? STARRYPAD_PROFILE;
  const own = settings.customProfiles.some((p) => p.id === base.id);
  const next = structuredClone(base);
  if (!own) {
    const known = base.match.some((m) => status.deviceName?.toLowerCase().includes(m));
    Object.assign(next, { id: uid('dev'), name: 'My ' + (known ? 'Starrypad' : status.deviceName ?? 'controller'), builtin: false, match: known || !status.deviceName ? base.match : [status.deviceName] });
  }
  recipe(next);
  setSettings({ customProfiles: own ? settings.customProfiles.map((p) => (p.id === next.id ? next : p)) : [next, ...settings.customProfiles], deviceProfileId: own ? settings.deviceProfileId : 'auto' });
}
type Slot = { kind: 'pad'; pad: number } | { kind: 'control'; id: ControlId };
const slotKey = (s: Slot) => (s.kind === 'pad' ? 'p' + s.pad : s.id);

function Teach() {
  const profiles = useStore((s) => s.settings.customProfiles);
  const chosen = useStore((s) => s.settings.deviceProfileId);
  const offset = useStore((s) => s.settings.noteOffset);
  const profile = useMemo(() => midi.activeProfile() ?? STARRYPAD_PROFILE, [profiles, chosen]);
  const [bank, setBank] = useState<BankIndex>(0);
  const [queue, setQueue] = useState<Slot[]>([]);
  const current = queue[0];
  const used = useRef(new Set<string>());

  useEffect(() => {
    if (!current) return;
    const abort = new AbortController();
    void (async () => {
      for (;;) {
        const m = await midi.learnNext({ signal: abort.signal });
        if (!m) return;
        const key = m.kind + m.num;
        // The tail of the previous knob turn, or a button let go, is not an answer to this question.
        if (used.current.has(key) || (current.kind === 'control' && m.kind !== 'cc')) continue;
        used.current.add(key);
        editProfile((p) => {
          const num = m.kind === 'note' ? m.num + getState().settings.noteOffset : m.num;
          p.pads.forEach((x, i) => { if (x?.kind === m.kind && x.num === num) p.pads[i] = null; });
          if (m.kind === 'cc') for (const id of Object.keys(p.cc) as ControlId[]) if (p.cc[id] === num) delete p.cc[id];
          if (current.kind === 'pad') p.pads[current.pad] = { kind: m.kind, num }; else p.cc[current.id] = num;
        });
        setQueue((q) => q.slice(1));
        return;
      }
    })();
    return () => abort.abort();
  }, [current]);
  const start = (slots: Slot[]) => { used.current.clear(); setQueue(slots); };
  const pads = Array.from({ length: 16 }, (_, i): Slot => ({ kind: 'pad', pad: bank * 16 + i }));
  const ids: ControlId[] = [...(['K1', 'K2', 'F1', 'F2'] as const).map((c) => (c + ':' + bank) as ControlId), ...BUTTON_IDS];
  const name = (s: Slot) => (s.kind === 'pad' ? 'pad ' + ((s.pad % 16) + 1) : controlName(s.id).toLowerCase());
  const reset = () => {
    const old = getState().settings.customProfiles;
    getState().setSettings({ customProfiles: old.filter((p) => p.id !== profile.id), deviceProfileId: 'auto' });
    toast('Back to the factory layout', 'success', { label: 'Undo', run: () => getState().setSettings({ customProfiles: old }) });
  };
  const listening = current && slotKey(current);
  return (
    <>
      <p className="sj-dim">Using <b>{profile.name}</b>{offset !== 0 && ', shifted by ' + offset + ' semitones'}. Pick a control below, then hit the real one. Only needed if yours was reprogrammed or is not a Starrypad.</p>
      <div className="ms-listen" role="status">
        {current ? <><span className="ms-pulse" aria-hidden="true" /><b>Now {current.kind === 'pad' ? 'hit' : 'move or press'} {name(current)}</b>{queue.length > 1 && <span className="sj-dim">{queue.length - 1} more to go</span>}<span className="ms-gap" />{queue.length > 1 && <Button onClick={() => setQueue(queue.slice(1))}>Skip</Button>}<Button onClick={() => setQueue([])}>Stop</Button></>
          : <><Button variant="primary" onClick={() => start(pads)}>Teach all 16 pads</Button><Button onClick={() => start(ids.map((id) => ({ kind: 'control', id })))}>Teach knobs and buttons</Button><span className="ms-gap" />{!profile.builtin && <Button variant="danger" onClick={reset}>Factory layout</Button>}</>}
      </div>
      <Segmented label="Bank to teach" value={bank} options={BANK_LETTERS.map((l, i) => ({ value: i as BankIndex, label: 'Bank ' + l }))} onChange={(b) => { setQueue([]); setBank(b); }} />
      <div className="ms-map" style={{ ['--c' as string]: BANK_COLORS[bank] }}>
        <div className="ms-pads">
          {[12, 13, 14, 15, 8, 9, 10, 11, 4, 5, 6, 7, 0, 1, 2, 3].map((i) => { const s = pads[i], m = profile.pads[bank * 16 + i]; return (
            <button type="button" key={i} className={listening === slotKey(s) ? 'on' : ''} onClick={() => start([s])}><b>Pad {i + 1}</b><small>{m ? (m.kind === 'note' ? 'Note ' : 'CC ') + m.num : 'Not taught'}</small></button>
          ); })}
        </div>
        <div className="ms-ctls">
          {ids.map((id) => (
            <div key={id}><button type="button" className={listening === id ? 'on' : ''} onClick={() => start([{ kind: 'control', id }])}><b>{controlName(id)}</b><small>{profile.cc[id] === undefined ? 'Not taught' : 'CC ' + profile.cc[id]}</small></button>
              {id in profile.buttonMode && <select className="sj-input" aria-label={'How ' + controlName(id) + ' behaves'} value={profile.buttonMode[id as 'A']} onChange={(e) => editProfile((p) => { p.buttonMode[id as 'A'] = e.target.value as 'momentary' | 'toggle'; })}><option value="momentary">Press and release</option><option value="toggle">On, then off</option></select>}</div>
          ))}
        </div>
      </div>
      <p className="sj-dim">"On, then off" is for buttons that send one message per press. The factory Record button does that.</p>
    </>
  );
}

/* ---------- monitor ---------- */
interface Line { id: number; dir: 'in' | 'out'; text: string; hex: string }
function Monitor() {
  const [lines, setLines] = useState<Line[]>([]);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    let raf = 0, id = Date.now(), fresh: Line[] = [];
    const off = bus.on('midi:raw', (e) => {
      fresh = [{ id: id++, dir: e.direction, ...explain(e.data) }, ...fresh].slice(0, 60);
      raf ||= requestAnimationFrame(() => { raf = 0; const add = fresh; fresh = []; setLines((l) => [...add, ...l].slice(0, 60)); });
    });
    return () => { off(); cancelAnimationFrame(raf); };
  }, [paused]);
  return (
    <>
      <div className="sj-row"><p className="sj-dim ms-grow">Every message, newest first. Handy when something does not react.</p><Button on={paused} onClick={() => setPaused(!paused)}>Pause</Button><Button onClick={() => setLines([])}>Clear</Button></div>
      <div className="ms-log">{lines.length ? <ol>{lines.map((l) => <li key={l.id}><b>{l.dir === 'in' ? 'In' : 'Out'}</b><span>{l.text}</span><code>{l.hex}</code></li>)}</ol> : <p className="sj-empty">Touch something on the controller.</p>}</div>
    </>
  );
}

/* ---------- tune ---------- */
const CURVES: { value: Settings['velocityCurve']; label: string; text: string }[] = [
  { value: 'soft', label: 'Light touch', text: 'Gentle hits already sound loud.' }, { value: 'linear', label: 'Normal', text: 'What you hit is what you hear.' },
  { value: 'hard', label: 'Heavy hands', text: 'You need to hit hard for full volume.' }, { value: 'fixed', label: 'Always full', text: 'Every hit at full volume.' },
];
function CurveView({ curve }: { curve: Settings['velocityCurve'] }) {
  const dot = useRef<SVGCircleElement>(null);
  useEffect(() => bus.on('midi:raw', (e) => {
    const m = decode(e.data);
    if (e.direction !== 'in' || m?.type !== 'on' || !dot.current) return;
    const x = m.value / 127;
    dot.current.setAttribute('cx', String(x * 100)); dot.current.setAttribute('cy', String(60 - 56 * applyCurve(x, curve))); dot.current.style.opacity = '1';
  }), [curve]);
  const path = Array.from({ length: 41 }, (_, i) => (i ? 'L' : 'M') + i * 2.5 + ' ' + (60 - 56 * applyCurve(Math.max(0.001, i / 40), curve)).toFixed(1)).join('');
  return <svg className="ms-curve" viewBox="-3 0 106 63" role="img" aria-label="Velocity curve; a dot shows your last hit"><path d="M0 60H100M0 60V4" /><path className="line" d={path} /><circle ref={dot} r="3.4" /></svg>;
}
function Tune() {
  const s = useStore((x) => x.settings);
  const put = getState().setSettings;
  const check = (k: 'softTakeover' | 'followController' | 'ledEcho', title: string, text: ReactNode) => (
    <label className="ms-check"><input type="checkbox" checked={s[k]} onChange={(e) => put({ [k]: e.target.checked })} /><span><b>{title}</b><small>{text}</small></span></label>
  );
  return (
    <div className="ms-tune">
      <section><h3>How hard you hit</h3>
        <div className="ms-curve-row"><div><Segmented label="Velocity curve" value={s.velocityCurve} options={CURVES} onChange={(velocityCurve) => put({ velocityCurve })} /><p className="sj-dim">{CURVES.find((c) => c.value === s.velocityCurve)?.text} Hit a pad to see where it lands.</p></div><CurveView curve={s.velocityCurve} /></div>
      </section>
      <section><h3>Knobs and faders</h3>{check('softTakeover', 'Smooth pickup', 'A knob takes hold only when it reaches the value on screen, so nothing jumps.')}{check('followController', 'Follow the hardware', 'In the Controller view, touching a real pad or knob selects it.')}</section>
      <section><h3>Pads play the wrong thing?</h3>
        <p className="sj-dim">If the octave or transpose on the unit was changed, shift the notes back here.</p>
        <div className="sj-row ms-shift">
          <Button aria-label="Shift down one octave" onClick={() => put({ noteOffset: Math.max(-60, s.noteOffset - 12) })}>−12</Button><Button aria-label="Shift down one semitone" onClick={() => put({ noteOffset: Math.max(-60, s.noteOffset - 1) })}>−1</Button>
          <output>{s.noteOffset > 0 ? '+' : ''}{s.noteOffset}</output>
          <Button aria-label="Shift up one semitone" onClick={() => put({ noteOffset: Math.min(60, s.noteOffset + 1) })}>+1</Button><Button aria-label="Shift up one octave" onClick={() => put({ noteOffset: Math.min(60, s.noteOffset + 12) })}>+12</Button>
          {s.noteOffset !== 0 && <Button variant="ghost" onClick={() => put({ noteOffset: 0 })}>Reset</Button>}
        </div>
        <div className="ms-selects">
          <label className="sj-field"><span>Listen to channel</span><select className="sj-input" value={String(s.midiChannel)} onChange={(e) => put({ midiChannel: e.target.value === 'all' ? 'all' : Number(e.target.value) })}><option value="all">All channels</option>{Array.from({ length: 16 }, (_, i) => <option key={i} value={i + 1}>Channel {i + 1}</option>)}</select></label>
          <label className="sj-field"><span>Layout</span><select className="sj-input" value={s.deviceProfileId} onChange={(e) => put({ deviceProfileId: e.target.value })}><option value="auto">Automatic</option>{[STARRYPAD_PROFILE, ...s.customProfiles].map((p) => <option key={p.id} value={p.id}>{p.name}{p.builtin ? ' (factory)' : ''}</option>)}</select></label>
        </div>
      </section>
      <section><h3>Experimental</h3>{check('ledEcho', 'Send hits back to the pads', 'May light the real pads from the app. Nobody has documented whether the Starrypad listens, so it might do nothing. Turn it off if anything odd happens.')}</section>
    </div>
  );
}

export default function MidiSetupDialog() {
  const [tab, setTab] = useState<Tab>(setupTab.current);
  useEffect(() => { setupTab.current = 'connect'; }, []);
  return (
    <Dialog title="Controller setup" width={1000} onClose={() => getState().set({ dialog: null })}>
      <div className="ms">
        <div className="ms-tabs"><Segmented label="Setup section" value={tab} onChange={setTab} options={[{ value: 'connect', label: 'Connect' }, { value: 'test', label: 'Check' }, { value: 'teach', label: 'Teach' }, { value: 'tune', label: 'Tune' }, { value: 'monitor', label: 'Monitor' }, { value: 'debug', label: 'Debug' }]} /></div>
        {tab === 'connect' ? <Connect go={setTab} /> : tab === 'tune' ? <Tune /> : tab === 'debug' ? <MidiDebug /> : <NeedsDevice>{tab === 'test' ? <Test go={setTab} /> : tab === 'teach' ? <Teach /> : <Monitor />}</NeedsDevice>}
      </div>
    </Dialog>
  );
}
