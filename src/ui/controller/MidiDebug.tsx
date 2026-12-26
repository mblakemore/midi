/** Big, plain answers for when the controller is silent. Listens to every port, not only the one StarJam plays from. */
import { useEffect, useRef, useState } from 'react';
import { engine } from '../../audio/engine';
import { bus, toast } from '../../bus';
import { diagnose, type Facts, type PortReport } from '../../midi/diagnose';
import { midi } from '../../midi/midi';
import { explain } from '../../midi/parse';
import { getState, useStore } from '../../store';
import { Button } from '../common';

type Counts = Pick<PortReport, 'notes' | 'controls' | 'clock' | 'other' | 'last'>;
const zero = (): Counts => ({ notes: 0, controls: 0, clock: 0, other: 0, last: '' });

function machine(): { text: string; windows: boolean } {
  const ua = navigator.userAgent;
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'Unknown system';
  const b = /(Edg|OPR|Firefox|Chrome|Version)\/(\d+)/.exec(ua.replace(/Chrome\/\S+(?=.*(Edg|OPR)\/)/, ''));
  const name = { Edg: 'Edge', OPR: 'Opera', Version: 'Safari' }[b?.[1] ?? ''] ?? b?.[1] ?? 'Browser';
  return { text: os + ', ' + name + ' ' + (b?.[2] ?? ''), windows: os === 'Windows' };
}

export default function MidiDebug() {
  const status = useStore((s) => s.midi), settings = useStore((s) => s.settings);
  const [, redraw] = useState(0);
  const counts = useRef(new Map<string, Counts>()), handled = useRef(0), log = useRef<{ id: number; port: string; text: string; hex: string }[]>([]), serial = useRef(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (getState().midi.state === 'idle') void midi.connect();
    const offs = [
      bus.on('pad:down', (e) => { if (e.source === 'midi') handled.current++; }),
      bus.on('control', (e) => { if (e.source === 'midi') handled.current++; }),
      midi.probe((data, port) => {
        const c = counts.current.get(port.id) ?? zero(), kind = data[0] & 0xf0;
        counts.current.set(port.id, c);
        if (data[0] >= 0xf8) { c.clock++; return; }
        if (kind === 0x80 || kind === 0x90) c.notes++; else if (kind === 0xb0) c.controls++; else c.other++;
        const said = explain(data); c.last = said.text;
        log.current = [{ id: serial.current++, port: port.name ?? 'MIDI', ...said }, ...log.current].slice(0, 12);
      }),
    ];
    const t = setInterval(() => redraw((n) => n + 1), 250);
    return () => { clearInterval(t); offs.forEach((f) => f()); };
  }, []);

  const info = midi.inspect(), pc = machine();
  const ports: PortReport[] = info.ports.map((p) => ({ ...p, ...(counts.current.get(p.id) ?? zero()) }));
  const facts: Facts = {
    access: !window.isSecureContext ? 'insecure' : status.state, accessError: info.error, ports, handled: handled.current, channel: settings.midiChannel, offset: settings.noteOffset,
    layout: midi.activeProfile()?.name ?? 'none', audio: engine.ctx?.state ?? 'off', windows: pc.windows,
  };
  const v = diagnose(facts);
  const clear = () => { counts.current.clear(); handled.current = 0; log.current = []; };
  const restart = async () => { setBusy(true); clear(); await midi.restart(); setBusy(false); };
  const reset = () => { getState().setSettings({ midiChannel: 'all', noteOffset: 0, deviceProfileId: 'auto', customProfiles: [] }); clear(); toast('MIDI settings are back to factory', 'success', { label: 'Undo', run: () => getState().setSettings({ midiChannel: settings.midiChannel, noteOffset: settings.noteOffset, deviceProfileId: settings.deviceProfileId, customProfiles: settings.customProfiles }) }); };
  const sound = async () => {
    try { await engine.init(); await engine.preload(['kit:808']); engine.trigger({ instrumentId: 'kit:808', note: 38, velocity: 1, trackId: 'preview' }); }
    catch (e) { toast('Sound could not start: ' + (e instanceof Error ? e.message : String(e)), 'error'); }
  };
  return (
    <div className="ms-debug">
      <div className={'ms-status ' + v.tone} role="status" data-testid="midi-verdict">
        <h3>{v.title}<code>{v.code}</code></h3>
        <ol>{v.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        <div className="sj-row"><Button variant="primary" disabled={busy} onClick={() => void restart()}>{busy ? 'Restarting…' : 'Restart MIDI'}</Button><Button onClick={() => void sound()}>Test sound</Button><Button onClick={reset}>Reset MIDI settings</Button></div>
      </div>
      <div className="ms-ports">
        {ports.map((p) => (
          <div key={p.id} className={p.notes + p.controls > 0 ? 'live' : ''}>
            <b>{p.name}</b><small>{[p.maker, p.used ? 'StarJam listens here' : p.virtual ? 'virtual, ignored' : 'not used', p.state, p.connection, p.error && 'error: ' + p.error].filter(Boolean).join(', ')}</small>
            <dl><div><dt>Pads</dt><dd>{p.notes}</dd></div><div><dt>Knobs</dt><dd>{p.controls}</dd></div><div><dt>Clock</dt><dd>{p.clock}</dd></div><div><dt>Other</dt><dd>{p.other}</dd></div></dl>
          </div>
        ))}
        {!ports.length && <p className="sj-dim">No MIDI inputs found.</p>}
      </div>
      <div className="ms-log ms-short">{log.current.length ? <ol>{log.current.map((l) => <li key={l.id}><b>{l.port}</b><span>{l.text}</span><code>{l.hex}</code></li>)}</ol> : <p className="sj-empty">Messages show up here as they arrive.</p>}</div>
      <p className="sj-dim">{pc.text}. Reached StarJam: {facts.handled}. Channel: {facts.channel}. Shift: {facts.offset}. Layout: {facts.layout}. Sound: {facts.audio}.{info.error && ' MIDI error: ' + info.error + '.'} Version: {__BUILD__}.</p>
    </div>
  );
}
