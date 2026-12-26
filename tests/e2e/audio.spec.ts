/**
 * Audio engine measurements in real Chromium. The modules are loaded straight from source through a private Vite server,
 * and instruments are replaced with known test signals, so results do not depend on the UI or on sound design.
 */
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, type ViteDevServer } from 'vite';
import type * as Dsp from '../../src/audio/dsp';
import type * as Defaults from '../../src/defaults';
import type * as Engine from '../../src/audio/engine';
import type * as Export from '../../src/audio/export';
import type { sources } from '../../src/audio/sources';
import type * as Store from '../../src/store';
import type { FxId, Project, Voice } from '../../src/types';
import { bus } from '../../src/bus';
import { expect, test } from './fixtures';

interface Lab {
  engine: Engine.AudioEngine; ex: typeof Export; sources: typeof sources; store: typeof Store.useStore; bus: typeof bus; defaults: typeof Defaults; dsp: typeof Dsp;
  counts: { melodic: number; stopped: number; renders: Record<string, number> };
  /** Peak, RMS and finiteness of part of a channel, in seconds. */
  stat(d: Float32Array, rate: number, from: number, to: number): { peak: number; rms: number; finite: boolean };
  /** Amplitude of one frequency. */
  tone(d: Float32Array, rate: number, from: number, to: number, hz: number): number;
  takeData(t: Export.Take | null): Promise<AudioBuffer>;
  song(notes: { track: string; t: number; d: number; n: number; v?: number }[], bars?: number): Project;
  wait(ms: number): Promise<void>;
}
declare global { interface Window { lab: Lab } }

const cacheDir = join(tmpdir(), 'starjam-audio-spec-' + process.pid);
let server: ViteDevServer, base = '';
test.beforeAll(async ({}, info) => {
  server = await createServer({
    root: process.cwd(), cacheDir, logLevel: 'error',
    server: { port: 5310 + info.parallelIndex, hmr: false, watch: null }, optimizeDeps: { include: ['zustand', 'immer', '@breezystack/lamejs', 'idb'], noDiscovery: true },
  });
  await server.listen();
  base = server.resolvedUrls!.local[0];
});
test.afterAll(async () => { await server?.close(); rmSync(cacheDir, { recursive: true, force: true }); });

