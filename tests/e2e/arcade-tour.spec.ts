import { cc, expect, hitPad, test } from './fixtures';
import { openLevel, peek, playBot, type Io } from './arcade';

/** Reads the notes from peek() and hits them on time, turns K1 in the builds and holds B when asked. choice: 0 show, 1 rehearsal. */
const bot = (io: Io, choice: number) => {
  const s = io.s, m = io.mem; m.hit ??= {};
  const once = (id: string, fn: () => void) => { if (!m.hit[id]) { m.hit[id] = 1; fn(); } };
  if (s.mode === 'menu') { once('go', () => io.hit(choice)); return; }
  if (s.mode === 'rehearse') { if (s.waiting && io.time - (m.t ?? 0) > 0.2) { m.t = io.time; io.hit(s.need); } return; }
  if (s.mode !== 'show') return;
  for (const n of s.notes) if (io.beat >= n.beat - 0.03) once('n' + n.id, () => io.hit(n.pad, 100, 90));
  for (const c of s.cues) if (io.beat >= c.beat) once('c' + c.beat, () => io.hit(c.pad));
  for (const c of s.claps) if (io.beat >= c) once('k' + c, () => io.hit(5));
  if (s.build !== null) { m.k = (m.k ?? 0) + io.dt * 0.6; io.axis('K1', Math.abs((m.k % 2) - 1)); }
  if (s.hold) once('b' + s.done.holds, () => io.button('B', 1500));
  if (s.encore !== null && io.beat >= s.finale) once('end', () => io.hit(0));
};

test('a player who follows the notes wins Edinburgh with an encore', async ({ page }) => {
  test.setTimeout(170_000);
  // Without a graphics card a big window costs so many frames that the bot itself plays late.
  await page.setViewportSize({ width: 900, height: 600 });
  await openLevel(page, 'tour', 'edinburgh');
  const r = await playBot(page, bot, 130, 0);
  expect(r).toMatchObject({ error: null, phase: 'done', result: { win: true } });
  expect(r.time).toBeLessThan(90);
  expect(r.peek).toMatchObject({ encore: true, stopped: false });
  expect(r.peek.accuracy).toBeGreaterThan(0.6);
  await expect(page.getByTestId('arcade-result')).toBeVisible();
});

test('nobody at the pads: the crowd leaves and the show is lost', async ({ page }) => {
  test.setTimeout(150_000);
  await openLevel(page, 'tour', 'edinburgh');
  const r = await playBot(page, (io: Io) => { if (io.s.mode === 'menu' && !io.mem.go) { io.mem.go = 1; io.hit(0); } }, 110);
  expect(r).toMatchObject({ phase: 'done', result: { win: false, stars: 0 } });
});

test('rehearsal waits for the right pad, and B leads on stage', async ({ page }) => {
  test.setTimeout(120_000);
  await openLevel(page, 'tour', 'kyoto');
  await expect.poll(async () => (await peek(page)).mode).toBe('menu');
  await hitPad(page, 1);
  await expect.poll(async () => (await peek(page)).waiting, { timeout: 30_000 }).toBe(true);
  const { need, beat } = await peek(page);
  await hitPad(page, (need + 1) % 12);
  await page.waitForTimeout(900);
  expect(await peek(page)).toMatchObject({ need, beat, waiting: true });
  await playBot(page, bot, 12, 1);
  // Either further into the part, or already at the next step, which counts its beats from the start again.
  const s = await peek(page);
  expect(s.how === 'time' || s.beat > beat).toBe(true);
  await cc(page, 27, 127); await cc(page, 27, 0);
  await expect.poll(async () => (await peek(page)).mode).toBe('show');
});

test('every city opens at both sizes, pauses, and leaves nothing behind', async ({ page }) => {
  test.setTimeout(240_000);
  await page.addInitScript(() => {
    const w = window as any, get = HTMLCanvasElement.prototype.getContext as any; w.__gl = [];
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) { const c = get.call(this, kind, ...rest); /* only the game's own: the app's visualizer has one too */ if (c && kind.startsWith('webgl') && String(new Error().stack).includes('createStage3D') && !w.__gl.includes(c)) w.__gl.push(c); return c; } as any;
  });
  for (const [i, level] of ['edinburgh', 'kyoto', 'mexico', 'london', 'vienna', 'moscow', 'stlouis', 'paris'].entries()) {
    await page.setViewportSize(i % 2 ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await openLevel(page, 'tour', level);
    await playBot(page, bot, 4, 0);
    expect(await peek(page)).toMatchObject({ city: level, mode: 'show' });
  }
  await cc(page, 60, 127); await cc(page, 60, 0);
  await expect(page.getByTestId('arcade-stage')).toHaveAttribute('data-phase', 'paused');
  await hitPad(page, 3);
  await expect(page.getByTestId('arcade-lobby')).toBeVisible();
  const left = () => page.evaluate(() => { const w = window as any; return { open: w.__gl.filter((g: WebGLRenderingContext) => !g.isContextLost()).length, canvases: document.querySelectorAll('.ar-canvas').length, game: w.__starjam.arcade.game }; });
  await expect.poll(left).toEqual({ open: 0, canvases: 0, game: null });
});

test('the World Tour course opens in Learn and its lessons play', async ({ page }) => {
  await openLearn(page);
  for (const id of ['world-edinburgh', 'world-london', 'world-paris']) {
    await page.locator('[data-lesson="' + id + '"]').click();
    await page.getByTestId('start-practice').click();
    await expect(page.locator('.lr-player')).toHaveAttribute('data-phase', 'running', { timeout: 15_000 });
    await page.reload(); await page.getByTestId('start').click(); await page.getByTestId('tab-learn').first().click();
  }
});
async function openLearn(page: import('@playwright/test').Page) {
  await page.addInitScript(() => { if (!localStorage.getItem('starjam.settings.v1')) localStorage.setItem('starjam.settings.v1', JSON.stringify({ tourDone: true })); });
  await page.goto('/'); await page.getByTestId('start').click(); await page.getByTestId('tab-learn').first().click();
}
