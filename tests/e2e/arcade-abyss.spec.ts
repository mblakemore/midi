/** Abyss: the first dive is won by a bot through real MIDI, not by waiting, and nothing stays behind. */
import { expect, test } from './fixtures';
import { openLevel, peek, playBot, type Io } from './arcade';

test('a pilot who follows the echoes finds all three beacons', async ({ page }) => {
  test.setTimeout(320_000);
  await openLevel(page, 'abyss', 'reef');
  const r = await playBot(page, ({ s, time, mem, hit, axis }: Io) => {
    if (!s.nav || s.stopped) return;
    const { rel, f2 } = s.nav;
    axis('K1', Math.abs(rel) < 0.04 ? 0.5 : 0.5 + Math.sign(rel) * (0.07 + Math.min(0.42, Math.abs(rel) * 0.45))); axis('F1', Math.abs(rel) > 0.7 ? 0.08 : 1); axis('F2', f2);
    if (time > (mem.next ?? 0.5)) { mem.next = time + (s.scan ? 0.7 : 2.4); hit(s.scan ? 13 : 5); }
  }, 280);
  expect(r.error).toBeNull();
  expect(r.result, JSON.stringify(r.peek)).toMatchObject({ win: true });
  // Seconds of play, not of the wall clock: without a graphics card a busy machine draws this in slow motion.
  expect(r.time).toBeLessThan(90);
  await expect(page.getByTestId('arcade-result')).toBeVisible();
});

test('doing nothing finds nothing', async ({ page }) => {
  await openLevel(page, 'abyss', 'reef');
  const r = await playBot(page, () => {}, 12);
  expect(r.result).toBeNull(); expect(r.peek).toMatchObject({ found: 0, pings: 0 });
});

test('an echo comes back after twice the distance, and is written down', async ({ page }) => {
  await openLevel(page, 'abyss', 'reef');
  await expect.poll(async () => (await peek(page)).nav?.dist ?? 0).toBeGreaterThan(30);
  await playBot(page, ({ mem, hit }: Io) => { if (!mem.hit) { mem.hit = true; hit(1); } }, 0.3);
  await expect(page.locator('.ar-caption')).toContainText(/Beacon, .* m/, { timeout: 15_000 });
});

test('every dive opens and closes without leaving a canvas behind', async ({ page }) => {
  test.setTimeout(150_000);
  const lost: string[] = [];
  page.on('console', (m) => { if (/too many active webgl|context lost/i.test(m.text())) lost.push(m.text()); });
  for (const level of ['reef', 'kelp', 'wreck', 'whale', 'hadal']) {
    await openLevel(page, 'abyss', level);
    await expect.poll(async () => (await peek(page))?.dive).toBe(level);
    await expect(page.locator('.ar-canvas canvas')).toHaveCount(2);
  }
  await page.evaluate(() => { location.hash = 'arcade'; });
  await expect(page.getByTestId('arcade-stage')).toHaveCount(0);
  await expect(page.locator('.ar-canvas')).toHaveCount(0);
  expect(lost).toEqual([]);
});
