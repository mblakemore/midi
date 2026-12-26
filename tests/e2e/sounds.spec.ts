import { build } from 'vite';
import { fileURLToPath } from 'node:url';
import { DRUM_PIECES, KITS, ONESHOTS, SYNTHS } from '../../src/sounds/catalog';
import { expect, test } from './fixtures';
import type { Page } from '@playwright/test';
import type * as SoundsModule from '../../src/sounds';

/**
 * Renders every catalogue sound in real Chromium and checks it by numbers.
 * The sound module is bundled on its own, so this needs no running app.
 */
interface Job { kind: 'kit' | 'fx' | 'mel'; id: string; note: number; velocity?: number; rate?: number; release?: number; stop?: number; seconds?: number }
interface Report {
  key: string; missing: boolean; duration: number; peak: number; finite: boolean; onsetMs: number; endDb: number;
  /** level in dB, spectral centroid and pitch over 12 equal slices */
  level: number[]; centroid: number[]; pitch: number[];
  cents: number; endTime: number; after: number; print: number[];
}

let bundle = '';
test.beforeAll(async () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const out = await build({
    configFile: false, logLevel: 'error', root,
    build: { write: false, lib: { entry: root + 'src/sounds/index.ts', name: 'Sounds', formats: ['iife'] } },
  });
  const first = (Array.isArray(out) ? out[0] : out) as { output: { code?: string }[] };
  bundle = first.output[0].code ?? '';
});
test.beforeEach(async ({ page }) => { await page.addScriptTag({ content: bundle }); });

