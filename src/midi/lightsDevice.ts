/**
 * Reads and writes the colours stored in a real Starrypad.
 * The unit restarts when SysEx arrives while it is sending, ignores partial writes and never acknowledges,
 * so: wait for quiet, read everything, change only colour bytes, write everything, read back and compare.
 */
import { midi } from './midi';
import { handshake, handshakeReply, lightsOf, parseBlock, requestDump, sameDump, validDump, withLights, writeBlock, BLOCK_SIZES, type Lights, type PadConfigDump } from './padLights';

const BACKUP = 'starjam.starrypad.backup.v1';
const QUIET = 1500, GAP = 50;
export interface Backup { at: number; blocks: PadConfigDump }
type Say = (text: string) => void;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
class Touched extends Error {}

export function loadBackup(): Backup | null {
  try { const b = JSON.parse(localStorage.getItem(BACKUP) ?? 'null') as Backup | null; return b && typeof b.at === 'number' && validDump(b.blocks) ? b : null; } catch { return null; }
}
/** The first setup ever seen is the one worth keeping, so it is never overwritten. */
function keepBackup(blocks: PadConfigDump) {
  if (loadBackup()) return;
  try { localStorage.setItem(BACKUP, JSON.stringify({ at: Date.now(), blocks })); } catch { /* checked below */ }
  if (!loadBackup()) throw new Error('This browser would not store a backup of your Starrypad, so nothing was changed.');
}

let access: MIDIAccess | null = null;
let busy = false;

class Link {
  private heardAt = performance.now();
  private listeners = new Set<(d: number[]) => void>();
  private off: () => void;
  touched = false;
  constructor(private input: MIDIInput, private output: MIDIOutput, private say: Say) {
    const fn = (e: Event) => {
      const d = Array.from((e as MIDIMessageEvent).data ?? []);
      if (d[0] === 0xf0) this.listeners.forEach((l) => l(d));
      else if (d[0] < 0xf8) { this.heardAt = performance.now(); this.touched = true; }
    };
    input.addEventListener('midimessage', fn);
    this.off = () => input.removeEventListener('midimessage', fn);
  }
  close() { this.off(); }
  private send(d: number[]) {
    if (this.output.state === 'disconnected' || this.input.state === 'disconnected') throw new Error('The Starrypad was unplugged or restarted. Wait until it is back, then try again.');
    this.output.send(d);
  }
  async quiet() {
    const start = performance.now();
    for (;;) {
      const left = QUIET - (performance.now() - this.heardAt);
      if (left <= 0) { this.touched = false; return; }
      if (performance.now() - start > 20_000) throw new Error('The Starrypad keeps sending. Let go of every pad, knob and fader, then try again.');
      this.say('Hands off the Starrypad for a moment…');
      await sleep(Math.min(left, 200));
    }
  }
  private ask<T>(message: number[], ms: number, take: (d: number[]) => T | undefined): Promise<T | null> {
    return new Promise((resolve, reject) => {
      const done = (v: T | null) => { clearTimeout(timer); this.listeners.delete(on); resolve(v); };
      const on = (d: number[]) => { const v = take(d); if (v !== undefined) done(v); };
      const timer = setTimeout(() => done(null), ms);
      this.listeners.add(on);
      try { this.send(message); } catch (e) { clearTimeout(timer); this.listeners.delete(on); reject(e as Error); }
    });
  }
  async read(): Promise<PadConfigDump> {
    let heard = false;
    // It sometimes ignores the first request after a rest.
    for (let i = 0; i < 3; i++) {
      await this.quiet();
      this.say('Reading your Starrypad…');
      const got: number[][] = [];
      const all = await this.ask(requestDump(), 2000, (d) => {
        const b = parseBlock(d);
        if (!b) return undefined;
        heard = true; got[b.index] = b.data;
        return got.filter(Boolean).length === BLOCK_SIZES.length ? got : undefined;
      });
      if (all && validDump(all)) return all;
    }
    throw new Error(heard ? 'This Starrypad stores its setup in a way StarJam does not know, so nothing was changed. It may be another model or firmware.'
      : 'The Starrypad did not answer. Unplug it, plug it back in and try again. If that fails, connect once with the Donner editor, close it, and try again.');
  }
  async write(blocks: PadConfigDump) {
    await this.quiet();
    this.say('Sending colours. Hands off the Starrypad…');
    let ok = false;
    for (let i = 0; i < 2 && !ok; i++) {
      const a = Math.floor(Math.random() * 128), b = Math.floor(Math.random() * 128), want = handshakeReply(a, b).join();
      ok = !!(await this.ask(handshake(a, b), 600, (d) => (d.join() === want ? true : undefined)));
    }
    if (!ok) throw new Error('The Starrypad did not accept the connection, so nothing was changed. Replug it and try again.');
    for (const [i, data] of blocks.entries()) {
      if (this.touched) throw new Touched();
      this.send(writeBlock(i, data));
      await sleep(GAP);
    }
  }
  /** Writes until a read-back matches. Three tries, because an interrupted write may spoil the next one. */
  async put(blocks: PadConfigDump) {
    for (let i = 0; i < 3; i++) {
      try { await this.write(blocks); } catch (e) { if (!(e instanceof Touched)) throw e; }
      await sleep(300);
      const now = await this.read();
      if (sameDump(now, blocks)) return;
    }
    throw new Error('The Starrypad did not keep the new colours. Leave it untouched and try again. Your backup is safe.');
  }
}

