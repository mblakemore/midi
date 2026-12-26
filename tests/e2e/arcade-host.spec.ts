import { cc, expect, hitPad, test } from './fixtures';
import { enterApp, openLevel, peek, playBot } from './arcade';
import { bot, GOOD } from './critters-bot';

const host = <T>(page: import('@playwright/test').Page, fn: (h: any) => T) => page.evaluate('(' + fn.toString() + ')(window.__starjam.arcade)') as Promise<T>;

test('the arcade is under Learn and a level opens from the cabinet', async ({ page }) => {
  await enterApp(page);
  const tabs = await page.locator('.shell-nav [data-testid^=tab-]').evaluateAll((e) => e.map((x) => x.getAttribute('data-testid')));
  expect(tabs.indexOf('tab-arcade')).toBe(tabs.indexOf('tab-learn') + 1);
  await page.getByTestId('tab-arcade').click();
  await expect(page.locator('[data-game]')).toHaveCount(10);
  await page.locator('[data-game=critters]').click();
  await page.locator('[data-level]').first().click();
  await expect(page.getByTestId('arcade-stage')).toHaveAttribute('data-phase', 'running');
});

test('controls belong to the game and the project is untouched', async ({ page }) => {
  await enterApp(page);
  const project = () => page.evaluate(() => JSON.stringify((window as any).__starjam.store.getState().project));
  const before = await project();
  await openLevel(page, 'critters', 'meadow');
  await cc(page, 28, 127); await cc(page, 20, 0); await cc(page, 26, 127); await cc(page, 26, 0);
  await expect.poll(() => host(page, (h) => h.axis('K1'))).toBeGreaterThan(0.95);
  await expect.poll(() => host(page, (h) => h.axis('F1'))).toBeLessThan(0.05);
  await hitPad(page, 3); await hitPad(page, 19); // any bank
  expect((await peek(page)).hits).toBe(2);
  expect(await project()).toBe(before);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('arcade-stage')).toHaveAttribute('data-phase', 'paused');
  expect(await page.evaluate(() => (window as any).__starjam.transport.position().playing)).toBe(false);
});

test('pause freezes time and music, resume continues at the same beat', async ({ page }) => {
  await openLevel(page, 'critters', 'meadow');
  await expect.poll(() => host(page, (h) => h.music.beat)).toBeGreaterThan(1);
  await cc(page, 60, 127); await cc(page, 60, 0);
  await expect(page.getByTestId('arcade-stage')).toHaveAttribute('data-phase', 'paused');
  const a = await host(page, (h) => [h.time, h.music.beat]);
  await page.waitForTimeout(700);
  expect(await host(page, (h) => [h.time, h.music.beat])).toEqual(a);
  await hitPad(page, 0); // Carry on
  await expect(page.getByTestId('arcade-stage')).toHaveAttribute('data-phase', 'running', { timeout: 5000 });
  const b = await host(page, (h) => h.music.beat);
  expect(b).toBeLessThan(a[1] + 1); expect(b).toBeGreaterThan(a[1] - 0.6);
  await page.evaluate(() => (window as any).__fakeMidi.unplug());
  await expect(page.getByText('The controller was unplugged')).toBeVisible();
});

test('record restarts, a win records stars and pads work the result card', async ({ page }) => {
  test.setTimeout(150_000);
  await openLevel(page, 'critters', 'meadow', { seed: 5 });
  await hitPad(page, 1);
  await cc(page, 62, 127); await expect(page.getByTestId('arcade-stage')).toHaveAttribute('data-phase', 'paused');
  await cc(page, 62, 0);
  await expect.poll(async () => (await peek(page))?.hits).toBe(0);
  await expect(page.getByTestId('arcade-stage')).toHaveAttribute('data-phase', 'running');
  const r = await playBot(page, bot, 100, GOOD);
  expect(r.result).toMatchObject({ win: true, stars: 3 });
  await expect(page.getByTestId('arcade-result')).toBeVisible();
  await page.waitForTimeout(1500);
  await hitPad(page, 3); // Arcade
  await expect(page.getByTestId('arcade-lobby')).toBeVisible();
  await expect(page.locator('[data-level=meadow]')).toContainText('★★★');
  await expect(page.locator('[data-level=mud]')).toBeEnabled();
  expect(await page.evaluate(() => { const l = (window as any).__starjam; return l.store.getState().view; })).toBe('arcade');
});
