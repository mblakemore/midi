import { test as base, expect, type Page } from '@playwright/test';

/** Simulated Starrypad. Installs navigator.requestMIDIAccess before the app loads and sends the real factory byte sequences. */
export async function installFakeMidi(page: Page, o: { connected?: boolean; name?: string } = {}) {
  await page.addInitScript(({ connected, name }) => {
    const inputs = new Map<string, unknown>(), outputs = new Map<string, unknown>();
    const access = Object.assign(new EventTarget(), { inputs, outputs, sysexEnabled: true, onstatechange: null as null | ((e: unknown) => void) });
    const make = (type: string) => Object.assign(new EventTarget(), {
      id: 'fake-' + type, name, manufacturer: 'Donner', type, state: 'connected', connection: 'open', onmidimessage: null as null | ((e: unknown) => void),
      open() { return Promise.resolve(this); }, close() { return Promise.resolve(this); }, send(d: number[]) { w.__fakeMidi.sent.push(Array.from(d)); w.__fakeMidi.sysex?.(Array.from(d)); },
    });
    const input = make('input'), output = make('output');
    const changed = () => { const e = Object.assign(new Event('statechange'), { port: input }); access.dispatchEvent(e); access.onstatechange?.(e); };
    const w = window as unknown as { __fakeMidi: { sent: number[][]; sysex?: (d: number[]) => void; send(d: number[]): void; plug(): void; unplug(): void } };
    w.__fakeMidi = {
      sent: [],
      send(d) { const e = Object.assign(new Event('midimessage'), { data: new Uint8Array(d) }); input.dispatchEvent(e); input.onmidimessage?.(e); },
      plug() { input.state = 'connected'; inputs.set(input.id, input); outputs.set(output.id, output); changed(); },
      unplug() { input.state = 'disconnected'; inputs.clear(); outputs.clear(); changed(); },
    };
    if (connected) { inputs.set(input.id, input); outputs.set(output.id, output); }
    Object.defineProperty(navigator, 'requestMIDIAccess', { configurable: true, value: async () => access });
  }, { connected: o.connected ?? true, name: o.name ?? 'STARRYPAD' });
}
export const send = (page: Page, ...msgs: number[][]) => page.evaluate((m) => { for (const d of m) (window as never as { __fakeMidi: { send(d: number[]): void } }).__fakeMidi.send(d); }, msgs);
/**
 * Gives the fake unit the stored setup of a real one, with the documented quirks: ignores the first request, ignores partial or
 * out-of-order writes, refuses colours above 7, never acknowledges, and restarts when SysEx arrives while it is sending.
 */
export const installFakeConfig = (page: Page, o: { odd?: boolean; silent?: boolean } = {}) => page.addInitScript(({ odd, silent }) => {
  const w = window as unknown as { __fakeMidi: { sysex?: (d: number[]) => void; send(d: number[]): void }; __unit: { blocks: number[][]; writes: number; restarts: number; touchDuringWrite: boolean } };
  const sizes = [12, 32, 32, 32, 32, 32, 32, 24, 24, 20, 20, 16, 16];
  const blocks = sizes.map((n, i) => Array.from({ length: n }, (_, j) => (i < 10 ? (i * 5 + j * 3) % 128 : 0)));
  blocks[10] = [...Array(8).fill(0x11), 0x77, 0x21, 0x12, 0x01, ...Array(8).fill(0)]; blocks[11].fill(0x22, 0, 8); blocks[12].fill(0x33, 0, 8);
  if (odd) blocks[4] = blocks[4].slice(0, 20);
  const unit = (w.__unit = { blocks, writes: 0, restarts: 0, touchDuringWrite: false });
  let asked = 0, incoming: number[][] = [], played = -1e9;
  const real = w.__fakeMidi.send.bind(w.__fakeMidi);
  w.__fakeMidi.send = (d) => { if (d[0] !== 0xf0) played = performance.now(); real(d); };
  const reply = (d: number[], ms: number) => setTimeout(() => real(d), ms);
  w.__fakeMidi.sysex = (d) => {
    if (d[0] !== 0xf0 || silent) return;
    if (performance.now() - played < 1000) { unit.restarts++; incoming = []; return; }
    if (d[3] === 5) { const [a, b] = [d[4], d[5]]; reply([0xf0, 0x43, 0x56, 6, Math.trunc(((a + 3) * a + 10) / (b + 1)) & 127, Math.trunc(((b + 5) * b + 7) / (a + 2)) & 127, 0xf7], 5); }
    if (d[3] === 3 && asked++ > 0) unit.blocks.forEach((b, i) => reply([0xf0, 0x43, 0x56, 2, 0, i + 1, ...b, 0xf7], 3 + i * 10));
    if (d[3] === 2) {
      incoming = d[5] === incoming.length + 1 ? [...incoming, d.slice(6, -1)] : [];
      if (unit.touchDuringWrite && incoming.length === 5) { unit.touchDuringWrite = false; w.__fakeMidi.send([0xd9, 20]); }
      const colours = incoming.length === 13 && [...incoming[10].slice(0, 8), ...incoming[10].slice(12), ...incoming[11], ...incoming[12]];
      if (colours && colours.every((v) => (v & 15) < 8 && v >> 4 < 8)) { unit.blocks = incoming; unit.writes++; incoming = []; }
    }
  };
}, { odd: o.odd ?? false, silent: o.silent ?? false });
/** pad is 0..47; channel 10 */
export const hitPad = async (page: Page, pad: number, vel = 100, holdMs = 40) => { await send(page, [0x99, 36 + pad, vel]); await page.waitForTimeout(holdMs); await send(page, [0x89, 36 + pad, 0]); };
export const cc = (page: Page, num: number, value: number) => send(page, [0xb0, num, value]);

export const test = base.extend<{ errors: string[] }>({
  errors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await use(errors);
    expect(errors, 'console errors').toEqual([]);
  }, { auto: true }],
});
export { expect };