test.beforeEach(async ({ page }) => {
  await page.route('**/lab.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>lab</title><button>go</button>' }));
  await page.goto(base + 'lab.html');
  await page.addScriptTag({ type: 'module', content: `
    import * as ex from '/src/audio/export.ts';
    import { engine } from '/src/audio/engine.ts';
    import { sources } from '/src/audio/sources.ts';
    import { useStore } from '/src/store.ts';
    import { bus } from '/src/bus.ts';
    import * as defaults from '/src/defaults.ts';
    import * as dsp from '/src/audio/dsp.ts';
    const counts = { melodic: 0, stopped: 0, renders: {} };
    // Steady 0.3 sine with a 20 ms release. Notes above 100 are frequencies in tens of hertz.
    sources.melodic = (id) => id.includes('missing') ? undefined : ({ play(ctx, out, o) {
      const osc = ctx.createOscillator(), g = ctx.createGain(), v = { endTime: undefined, release(t) { g.gain.setTargetAtTime(0, t, 0.004); osc.stop(t + 0.04); v.endTime = t + 0.04; }, stop(t) { osc.stop(t); v.endTime = t; } };
      counts.melodic++;
      osc.onended = () => { counts.stopped++; };
      osc.frequency.value = o.note > 100 ? o.note * 10 : 440 * 2 ** ((o.note - 69) / 12);
      g.gain.value = 0.3 * o.velocity; osc.connect(g).connect(out); osc.start(o.time);
      return v;
    } });
    const burst = (id, seconds, hz) => ({ duration: seconds, name: id, render(ctx, out, t) {
      counts.renders[id] = (counts.renders[id] ?? 0) + (ctx instanceof OfflineAudioContext ? 1 : 0);
      const osc = ctx.createOscillator(), g = ctx.createGain(); osc.frequency.value = hz; g.gain.setValueAtTime(0.8, t); g.gain.linearRampToValueAtTime(0, t + seconds);
      osc.connect(g).connect(out); osc.start(t); osc.stop(t + seconds);
    } });
    sources.oneShot = (id) => burst(id, id.includes('long') ? 3 : 0.4, 1000);
    sources.kitPiece = (id, note) => burst(id + note, note === 46 ? 1.5 : 0.25, note === 46 ? 3000 : 100);
    sources.sample = async (id) => id.includes('missing') ? null : { sampleRate: 22050, channels: [Float32Array.from({ length: 22050 }, (_, i) => (1 - i / 22050) * 0.5 * Math.sin(i * 2 * Math.PI * 500 / 22050))] };
    const cut = (d, rate, a, b) => d.subarray(Math.round(a * rate), Math.round(b * rate));
    window.lab = { engine, ex, sources, store: useStore, bus, defaults, dsp, counts,
      stat(d, rate, a, b) { let peak = 0, sum = 0, finite = true; const x = cut(d, rate, a, b); for (const v of x) { if (!Number.isFinite(v)) finite = false; peak = Math.max(peak, Math.abs(v)); sum += v * v; } return { peak, rms: Math.sqrt(sum / x.length), finite }; },
      tone(d, rate, a, b, hz) { const x = cut(d, rate, a, b); let re = 0, im = 0, w = 0; for (let i = 0; i < x.length; i++) { const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / x.length), p = 2 * Math.PI * hz * i / rate; re += x[i] * h * Math.cos(p); im += x[i] * h * Math.sin(p); w += h; } return 2 * Math.hypot(re, im) / w; },
      async takeData(t) { return engine.ctx.decodeAudioData(await t.blob.arrayBuffer()); },
      song(notes, bars = 1) {
        const p = defaults.createProject('Lab'); p.bpm = 120;
        for (const t of p.tracks) { t.reverb = 0; t.delay = 0; t.volume = 1; }
        p.patterns[0].bars = bars; p.master.volume = 1;
        notes.forEach((x, i) => (p.patterns[0].notes[x.track] ??= []).push({ id: 'n' + i, t: x.t, d: x.d, n: x.n, v: x.v ?? 1 }));
        return p;
      },
      wait: (ms) => new Promise((r) => setTimeout(r, ms)),
    };
  ` });
  await page.waitForFunction(() => !!window.lab, null, { timeout: 30_000 });
});

const LANES = { drums: 'trk_drums', bass: 'trk_bass', keys: 'trk_keys', lead: 'trk_lead' };