async function withLink<T>(say: Say, job: (l: Link) => Promise<T>): Promise<T> {
  if (busy) throw new Error('Still busy with the last change.');
  busy = true;
  let link: Link | null = null;
  const unhush = midi.hush();
  try {
    if (typeof navigator.requestMIDIAccess !== 'function') throw new Error('This browser cannot talk to MIDI gear. Use Chrome or Edge on a computer.');
    say('Asking the browser for permission…');
    if (!access?.sysexEnabled) {
      try { access = await navigator.requestMIDIAccess({ sysex: true }); }
      catch { access = null; throw new Error('Changing the lights needs one more permission. Click the icon at the left of the address bar, allow MIDI devices, and try again.'); }
    }
    const pick = <P extends MIDIPort>(list: Iterable<P>): P | undefined => {
      const all = [...list].filter((p) => p.state !== 'disconnected' && /starry\s?pad/i.test(p.name ?? '') && !/proxy/i.test(p.name ?? ''));
      return all.find((p) => /^starrypad$/i.test(p.name ?? '')) ?? all[0];
    };
    const input = pick(access.inputs.values()), output = pick(access.outputs.values());
    if (!input || !output) throw new Error('No Starrypad found. Plug it in and try again.');
    if (/mini/i.test(input.name ?? '')) throw new Error('This looks like a Starrypad Mini, which works differently. StarJam can only change the lights of the original Starrypad.');
    try { await Promise.all([input.open(), output.open()]); } catch { throw new Error('The Starrypad is in use by another program. Close the Donner editor and music software, then try again.'); }
    link = new Link(input, output, say);
    return await job(link);
  } finally { link?.close(); unhush(); busy = false; }
}

export const readLights = (say: Say): Promise<Lights> => withLink(say, async (l) => { const c = await l.read(); keepBackup(c); return lightsOf(c); });
/** Resolves false when the unit already had these colours, so its memory was left alone. */
export const sendLights = (lights: Lights, say: Say): Promise<boolean> => withLink(say, async (l) => {
  const now = await l.read();
  keepBackup(now);
  const next = withLights(now, lights);
  if (sameDump(now, next)) return false;
  await l.put(next);
  return true;
});
/** Puts back everything the unit held when StarJam first met it, not only colours. */
export const restoreAll = (say: Say): Promise<void> => withLink(say, async (l) => {
  const b = loadBackup();
  if (!b) throw new Error('There is no backup yet.');
  if (!sameDump(await l.read(), b.blocks)) await l.put(b.blocks);
});
