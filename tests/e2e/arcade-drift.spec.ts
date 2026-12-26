import type { Page } from '@playwright/test';
import { cc, expect, hitPad, test } from './fixtures';
import { type Io, openLevel, peek, playBot } from './arcade';

/** Boosts on every beat, follows the free lane and answers bends and gaps. Runs inside the page, so it uses nothing from outside. */
const driver = (io: Io): void => {
  const { s, mem, beat: b } = io;
  if (s.over || b < s.start - 0.2) return;
  if (mem.at === undefined) mem.at = Math.ceil(b);
  if (b < mem.at) return;
  const k = Math.round(b), bend = s.bend, next = s.orbs.find((o: any) => o.beat > k + 0.4);
  if (s.ready) io.hit(12);
  else if (bend && k >= bend.from && k < bend.to && !s.drifting) io.hit(bend.dir < 0 ? 4 : 7);
  else if (s.jump !== null && Math.abs(s.jump - k) < 0.4) io.hit(5);
  else io.hit(next ? next.lane : (s.safe[1] ?? 9));
  mem.at = Math.floor(b) + 1;
};
/** Pause, leave, and make sure nothing plays on. */
const leave = async (page: Page) => {
  await cc(page, 60, 127); await cc(page, 60, 0); await expect(page.getByTestId('arcade-stage')).toHaveAttribute('data-phase', 'paused');
  await hitPad(page, 3); await expect(page.getByTestId('arcade-lobby')).toBeVisible();
  expect(await page.evaluate(() => { const s = (window as any).__starjam; return [s.arcade.game, s.transport.position().playing]; })).toEqual([null, false]);
};

test('a driver on the beat reaches the podium in under 90 seconds', async ({ page }) => {
  test.setTimeout(150_000);
  await openLevel(page, 'drift', 'harbor');
  const r = await playBot(page, driver, 120);
  expect(r).toMatchObject({ phase: 'done', error: null, result: { win: true } });
  expect(r.time).toBeLessThan(90); expect(r.peek.place).toBeLessThanOrEqual(3);
  await expect(page.getByTestId('arcade-result')).toHaveAttribute('data-win', 'true');
});
test('nobody at the wheel comes last', async ({ page }) => {
  test.setTimeout(150_000);
  await openLevel(page, 'drift', 'harbor');
  const r = await playBot(page, () => {}, 120);
  expect(r.result).toMatchObject({ win: false, stars: 0 }); expect(r.peek.place).toBe(4);
});
test('every track opens at both sizes and leaves nothing behind', async ({ page }) => {
  test.setTimeout(150_000);
  for (const level of ['harbor', 'market', 'canyon', 'sky', 'endless']) {
    await page.setViewportSize(level === 'market' || level === 'sky' ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await openLevel(page, 'drift', level); await playBot(page, driver, 7);
    expect(await peek(page)).toMatchObject({ over: null });
  }
  await leave(page);
});