test('export: exact length, level, pan, mute and solo', async ({ page }) => {
  const r = await page.evaluate(async (L) => {
    const { lab } = window, progress: number[] = [];
    const p = lab.song([{ track: L.bass, t: 0, d: 384, n: 69 }, { track: L.lead, t: 0, d: 384, n: 100 }]);
    const render = async (change: (p: Project) => void, o: Partial<Export.RenderOptions> = {}) => {
      const q = structuredClone(p); change(q);
      const b = await lab.ex.renderProject(q, { mode: 'pattern', tailSeconds: 1, ...o });
      const [l, rt] = [b.getChannelData(0), b.getChannelData(1)], hz = 440 * 2 ** (31 / 12);
      return { duration: b.duration, bass: [lab.tone(l, 44100, 0.2, 1.8, 440), lab.tone(rt, 44100, 0.2, 1.8, 440)], lead: lab.tone(l, 44100, 0.2, 1.8, hz), third: lab.tone(l, 44100, 0.2, 1.8, 1320), end: lab.stat(l, 44100, 2.2, 3).peak, ...lab.stat(l, 44100, 0, 3) };
    };
    return {
      plain: await render(() => {}, { onProgress: (f) => progress.push(f) }), progress,
      loops: (await render(() => {}, { loops: 3, tailSeconds: 0 })).duration,
      mute: await render((q) => { q.tracks[1].mute = true; }),
      solo: await render((q) => { q.tracks[1].solo = true; }),
      right: await render((q) => { q.tracks[1].pan = 1; }),
      only: await render((q) => { q.tracks[1].mute = true; }, { soloTrackId: L.bass }),
      quiet: await render((q) => { q.master.volume = 0.5; }),
      normal: await render(() => {}, { normalize: true }),
      driven: await render((q) => { q.tracks[3].mute = true; q.master.drive = 1; }),
      crushed: await render((q) => { q.master.drive = 1; q.master.crush = 1; }),
      low: await render((q) => { q.master.filter = 0.2; }),
      high: await render((q) => { q.master.filter = 0.85; }),
    };
  }, LANES);
  expect(r.plain.duration).toBeCloseTo(3, 4);
  expect(r.loops).toBeCloseTo(6, 4);
  expect(r.plain.finite).toBe(true);
  expect(r.plain.bass[0]).toBeCloseTo(0.3 * 1.1, 2);
  expect(r.plain.bass[1]).toBeCloseTo(r.plain.bass[0], 4);
  expect(r.plain.end).toBeLessThan(1e-4);
  expect(r.mute.bass[0]).toBeLessThan(1e-4); expect(r.mute.lead).toBeGreaterThan(0.2);
  expect(r.solo.lead).toBeLessThan(1e-4); expect(r.solo.bass[0]).toBeGreaterThan(0.2);
  expect(r.right.bass[0]).toBeLessThan(1e-4); expect(r.right.bass[1] / r.plain.bass[1]).toBeCloseTo(Math.SQRT2, 2);
  expect(r.only.bass[0]).toBeGreaterThan(0.2); expect(r.only.lead).toBeLessThan(1e-4);
  expect(r.quiet.bass[0] / r.plain.bass[0]).toBeCloseTo(0.5, 2);
  expect(r.normal.peak).toBeCloseTo(0.98, 3);
  expect(r.solo.third).toBeLessThan(1e-4); expect(r.driven.third / r.driven.bass[0]).toBeGreaterThan(0.1);
  for (const x of [r.driven, r.crushed]) { expect(x.finite).toBe(true); expect(x.peak).toBeLessThanOrEqual(0.95); expect(x.rms).toBeGreaterThan(0.1); }
  expect(r.low.lead / r.low.bass[0]).toBeLessThan(0.1);
  expect(r.high.bass[0]).toBeLessThan(0.05);
  expect(r.progress.at(-1)).toBe(1);
  expect(r.progress.every((f, i) => i === 0 || f >= r.progress[i - 1])).toBe(true);
});

test('a very busy project stays under the ceiling, with and without worklets', async ({ page }) => {
  const r = await page.evaluate(async (L) => {
    const { lab } = window, notes: Parameters<Lab['song']>[0] = [];
    for (let s = 0; s < 32; s++) {
      for (const n of [36, 38, 46, 49]) notes.push({ track: L.drums, t: s * 24, d: 24, n });
      for (let k = 0; k < 6; k++) for (const track of [L.bass, L.keys, L.lead]) notes.push({ track, t: s * 24, d: 40, n: 40 + k * 5 });
    }
    const p = lab.song(notes, 2);
    for (const t of p.tracks) { t.reverb = 0.8; t.delay = 0.8; t.volume = 1.25; }
    p.master = { ...p.master, volume: 1.25, reverb: 1, delay: 1, delayFeedback: 0.9 };
    const go = async (q: Project) => { const at = performance.now(), b = await lab.ex.renderProject(q, { mode: 'pattern' }); return { ms: performance.now() - at, ...lab.stat(b.getChannelData(0), 44100, 0, b.duration) }; };
    const soft = lab.song([{ track: L.bass, t: 0, d: 384, n: 69 }]);
    const level = async () => lab.tone((await lab.ex.renderProject(soft, { mode: 'pattern' })).getChannelData(0), 44100, 0.3, 1.7, 440);
    const main = await go(p), mainLevel = await level();
    Object.defineProperty(window, 'AudioWorkletNode', { value: undefined, configurable: true });
    return { main, mainLevel, fallback: await go(p), fallbackLevel: await level() };
  }, LANES);
  for (const x of [r.main, r.fallback]) { expect(x.finite).toBe(true); expect(x.peak).toBeLessThanOrEqual(0.95); expect(x.peak).toBeGreaterThan(0.8); }
  expect(r.fallbackLevel / r.mainLevel).toBeCloseTo(1, 1);
});

