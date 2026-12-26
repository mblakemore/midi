import type { Page } from '@playwright/test';
import { expect, installFakeMidi, test } from './fixtures';
import type { AudioEngine } from '../../src/audio/engine';
import type { useStore } from '../../src/store';
import type { bus } from '../../src/bus';
import type { Transport } from '../../src/seq/transport';

interface App { store: typeof useStore; bus: typeof bus; engine: AudioEngine; transport: Transport }
declare global { interface Window { __starjam: App; __calls: { time: number; at: number; note: number; track?: string }[] } }

/** Factory Starrypad bytes on channel 10, handed to whichever input the app is listening to. */
async function hit(page: Page, pad: number, velocity: number) {
  const send = (data: number[]) => page.evaluate(async (d) => {
    const input = [...(await navigator.requestMIDIAccess()).inputs.values()][0];
    const e = Object.assign(new Event('midimessage'), { data: new Uint8Array(d) });
    input.dispatchEvent(e);
    (input.onmidimessage as ((e: Event) => void) | null)?.(e);
  }, data);
  await send([0x99, 36 + pad, velocity]);
  await page.waitForTimeout(60);
  await send([0x89, 36 + pad, 0]);
}

async function open(page: Page) {
  await installFakeMidi(page);
  await page.goto('/');
  await page.getByTestId('start').click();
  await page.waitForFunction(() => window.__starjam.engine.ready && window.__starjam.engine.ctx?.state === 'running');
  await page.evaluate(() => {
    const { engine, store } = window.__starjam, original = engine.trigger.bind(engine);
    window.__calls = [];
    engine.trigger = (o) => { if (o.time !== undefined) window.__calls.push({ time: o.time, at: engine.now(), note: o.note, track: o.trackId }); return original(o); };
    // Software-rendered visuals would dominate the timing measured here.
    store.getState().set({ view: 'studio' });
    store.getState().setSettings({ visual: 'off', countIn: 0, metronome: false, quantize: '1/16', overdub: true });
    store.getState().edit((p) => {
      p.bpm = 120; p.swing = 0; p.backing.id = null; p.tracks.forEach((t) => { t.mute = false; t.solo = false; });
      const drums = p.tracks.find((t) => t.kind === 'drum')!;
      p.patterns = [{ id: 'pa', name: 'A', bars: 1, color: '#fff', notes: { [drums.id]: [0, 96, 192, 288].map((t) => ({ id: 'a' + t, t, d: 24, n: 37, v: 1 })) } }, { id: 'pb', name: 'B', bars: 1, color: '#fff', notes: { [drums.id]: [0, 96, 192, 288].map((t) => ({ id: 'b' + t, t, d: 24, n: 38, v: 1 })) } }];
      p.song = [{ id: 's', patternId: 'pa', repeats: 1 }];
    });
    store.getState().set({ patternId: 'pa', songMode: false, trackId: store.getState().project.tracks.find((t) => t.kind === 'drum')!.id });
    return engine.preload(['kit:808']);
  });
}

test('the beat reaches the output evenly, even while the page is busy', async ({ page }) => {
  await open(page);
  const { onsets, calls } = await page.evaluate(async () => {
    const { engine, transport } = window.__starjam, ctx = engine.ctx!, rate = ctx.sampleRate;
    // Recorded on the audio thread, so blocking the page cannot distort the measurement.
    const code = "registerProcessor('tap', class extends AudioWorkletProcessor { process([i]) { if (i[0]) this.port.postMessage(i[0].slice()); return true; } })";
    await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    const tap = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 0 }), chunks: Float32Array[] = [];
    tap.port.onmessage = (e) => { chunks.push(e.data as Float32Array); };
    engine.analyser!.connect(tap);
    transport.play();
    // Block the main thread for 80 ms a few times a second, as a heavy screen would.
    const busy = setInterval(() => { const end = performance.now() + 80; while (performance.now() < end); }, 330);
    await new Promise((r) => setTimeout(r, 5300));
    clearInterval(busy);
    transport.stop();
    await new Promise((r) => setTimeout(r, 100));
    engine.analyser!.disconnect(tap);
    const all = new Float32Array(chunks.length * 128);
    chunks.forEach((c, i) => all.set(c, i * 128));
    const peak = all.reduce((m, x) => Math.max(m, Math.abs(x)), 0), found: number[] = [];
    for (let i = 0; i < all.length; i++) if (Math.abs(all[i]) > peak * 0.2 && (!found.length || i / rate - found[found.length - 1] > 0.25)) found.push(i / rate);
    return { onsets: found, calls: window.__calls };
  });
  expect(calls.length).toBeGreaterThanOrEqual(10);
  for (let i = 1; i < calls.length; i++) expect(calls[i].time - calls[i - 1].time).toBeCloseTo(0.5, 6);
  expect(Math.min(...calls.map((c) => c.time - c.at))).toBeGreaterThan(0);
  // Same sound every beat, so the distance between onsets is the true timing of the output.
  expect(onsets.length).toBeGreaterThanOrEqual(9);
  const gaps = onsets.slice(1).map((t, i) => t - onsets[i]);
  test.info().annotations.push({ type: 'timing', description: 'worst onset error ' + (Math.max(...gaps.map((g) => Math.abs(g - 0.5))) * 1000).toFixed(2) + ' ms, least look-ahead ' + (Math.min(...calls.map((c) => c.time - c.at)) * 1000).toFixed(0) + ' ms' });
  for (const g of gaps) expect(Math.abs(g - 0.5)).toBeLessThan(0.003);
});

