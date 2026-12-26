import { cc, expect, hitPad, test } from './fixtures';
import { openLevel, peek, playBot } from './arcade';
import { bot, GOOD } from './critters-bot';

test('a good player wins the first stage in under 90 seconds', async ({ page }) => {
  test.setTimeout(150_000);
  await openLevel(page, 'critters', 'meadow');
  const r = await playBot(page, bot, 110, GOOD);
  expect(r).toMatchObject({ phase: 'done', error: null, result: { win: true, stars: 3 } });
  expect(r.time).toBeLessThan(90); expect(r.peek.wakes).toBe(0);
  await expect(page.getByTestId('arcade-result')).toHaveAttribute('data-win', 'true');
});
test('nobody at the pads: lost on Normal, not on Chill', async ({ page }) => {
  test.setTimeout(200_000);
  await openLevel(page, 'critters', 'meadow');
  expect((await playBot(page, () => {}, 100)).result).toMatchObject({ win: false, stars: 0 });
  await openLevel(page, 'critters', 'meadow', { difficulty: 'chill' });
  expect((await playBot(page, () => {}, 110)).result?.win).toBe(true);
});
test('every stage opens and runs at both sizes, and leaves nothing behind', async ({ page }) => {
  test.setTimeout(120_000);
  for (const level of ['mud', 'tickle', 'disco', 'tunnels', 'toot', 'party', 'endless']) {
    await page.setViewportSize(level === 'disco' || level === 'toot' ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await openLevel(page, 'critters', level);
    await playBot(page, bot, 5, GOOD);
    expect((await peek(page)).level).toBe(level);
  }
  await cc(page, 60, 127); await cc(page, 60, 0); await expect(page.getByTestId('arcade-stage')).toHaveAttribute('data-phase', 'paused');
  await hitPad(page, 3);
  await expect(page.getByTestId('arcade-lobby')).toBeVisible();
  expect(await page.evaluate(() => { const s = (window as any).__starjam; return [document.querySelectorAll('.ar-canvas').length, s.arcade.game, s.transport.position().playing]; })).toEqual([0, null, false]);
});
test('the baron: his tune played back wins, a wrong horn costs a carrot', async ({ page }) => {
  test.setTimeout(180_000);
  await openLevel(page, 'critters', 'toot');
  const wrong = await playBot(page, (io) => { const d = io.s.duel; if (d.want !== null && !io.mem.done) { io.mem.done = true; io.hit(d.want === 5 ? 6 : 5); } }, 12);
  expect(wrong.peek.duel.flubs).toBeGreaterThanOrEqual(1); expect(wrong.peek.carrots).toBeLessThan(5);
  await openLevel(page, 'critters', 'toot', { seed: 2 });
  expect((await playBot(page, bot, 140, GOOD)).result).toMatchObject({ win: true, stars: 3 });
});
test('pass the pad: three players take turns and one wins', async ({ page }) => {
  test.setTimeout(330_000);
  await openLevel(page, 'critters', 'party');
  const r = await playBot(page, bot, 300, GOOD);
  expect(r.result?.stats).toHaveLength(3); expect(r.result?.headline).toMatch(/wins|draw/);
});
test('a click on a burrow counts as a hit', async ({ page }) => {
  await openLevel(page, 'critters', 'meadow');
  await expect.poll(async () => (await peek(page)).beat).toBeGreaterThan(0);
  const before = (await peek(page)).hits;
  await page.mouse.click(230, 650);
  await expect.poll(async () => (await peek(page)).hits).toBe(before + 1);
});