test('stems add up to the mix, and rendering can be cancelled', async ({ page }) => {
  const r = await page.evaluate(async (L) => {
    const { lab } = window;
    const p = lab.song([{ track: L.drums, t: 0, d: 24, n: 36 }, { track: L.bass, t: 0, d: 200, n: 45, v: 0.6 }, { track: L.lead, t: 96, d: 96, n: 76, v: 0.6 }, { track: L.keys, t: 0, d: 96, n: 60 }]);
    p.master.volume = 0.5; p.tracks[2].mute = true; p.tracks[3].name = 'Bass'; p.tracks[1].reverb = 0.4; p.tracks[3].delay = 0.4;
    const o = { mode: 'pattern' as const, tailSeconds: 1 }, mix = await lab.ex.renderProject(p, o), stems = await lab.ex.renderStems(p, o);
    let worst = 0;
    const m = mix.getChannelData(0), parts = stems.map((s) => s.buffer.getChannelData(0));
    for (let i = 0; i < m.length; i++) worst = Math.max(worst, Math.abs(m[i] - parts.reduce((a, d) => a + d[i], 0)));
    let error = '';
    try { await lab.ex.renderProject(p, { ...o, onProgress: (f) => { if (f > 0.4) throw new Error('cancelled'); } }); } catch (e) { error = (e as Error).message; }
    return { names: stems.map((s) => s.name), lengths: stems.map((s) => s.buffer.length - mix.length), worst, peak: lab.stat(m, 44100, 0, 3).peak, error };
  }, LANES);
  expect(r.names).toEqual(['Drums', 'Bass', 'Bass 2']);
  expect(r.lengths).toEqual([0, 0, 0]);
  expect(r.worst).toBeLessThan(0.002);
  expect(r.error).toBe('cancelled');
});

test('WAV and MP3 files decode to the same sound', async ({ page }) => {
  const r = await page.evaluate(async (L) => {
    const { lab } = window, p = lab.song([{ track: L.bass, t: 0, d: 384, n: 69 }]), b = await lab.ex.renderProject(p, { mode: 'pattern', tailSeconds: 0.5 });
    const read = async (blob: Blob) => {
      const bytes = await blob.arrayBuffer(), v = new DataView(bytes.slice(0, 44));
      const d = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(bytes);
      return { type: blob.type, size: blob.size, bits: v.getUint16(34, true), duration: d.duration, tone: lab.tone(d.getChannelData(1), 44100, 0.3, 1.7, 440) };
    };
    const progress: number[] = [];
    return { source: lab.tone(b.getChannelData(1), 44100, 0.3, 1.7, 440), w16: await read(lab.ex.encodeWav(b)), w24: await read(lab.ex.encodeWav(b, 24)), mp3: await read(await lab.ex.encodeMp3(b, 192, (f) => progress.push(f))), progress };
  }, LANES);
  expect(r.w16).toMatchObject({ bits: 16, size: 44 + 2.5 * 44100 * 4, type: 'audio/wav' });
  expect(r.w24).toMatchObject({ bits: 24, size: 44 + 2.5 * 44100 * 6 });
  for (const f of [r.w16, r.w24]) { expect(f.duration).toBeCloseTo(2.5, 3); expect(f.tone).toBeCloseTo(r.source, 3); }
  expect(r.mp3.duration).toBeGreaterThan(2.45); expect(r.mp3.duration).toBeLessThan(2.65);
  expect(r.mp3.tone / r.source).toBeCloseTo(1, 1);
  expect(r.progress.at(-1)).toBe(1);
});

