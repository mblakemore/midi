/** Works out why a controller is silent, from plain facts, so the answer can be shown in words. Pure. */
export interface PortReport {
  id: string; name: string; maker: string; state: string; connection: string;
  /** StarJam plays from this port (the probe listens to all of them). */
  used: boolean; virtual: boolean; error: string | null;
  notes: number; controls: number; clock: number; other: number; last: string;
}
export interface Facts {
  access: 'unsupported' | 'insecure' | 'idle' | 'pending' | 'denied' | 'ready';
  accessError: string | null;
  ports: PortReport[];
  /** Notes and controls that reached a pad, knob or button. */
  handled: number;
  channel: 'all' | number; offset: number; layout: string; audio: string; windows: boolean;
}
export interface Verdict { code: string; tone: 'good' | 'warn' | 'bad'; title: string; steps: string[] }

export const received = (p: PortReport): number => p.notes + p.controls;

export function diagnose(f: Facts): Verdict {
  const bad = (code: string, title: string, ...steps: string[]): Verdict => ({ code, tone: 'bad', title, steps });
  const warn = (code: string, title: string, ...steps: string[]): Verdict => ({ code, tone: 'warn', title, steps });
  if (f.access === 'insecure') return bad('D1', 'This address is not secure, so the browser hides MIDI', 'Open the https:// address instead, or use localhost.');
  if (f.access === 'unsupported') return bad('D2', 'This browser has no MIDI support', 'Use Chrome, Edge or Firefox on a computer.');
  if (f.access === 'denied') return bad('D3', 'The browser refused MIDI access', 'Click the icon at the left of the address bar and allow MIDI devices.', 'Then press Restart MIDI.');
  if (f.access !== 'ready') return warn('D4', 'MIDI has not been switched on yet', 'Press Restart MIDI and choose Allow.');
  const real = f.ports.filter((p) => !p.virtual && p.state !== 'disconnected');
  if (!real.length) return bad('D5', 'The browser sees no controller', 'Try another USB cable. Some only charge.', 'Plug straight into the computer, not through a hub.', 'Quit the browser completely and open it again.');
  const failed = real.filter((p) => p.error);
  const heard = real.filter((p) => received(p) > 0), usedHeard = heard.filter((p) => p.used);
  if (!heard.length) {
    const others = [
      'Close everything else that may use it: STARRYPAD Editor, music software, other StarJam tabs.' + (f.windows ? ' On Windows usually only one program can use it at a time.' : ''),
      'Quit the browser completely, unplug the Starrypad, plug it back in, then open this page again.', 'Try another USB port and cable.',
    ];
    if (failed.length) return bad('D6', 'The browser could not open "' + failed[0].name + '"', ...others);
    if (real.some((p) => p.clock > 0)) return warn('D7', 'The device is talking, but only sending clock ticks', 'Hit a few pads now.', 'Still only ticks? Factory reset the unit in STARRYPAD Editor.');
    return warn('D8', 'Nothing received yet. Hit a few pads now', ...others);
  }
  if (!usedHeard.length) return bad('D9', 'Data arrives on "' + heard[0].name + '", but StarJam listens to another port', 'Press Restart MIDI.', 'If this stays, tell the developer code D9.');
  if (!f.handled) {
    if (f.channel !== 'all') return bad('D10', 'Data arrives, but StarJam only listens to channel ' + f.channel, 'Press Reset MIDI settings.');
    return bad('D11', 'Data arrives, but it does not match the layout', 'Press Reset MIDI settings, then hit pads again.', 'Still here? Use the Teach tab to match your pads.');
  }
  if (f.audio !== 'running') return warn('D12', 'The Starrypad works. The sound is not switched on', 'Press Test sound.');
  return { code: 'OK', tone: 'good', title: 'The Starrypad works', steps: ['Close this window and play. If you hear nothing, press Test sound and check the volume.'] };
}
