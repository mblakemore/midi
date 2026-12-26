import { test as base, expect, type Page } from '@playwright/test';

/** Simulated Starrypad. Installs navigator.requestMIDIAccess before the app loads and sends the real factory byte sequences. */
export async function installFakeMidi(page: Page, o: { connected?: boolean; name?: string } = {}) {
  await page.addInitScript(({ connected, name }) => {
    const inputs = new Map<string, unknown>(), outputs = new Map<string, unknown>();
    const access = Object.assign(new EventTarget(), { inputs, outputs, sysexEnabled: false, onstatechange: null as null | ((e: unknown) => void) });
    const make = (type: string) => Object.assign(new EventTarget(), {
      id: 'fake-' + type, name, manufacturer: 'Donner', type, state: 'connected', connection: 'open', onmidimessage: null as null | ((e: unknown) => void),
      open() { return Promise.resolve(this); }, close() { return Promise.resolve(this); }, send(d: number[]) { w.__fakeMidi.sent.push(Array.from(d)); },
    });
    const input = make('input'), output = make('output');
    const changed = () => { const e = Object.assign(new Event('statechange'), { port: input }); access.dispatchEvent(e); access.onstatechange?.(e); };
    const w = window as unknown as { __fakeMidi: { sent: number[][]; send(d: number[]): void; plug(): void; unplug(): void } };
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