test('live voices: first hit, caching, choke, limit, cancel and panic', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { lab } = window, { engine, counts } = lab;
    const before = engine.trigger({ instrumentId: 'fx:x', note: 60, velocity: 1 }).id; // no-op before init
    await Promise.all([engine.init(), engine.init()]);
    const record = async (run: () => void | Promise<void>, ms: number) => {
      await lab.ex.masterRecorder.start(); const at = engine.now(); await run(); await lab.wait(ms);
      const take = await lab.ex.masterRecorder.stop(), b = await lab.takeData(take);
      return { d: b.getChannelData(0), rate: b.sampleRate, duration: take!.duration, at };
    };
    const hit = (id: string, o = {}) => engine.trigger({ instrumentId: id, note: 60, velocity: 1, ...o });
    const out: Record<string, unknown> = { before, audioReady: lab.store.getState().audioReady, state: engine.ctx!.state };

    const first = await record(() => { for (let i = 0; i < 5; i++) hit('fx:first', { gain: 0.2 }); }, 600);
    out.firstHit = lab.tone(first.d, first.rate, 0, 0.6, 1000); out.firstRenders = counts.renders['fx:first'];
    const pitched = await record(() => { hit('fx:pitched', { pitch: 12 }); }, 500);
    out.pitched = [lab.tone(pitched.d, pitched.rate, 0, 0.5, 2000), lab.tone(pitched.d, pitched.rate, 0, 0.5, 1000)];
    const sample = await record(() => { hit('sample:mine'); hit('sample:missing'); }, 900);
    out.sample = lab.tone(sample.d, sample.rate, 0, 0.9, 500);

    await engine.preload(['kit:808']);
    const open = async (choked: boolean) => { const x = await record(() => {
      hit('kit:808', { note: 46 }); if (choked) hit('kit:808', { note: 42, time: engine.now() + 0.2 });
    }, 800); return lab.tone(x.d, x.rate, 0.45, 0.75, 3000); };
    out.openHat = await open(false); engine.stopAll(); await lab.wait(100); out.chokedHat = await open(true); engine.stopAll(); await lab.wait(100);

    const seen: string[] = [], off = lab.bus.on('voice', (v) => seen.push(v.instrumentId + ':' + v.color));
    const cancelled = await record(() => { hit('synth:a', { note: 69, time: engine.now() + 0.25, duration: 0.3 }); engine.cancelScheduled(); hit('synth:b', { note: 81, time: engine.now() + 0.05, duration: 0.1, trackId: 'trk_bass' }); }, 700);
    off(); out.voices = seen; out.cancelledTone = lab.tone(cancelled.d, cancelled.rate, 0, 0.7, 440);

    const start = counts.melodic, stoppedAt = counts.stopped;
    for (let i = 0; i < 100; i++) hit('synth:a', { note: 40 + (i % 40), gain: 0.05 });
    await lab.wait(500);
    out.started = counts.melodic - start; out.stolen = counts.stopped - stoppedAt;
    out.beforePanic = engine.level('master');
    lab.store.getState().edit((p) => { p.tracks[3].reverb = 1; p.tracks[3].delay = 1; p.master.reverb = 1; p.master.delay = 1; p.master.delayFeedback = 0.9; });
    hit('synth:a', { trackId: 'trk_lead', note: 69 }); await lab.wait(600);
    const panic = await record(() => { engine.stopAll(); }, 500);
    out.afterPanic = lab.stat(panic.d, panic.rate, 0.25, 0.45).peak;
    out.leftover = counts.melodic - counts.stopped;
    out.missing = hit('synth:missing').id;
    const strip = hit('synth:a', { trackId: 'trk_keys', note: 69 }); await lab.wait(200);
    out.meter = [engine.level('trk_keys'), engine.level('pads')];
    strip.release(); await lab.wait(1500); out.meterAfter = engine.level('trk_keys');
    out.stream = engine.stream()!.getAudioTracks().length; out.fft = engine.analyser!.fftSize;
    return out;
  });
  expect(r).toMatchObject({ before: 0, audioReady: true, state: 'running', firstRenders: 1, started: 100, leftover: 0, missing: 0, stream: 1, voices: ['synth:b:#ff9f1c'] });
  expect(r.firstHit).toBeGreaterThan(0.05);
  expect((r.pitched as number[])[0]).toBeGreaterThan(10 * (r.pitched as number[])[1]);
  expect(r.sample).toBeGreaterThan(0.02);
  expect(r.openHat).toBeGreaterThan(0.1); expect(r.chokedHat).toBeLessThan((r.openHat as number) / 50);
  expect(r.cancelledTone).toBeLessThan(1e-3);
  expect(r.stolen).toBeGreaterThanOrEqual(36);
  expect(r.beforePanic).toBeGreaterThan(0.05); expect(r.afterPanic).toBeLessThan(1e-3);
  expect((r.meter as number[])[0]).toBeGreaterThan(0.1); expect((r.meter as number[])[1]).toBeLessThan(0.01);
  expect(r.meterAfter).toBeLessThan(0.001);
});

