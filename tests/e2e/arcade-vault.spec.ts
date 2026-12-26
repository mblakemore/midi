import { expect, test } from './fixtures';
import { openLevel, peek, playBot } from './arcade';

const LEVELS = ['combination', 'lasers', 'guard', 'harp', 'bigone'];
/** Turns the dial slowly to each tumbler, waits out the guard, then sets it. */
const safecracker = (io: any) => {
  const { s, mem, time } = io; if (s.ending || time < 3 || s.danger || s.coming) return;
  mem.k ??= 0.5; const d = s.target / (s.notches - 1) - mem.k;
  if (Math.abs(d) < 0.004) { if (time > (mem.next ?? 0)) { mem.next = time + 0.8; io.hit(0); } return; }
  if (time > (mem.turn ?? 0)) { mem.turn = time + 0.03; mem.k += Math.sign(d) * Math.min(0.012, Math.abs(d)); io.axis('K1', mem.k); }
};

test('every room opens', async ({ page }) => {
  for (const level of LEVELS) {
    await openLevel(page, 'vault', level); await page.waitForTimeout(600);
    await expect(page.getByTestId('arcade-stage')).toHaveAttribute('data-phase', 'running');
    expect((await peek(page)).level).toBe(level);
  }
});

test('a careful hand opens the safe in under 90 seconds', async ({ page }) => {
  test.setTimeout(120_000);
  await openLevel(page, 'vault', 'combination', { seed: 3 });
  const r = await playBot(page, safecracker, 90);
  expect(r.error).toBeNull(); expect(r.result).toMatchObject({ win: true, stars: 3 }); expect(r.time).toBeLessThan(90);
});

test('the safe does not open by itself', async ({ page }) => {
  test.setTimeout(90_000);
  await openLevel(page, 'vault', 'combination', { seed: 4 });
  const r = await playBot(page, () => {}, 40);
  expect(r.result?.win ?? false).toBe(false); expect(r.peek.tumbler).toBe(0);
});

test('standing still in the laser hall gets you caught', async ({ page }) => {
  test.setTimeout(120_000);
  await openLevel(page, 'vault', 'lasers', { seed: 4 });
  expect((await playBot(page, () => {}, 100)).result).toMatchObject({ win: false, stars: 0 });
});

test('leaving a level cleans up', async ({ page }) => {
  await openLevel(page, 'vault', 'lasers');
  await expect.poll(() => page.evaluate(() => (window as any).__starjam.arcade.music.beat)).toBeGreaterThan(1);
  await page.evaluate(() => { const w = window as any; w.__left = w.__starjam.arcade; location.hash = 'arcade/vault'; });
  await expect(page.getByTestId('arcade-stage')).toHaveCount(0);
  const at = () => page.evaluate(() => { const h = (window as any).__left; return [h.time, h.game?.peek().step ?? null]; });
  const before = await at(); await page.waitForTimeout(500);
  expect(await at()).toEqual(before);
  await expect(page.locator('.ar-canvas')).toHaveCount(0);
});