const analyse = (page: Page, jobs: Job[]): Promise<Report[]> => page.evaluate(async (list) => {
  const S = (window as unknown as { Sounds: typeof SoundsModule }).Sounds;
  const N = 2048;
  const spectrum = (x: Float32Array, from: number, n: number): Float64Array => {
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = (x[from + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
    for (let i = 1, j = 0; i < n; i++) {
      let b = n >> 1;
      for (; j & b; b >>= 1) j ^= b;
      j ^= b;
      if (i < j) { [re[i], re[j]] = [re[j], re[i]]; }
    }
    for (let l = 2; l <= n; l <<= 1) for (let k = 0; k < l / 2; k++) {
      const c = Math.cos((-2 * Math.PI * k) / l), s = Math.sin((-2 * Math.PI * k) / l);
      for (let i = k; i < n; i += l) {
        const j = i + l / 2;
        const a = re[j] * c - im[j] * s, b = re[j] * s + im[j] * c;
        re[j] = re[i] - a; im[j] = im[i] - b; re[i] += a; im[i] += b;
      }
    }
    return new Float64Array(n / 2).map((_, i) => Math.hypot(re[i], im[i]));
  };
  /** YIN pitch estimate. */
  const pitchAt = (x: Float32Array, from: number, sr: number, lo: number, hi: number): number => {
    const tMax = Math.floor(sr / lo), tMin = Math.max(2, Math.floor(sr / hi)), w = Math.max(1024, tMax * 2);
    const d = new Float64Array(tMax + 2);
    let sum = 0, best = tMin;
    for (let t = 1; t <= tMax + 1; t++) {
      let q = 0;
      for (let i = 0; i < w; i++) { const v = (x[from + i] ?? 0) - (x[from + i + t] ?? 0); q += v * v; }
      sum += q;
      d[t] = sum ? (q * t) / sum : 1;
    }
    let found = false;
    for (let t = tMin; t <= tMax && !found; t++) if (d[t] < 0.15) { while (t < tMax && d[t + 1] < d[t]) t++; best = t; found = true; }
    if (!found) for (let t = tMin; t <= tMax; t++) if (d[t] < d[best]) best = t;
    const [a, b, c] = [d[best - 1], d[best], d[best + 1]];
    const o = (a - c) / (2 * (a - 2 * b + c) || 1);
    return sr / (best + (Math.abs(o) < 1 ? o : 0));
  };
  const db = (v: number): number => 20 * Math.log10(Math.max(v, 1e-6));
  const out: Report[] = [];
  for (const j of list) {
    const sr = j.rate ?? 48000;
    const key = j.id + (j.kind === 'fx' ? '' : ':' + j.note);
    const shot = j.kind === 'kit' ? S.getKitPiece(j.id, j.note) : j.kind === 'fx' ? S.getOneShot(j.id) : undefined;
    const synth = j.kind === 'mel' ? S.getMelodic(j.id) : undefined;
    const empty: Report = { key, missing: true, duration: 0, peak: 0, finite: false, onsetMs: 0, endDb: 0, level: [], centroid: [], pitch: [], cents: 0, endTime: 0, after: 0, print: [] };
    if (!shot && !synth) { out.push(empty); continue; }
    const duration = shot ? shot.duration : j.seconds ?? 2;
    const ctx = new OfflineAudioContext(2, Math.ceil((duration + 0.05) * sr), sr);
    let endTime = Infinity;
    if (shot) shot.render(ctx, ctx.destination, 0);
    else {
      const v = synth!.play(ctx, ctx.destination, { note: j.note, velocity: j.velocity ?? 1, time: 0 });
      if (j.stop !== undefined) v.stop(j.stop);
      else v.release(j.release ?? 1);
      endTime = v.endTime ?? Infinity;
    }
    const buf = await ctx.startRendering();
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    const x = L.map((v, i) => (v + R[i]) / 2);
    let peak = 0, finite = true;
    for (let i = 0; i < L.length; i++) { const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (!Number.isFinite(a)) finite = false; peak = Math.max(peak, a); }
    const loudest = (from: number): number => { let p = 0; for (let i = Math.max(0, Math.floor(from * sr)); i < L.length; i++) p = Math.max(p, Math.abs(L[i]), Math.abs(R[i])); return p; };
    const r: Report = { ...empty, missing: false, duration, peak, finite, onsetMs: (x.findIndex((v) => Math.abs(v) > peak * 0.1) / sr) * 1000, endDb: db(loudest(duration - 0.0005)), endTime, after: Number.isFinite(endTime) ? loudest(endTime + 2 / sr) : 0 };
    for (let k = 0; k < 12; k++) {
      const a = Math.floor((k * duration * sr) / 12), b = Math.floor(((k + 1) * duration * sr) / 12);
      let q = 0;
      for (let i = a; i < b; i++) q += x[i] * x[i];
      const mid = Math.max(0, ((a + b) >> 1) - N / 2);
      const m = spectrum(x, mid, N);
      let num = 0, den = 1e-12;
      m.forEach((v, i) => { num += v * v * i * (sr / N); den += v * v; });
      r.level.push(db(Math.sqrt(q / (b - a))));
      r.centroid.push(num / den);
      r.pitch.push(j.kind === 'fx' ? pitchAt(x, mid, sr, 80, 2600) : 0);
    }
    // Fingerprint: twenty log bands at fixed moments after the hit.
    for (const at of [0, 0.03, 0.08, 0.18, 0.4, 0.9]) {
      const m = spectrum(x, Math.floor(at * sr), N);
      for (let b = 0; b < 20; b++) {
        const lo = 40 * 2 ** (b * 0.44);
        let q = 1e-9;
        for (let i = Math.max(1, Math.floor((lo * N) / sr)); i <= Math.min(N / 2 - 1, Math.ceil((lo * 1.357 * N) / sr)); i++) q += m[i] * m[i];
        r.print.push(10 * Math.log10(q));
      }
    }
    const top = Math.max(...r.print);
    r.print = r.print.map((v) => Math.max(v - top, -50));
    if (synth) {
      const f = 440 * 2 ** ((j.note - 69) / 12);
      const cents = (hz: number): number => 1200 * Math.log2(hz / f);
      if (/glockenspiel|tubular/.test(j.id)) {
        // Bars have inharmonic overtones that fool period detectors: measure the fundamental partial itself.
        const n = 65536;
        const m = spectrum(x, Math.floor(0.05 * sr), n);
        const c = Math.round((f * n) / sr);
        let p = c;
        for (let i = Math.floor(c * 0.96); i <= c * 1.04; i++) if (m[i] > m[p]) p = i;
        const o = (m[p - 1] - m[p + 1]) / (2 * (m[p - 1] - 2 * m[p] + m[p + 1]) || 1);
        r.cents = cents(((p + o) * sr) / n);
      } else {
        // Mean over two vibrato cycles.
        const marks = Array.from({ length: 12 }, (_, i) => 0.2 + i * 0.033);
        r.cents = marks.reduce((s, at) => s + cents(pitchAt(x, Math.floor(at * sr), sr, f / 1.35, f * 1.35)), 0) / marks.length;
      }
    }
    out.push(r);
  }
  return out;
}, jobs);

const distance = (a: Report, b: Report): number => Math.sqrt(a.print.reduce((s, v, i) => s + (v - b.print[i]) ** 2, 0) / a.print.length);
const faults = (rs: Report[], ok: (r: Report) => boolean, show: (r: Report) => unknown): string[] => rs.filter((r) => !ok(r)).map((r) => r.key + ' ' + String(show(r)));
const shots: Job[] = ONESHOTS.map((m) => ({ kind: 'fx', id: m.id, note: 60 }));
const pieces: Job[] = KITS.flatMap((k) => DRUM_PIECES.map((p): Job => ({ kind: 'kit', id: k.id, note: p.note })));

test('every one-shot and kit piece is audible, clean and ends on time', async ({ page }) => {
  const rs = await analyse(page, [...shots, ...pieces]);
  expect(rs).toHaveLength(ONESHOTS.length + KITS.length * 16);
  expect(faults(rs, (r) => !r.missing, () => 'missing')).toEqual([]);
  expect(faults(rs, (r) => r.finite, () => 'NaN')).toEqual([]);
  expect(faults(rs, (r) => r.peak >= 0.35 && r.peak <= 0.95, (r) => r.peak)).toEqual([]);
  expect(faults(rs, (r) => r.endDb < -50, (r) => r.endDb)).toEqual([]);
  const hits = rs.filter((r) => /^kit:.*:(36|38|40)$/.test(r.key));
  expect(hits).toHaveLength(30);
  expect(faults(hits, (r) => r.onsetMs <= 5, (r) => r.onsetMs)).toEqual([]);
});

test('sounds are distinct from each other', async ({ page }) => {
  const close = (rs: Report[], limit: number): string[] =>
    rs.flatMap((a, i) => rs.slice(i + 1).filter((b) => distance(a, b) < limit).map((b) => a.key + ' ~ ' + b.key + ' ' + distance(a, b).toFixed(1)));
  expect(close(await analyse(page, shots), 5)).toEqual([]);
  const kits = await analyse(page, pieces);
  // The same slot in two kits must not be the same sound, nor two slots of one kit.
  expect(DRUM_PIECES.flatMap((p) => close(kits.filter((r) => r.key.endsWith(':' + p.note)), 2.5))).toEqual([]);
  expect(KITS.flatMap((k) => close(kits.filter((r) => r.key.startsWith(k.id + ':')), 2.5))).toEqual([]);
  expect(close(await analyse(page, SYNTHS.map((m): Job => ({ kind: 'mel', id: m.id, note: 60 }))), 3.5)).toEqual([]);
});

test('renders repeat exactly and work at 44.1 kHz', async ({ page }) => {
  const some = [...shots.filter((_, i) => i % 6 === 0), ...pieces.filter((_, i) => i % 11 === 0)];
  const [a, b, c] = [await analyse(page, some), await analyse(page, some), await analyse(page, some.map((j) => ({ ...j, rate: 44100 })))];
  a.forEach((r, i) => expect(r.print).toEqual(b[i].print));
  expect(faults(c, (r) => r.finite && r.peak >= 0.35 && r.peak <= 0.95 && r.endDb < -50, (r) => r.peak)).toEqual([]);
});

test('sounds move the way the real thing does', async ({ page }) => {
  const names = ['slide-up', 'slide-down', 'sad-trombone', 'meow', 'wolf', 'riser', 'downlifter', 'power-up', 'power-down', 'cuckoo', 'doorbell', 'whip', 'gong', 'reverse-cymbal'];
  const [up, down, trombone, meow, wolf, riser, lifter, pUp, pDown, cuckoo, door, whip, gong, rev] = await analyse(page, names.map((n) => ({ kind: 'fx', id: 'fx:' + n, note: 60 })));
  expect(up.pitch[10] / up.pitch[0]).toBeGreaterThan(3);
  expect(down.pitch[1] / down.pitch[10]).toBeGreaterThan(4);
  expect(trombone.pitch[0]).toBeGreaterThan(trombone.pitch[4]);
  expect(trombone.pitch[4]).toBeGreaterThan(trombone.pitch[10]);
  expect(meow.pitch[3]).toBeGreaterThan(meow.pitch[0] * 1.2);
  expect(meow.pitch[3]).toBeGreaterThan(meow.pitch[10] * 1.4);
  expect(wolf.pitch[3]).toBeGreaterThan(wolf.pitch[0] * 1.6);
  expect(wolf.pitch[3]).toBeGreaterThan(wolf.pitch[8] * 1.1);
  expect(riser.centroid[11]).toBeGreaterThan(riser.centroid[1] * 6);
  expect(riser.level[10]).toBeGreaterThan(riser.level[1] + 9);
  expect(lifter.centroid[0]).toBeGreaterThan(lifter.centroid[9] * 6);
  expect(pUp.centroid[8]).toBeGreaterThan(pUp.centroid[0] * 4);
  expect(pDown.centroid[0]).toBeGreaterThan(pDown.centroid[8] * 5);
  expect(cuckoo.pitch[0] / cuckoo.pitch[3]).toBeCloseTo(2 ** (4 / 12), 1);
  expect(door.pitch[2] / door.pitch[5]).toBeCloseTo(2 ** (4 / 12), 1);
  expect(whip.level[4]).toBeGreaterThan(whip.level[0] + 20);
  expect(gong.level[6]).toBeGreaterThan(-36);
  expect(rev.level[11]).toBeGreaterThan(rev.level[3] + 15);
});

test('melodic instruments are in tune, level and velocity sensitive', async ({ page }) => {
  const rs = await analyse(page, SYNTHS.flatMap((m) => [36, 48, 60, 72].map((note): Job => ({ kind: 'mel', id: m.id, note }))));
  expect(faults(rs, (r) => !r.missing && r.finite, () => 'missing or NaN')).toEqual([]);
  expect(faults(rs, (r) => r.peak >= 0.2 && r.peak <= 0.4, (r) => r.peak)).toEqual([]);
  expect(faults(rs, (r) => Math.abs(r.cents) <= 15, (r) => r.cents)).toEqual([]);
  const soft = await analyse(page, SYNTHS.map((m) => ({ kind: 'mel', id: m.id, note: 60, velocity: 0.3 })));
  soft.forEach((r) => expect(r.peak, r.key).toBeLessThan(rs.find((x) => x.key === r.key)!.peak * 0.5));
});

test('voices end after release and stop promptly', async ({ page }) => {
  const ends = await analyse(page, SYNTHS.map((m) => ({ kind: 'mel', id: m.id, note: 60, release: 0.5, seconds: 13 })));
  expect(faults(ends, (r) => Number.isFinite(r.endTime) && r.endTime < 13 && r.after < 0.001, (r) => r.endTime + ' ' + r.after)).toEqual([]);
  const cut = await analyse(page, SYNTHS.map((m) => ({ kind: 'mel', id: m.id, note: 60, stop: 0.4 })));
  expect(faults(cut, (r) => r.endTime < 0.45 && r.after < 0.001, (r) => r.endTime + ' ' + r.after)).toEqual([]);
});

test('twenty-four voices render faster than real time', async ({ page }) => {
  const worst = await page.evaluate(async (ids) => {
    const S = (window as unknown as { Sounds: typeof SoundsModule }).Sounds;
    const times: [string, number][] = [];
    for (const id of ids) {
      const ctx = new OfflineAudioContext(2, 48000 * 2, 48000);
      for (let i = 0; i < 24; i++) S.getMelodic(id)!.play(ctx, ctx.destination, { note: 40 + i * 2, velocity: 0.8, time: i * 0.01 }).release(1.9);
      const t = performance.now();
      await ctx.startRendering();
      times.push([id, (performance.now() - t) / 2000]);
    }
    return times.sort((a, b) => b[1] - a[1])[0];
  }, SYNTHS.map((m) => m.id));
  test.info().annotations.push({ type: 'heaviest instrument, share of real time for 24 voices', description: worst.join(' ') });
  expect(worst[1], worst[0]).toBeLessThan(0.6);
});