test('every live effect changes the sound and returns to clean', async ({ page }) => {
  test.setTimeout(120_000);
  const r = await page.evaluate(async () => {
    const { lab } = window, { engine } = lab, all: FxId[] = ['stutter', 'tapestop', 'filterdown', 'filterup', 'echoout', 'reverbwash', 'crush', 'gate', 'wobble'];
    await engine.init();
    const out: Record<string, { before: number; during: number; after: number; peak: number; finite: boolean; jump: number }> = {};
    lab.store.getState().edit((p) => { p.bpm = 120; });
    for (const fx of [...all, 'mashed' as const]) {
      const note = [220, 880, 3520].map((hz) => engine.trigger({ instrumentId: 'synth:a', note: hz === 3520 ? 352 : 69 + 12 * Math.log2(hz / 440), velocity: 0.6 }));
      await lab.wait(400);
      await lab.ex.masterRecorder.start();
      await lab.wait(500);
      const list = fx === 'mashed' ? all : [fx];
      for (const f of list) engine.fxDown(f);
      await lab.wait(1000);
      for (const f of list) engine.fxUp(f);
      const settle = list.includes('echoout') || list.includes('reverbwash') ? 5000 : 900;
      await lab.wait(settle + 500);
      const b = await lab.takeData(await lab.ex.masterRecorder.stop()), d = b.getChannelData(0), sr = b.sampleRate, end = b.duration;
      // Distance from the clean chord: energy left after removing its three partials, plus level change of each.
      const shape = (a: number, z: number) => { const s = lab.stat(d, sr, a, z), parts = [220, 880, 3520].map((hz) => lab.tone(d, sr, a, z, hz)); return { s, parts }; };
      const clean = shape(0.05, 0.4), diff = (a: number, z: number) => { const x = shape(a, z); return Math.max(...x.parts.map((v, i) => Math.abs(v / clean.parts[i] - 1)), Math.abs(x.s.rms / clean.s.rms - 1)); };
      let jump = 0; for (let i = 1; i < d.length; i++) jump = Math.max(jump, Math.abs(d[i] - d[i - 1]));
      out[fx] = { before: diff(0.1, 0.45), during: diff(0.9, 1.35), after: diff(end - 0.45, end - 0.05), jump, ...lab.stat(d, sr, 0, end) };
      for (const v of note) v.stop();
      await lab.wait(120);
    }
    return out;
  });
  for (const [fx, v] of Object.entries(r)) {
    expect(v.finite, fx).toBe(true); expect(v.peak, fx).toBeLessThanOrEqual(0.95);
    expect(v.during, fx + ' is audible').toBeGreaterThan(0.1);
    expect(v.after, fx + ' returns to clean').toBeLessThan(0.02);
  }
});