test('steps arrive with the sound and position runs smoothly', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    const { engine, transport, bus } = window.__starjam, steps: { step: number; now: number; tick: number }[] = [], ticks: number[] = [];
    const off = bus.on('step', (e) => steps.push({ step: e.step, now: engine.now(), tick: transport.position().tick }));
    transport.play();
    await new Promise<void>((done) => { const t0 = performance.now(); const frame = () => { ticks.push(transport.position().tick); if (performance.now() - t0 < 1700) requestAnimationFrame(frame); else done(); }; requestAnimationFrame(frame); });
    off();
    const first = window.__calls[0].time, latency = engine.ctx!.outputLatency || 0;
    transport.stop();
    const stopped = transport.position();
    return { errors: steps.map((s, i) => s.now - latency - (first + i * 0.125)), order: steps.map((s) => s.step), drift: steps.map((s) => s.tick - s.step * 24), ticks, stopped, playing: window.__starjam.store.getState().playing };
  });
  expect(r.order.slice(0, 12)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  const median = (n: number[]) => n.map(Math.abs).sort((a, b) => a - b)[Math.floor(n.length / 2)];
  // The audio clock itself moves in blocks of up to 43 ms here, so this one is coarse.
  expect(median(r.errors)).toBeLessThan(0.06);
  // Playhead and step event agree to within 2 ticks (10 ms).
  expect(median(r.drift)).toBeLessThan(2);
  for (let i = 1; i < r.ticks.length; i++) expect(r.ticks[i]).toBeGreaterThanOrEqual(r.ticks[i - 1]);
  expect(r.stopped).toMatchObject({ playing: false, tick: 0 });
  expect(r.playing).toBe(false);
});

test('a pattern launched just before the bar starts on it', async ({ page }) => {
  await open(page);
  const calls = await page.evaluate(async () => {
    const { engine, transport } = window.__starjam;
    transport.play();
    const first = window.__calls[0].time;
    while (engine.now() < first + 1.94) await new Promise((r) => setTimeout(r, 4));
    const before = window.__calls.length;
    transport.launchPattern('pb');
    await new Promise((r) => setTimeout(r, 900));
    transport.stop();
    return window.__calls.slice(before).map((c) => ({ note: c.note, beat: (c.time - first) / 0.5 }));
  });
  expect(calls[0].note).toBe(38);
  expect(calls[0].beat).toBeCloseTo(4, 5);
  expect(calls.every((c) => c.note === 38)).toBe(true);
});

test('pads played on the controller are recorded, looped and undone as one take', async ({ page }) => {
  await open(page);
  const notes = () => page.evaluate(() => { const { store } = window.__starjam, s = store.getState(); return s.project.patterns[0].notes[s.trackId].filter((e) => e.n === 36); });
  await page.evaluate(() => { const { store, transport } = window.__starjam; store.getState().edit((p) => { p.tracks.find((t) => t.kind === 'drum')!.instrumentId = 'kit:808'; }); transport.toggleRecord(); });
  await page.waitForTimeout(400);
  await hit(page, 0, 110);
  await page.waitForTimeout(500);
  await hit(page, 0, 90);
  await expect.poll(async () => (await notes()).length).toBe(2);
  for (const e of await notes()) expect(e.t % 24).toBe(0);
  await page.waitForFunction(() => window.__calls.filter((c) => c.note === 36 && c.track !== undefined).length >= 2);
  await page.evaluate(() => { const { store, transport } = window.__starjam; transport.stop(); store.getState().undo(); });
  expect(await notes()).toHaveLength(0);
});
