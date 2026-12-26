import { expect, test } from './fixtures';
import { openLevel, peek, playBot } from './arcade';

const LEVELS = ['spring', 'summer', 'autumn', 'winter', 'free'];
/** Plants what is missing, one tap at a time, as somebody with perfect ears would. */
const gardener = (io: any) => {
  const { s, mem, time } = io; if (s.solved) return;
  if (mem.puzzle !== s.puzzle) { mem.puzzle = s.puzzle; mem.next = time + 3; }
  if (time < mem.next) return; mem.next = time + 0.28;
  const row = s.parts[s.sel], i = row.target.findIndex((v: number, k: number) => v !== row.plots[k] && !row.given[k]);
  if (i < 0) io.button('A'); else io.hit(i);
};

test('every season and the free garden open', async ({ page }) => {
  for (const level of LEVELS) {
    await openLevel(page, 'garden', level); await page.waitForTimeout(600);
    await expect(page.getByTestId('arcade-stage')).toHaveAttribute('data-phase', 'running');
    expect((await peek(page)).season).toBe(level);
  }
});

test('a good ear finishes spring in under 90 seconds', async ({ page }) => {
  test.setTimeout(120_000);
  await openLevel(page, 'garden', 'spring', { seed: 3 });
  const r = await playBot(page, gardener, 90);
  expect(r.error).toBeNull(); expect(r.result).toMatchObject({ win: true, stars: 3 }); expect(r.time).toBeLessThan(90);
  await expect(page.getByRole('button', { name: 'Take it to the studio' })).toBeVisible();
});

test('melodies can be grown to the right height', async ({ page }) => {
  test.setTimeout(120_000);
  await openLevel(page, 'garden', 'autumn', { seed: 5 });
  expect((await playBot(page, gardener, 90)).result).toMatchObject({ win: true });
});

test('nothing grows by itself', async ({ page }) => {
  test.setTimeout(90_000);
  await openLevel(page, 'garden', 'spring', { seed: 4 });
  const r = await playBot(page, () => {}, 40);
  expect(r.phase).toBe('running'); expect(r.result).toBeNull(); expect(r.peek).toMatchObject({ puzzle: 0, solved: false });
});

test('holding B brings a firefly and costs a hint', async ({ page }) => {
  await openLevel(page, 'garden', 'spring', { seed: 4 });
  await playBot(page, (io: any) => { if (!io.mem.done && io.time > 1) { io.mem.done = true; io.button('B', 900); } }, 4);
  expect((await peek(page)).hints).toBe(1);
});

test('leaving a level cleans up', async ({ page }) => {
  await openLevel(page, 'garden', 'spring');
  await expect.poll(() => page.evaluate(() => (window as any).__starjam.arcade.music.beat)).toBeGreaterThan(1);
  await page.evaluate(() => { const w = window as any; w.__left = w.__starjam.arcade; location.hash = 'arcade/garden'; });
  await expect(page.getByTestId('arcade-stage')).toHaveCount(0);
  const at = () => page.evaluate(() => { const h = (window as any).__left; return [h.time, h.game?.peek().step ?? null]; });
  const before = await at(); await page.waitForTimeout(500);
  expect(await at()).toEqual(before);
  await expect(page.locator('.ar-canvas')).toHaveCount(0);
});