test('mixer moves and the live synth filter do not click', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { lab } = window, { engine } = lab, edit = lab.store.getState().edit;
    await engine.init();
    const v = engine.trigger({ instrumentId: 'synth:a', note: 69, velocity: 1, trackId: 'trk_bass' });
    await lab.wait(300);
    const capture = async (moves: (() => void)[]) => {
      await lab.ex.masterRecorder.start(); await lab.wait(150);
      for (const m of moves) { m(); await lab.wait(120); }
      const b = await lab.takeData(await lab.ex.masterRecorder.stop()), d = b.getChannelData(0);
      let bend = 0; for (let i = 2; i < d.length; i++) bend = Math.max(bend, Math.abs(d[i] - 2 * d[i - 1] + d[i - 2]));
      return { bend, end: lab.stat(d, b.sampleRate, b.duration - 0.1, b.duration).rms };
    };
    const still = await capture([() => {}]);
    const moved = await capture([
      () => edit((p) => { p.tracks[1].volume = 0.2; }), () => edit((p) => { p.tracks[1].volume = 1.2; }), () => edit((p) => { p.tracks[1].mute = true; }), () => edit((p) => { p.tracks[1].mute = false; }),
      () => edit((p) => { p.tracks[1].pan = -1; }), () => edit((p) => { p.tracks[1].pan = 0; p.master.volume = 0.3; }), () => edit((p) => { p.master.volume = 0.85; p.master.reverbSize = 0.9; p.bpm = 90; }),
    ]);
    const closed = await capture([() => engine.setLive('synth.cutoff', 0), () => {}, () => {}]);
    const open = await capture([() => engine.setLive('synth.cutoff', 1), () => {}, () => {}]);
    v.stop();
    return { still, moved, closed, open };
  });
  expect(r.moved.bend).toBeLessThan(0.02);
  expect(r.closed.end).toBeLessThan(r.still.end * 0.1);
  expect(r.open.end).toBeGreaterThan(r.still.end * 0.9);
});

test('microphone: records, frees the device, and explains a refusal', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { lab } = window, { micRecorder } = lab.ex, real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    let stream: MediaStream | null = null, asked: unknown;
    const swap = (f: (c?: MediaStreamConstraints) => Promise<MediaStream>) => Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: f, configurable: true });
    swap(async (c) => { asked = c; return (stream = await real(c)); });
    await micRecorder.start();
    let level = 0; for (let i = 0; i < 24; i++) { await lab.wait(60); level = Math.max(level, micRecorder.level()); }
    const active = micRecorder.active, b = await micRecorder.stop();
    const live = stream!.getTracks().map((t) => t.readyState);
    swap(async () => { throw new DOMException('no', 'NotAllowedError'); });
    let error = ''; try { await micRecorder.start(); } catch (e) { error = (e as Error).message; }
    const afterRefusal = micRecorder.active;
    swap(async (c) => { await lab.wait(300); return (stream = await real(c)); });
    const pending = micRecorder.start(); await lab.wait(50); const early = await micRecorder.stop(); await pending;
    return { level, active, duration: b!.duration, peak: lab.stat(b!.getChannelData(0), b!.sampleRate, 0, b!.duration).peak, live, asked, error, afterRefusal, early, late: [micRecorder.active, stream!.getTracks()[0].readyState] };
  });
  expect(r).toMatchObject({ active: true, live: ['ended'], afterRefusal: false, early: null, late: [false, 'ended'], asked: { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } } });
  expect(r.level).toBeGreaterThan(0.01); expect(r.peak).toBeGreaterThan(0.01);
  expect(r.duration).toBeGreaterThan(1.2); expect(r.duration).toBeLessThan(2.2);
  expect(r.error).toContain('microphone is blocked');
});
