import { cc, expect, hitPad, test } from './fixtures';
import { enterApp, openLevel } from './arcade';

type Page = import('@playwright/test').Page;
const project = (page: Page) => page.evaluate(() => JSON.stringify((window as any).__starjam.store.getState().project));
const live = (page: Page) => page.evaluate(() => document.querySelector('[data-on=true]')?.getAttribute('data-game'));
const hall = async (page: Page) => { await enterApp(page); await page.getByTestId('tab-arcade').click(); await expect(page.locator('[data-game]')).toHaveCount(10); await page.waitForTimeout(450); };
const finish = (page: Page, r: { win: boolean; stars: number; score: number }) => page.evaluate((x) => (window as any).__starjam.arcade.finish(x), r);
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('starjam.arcade.v1') ?? '{}'));

test('the hall works from the controller and leaves the project alone', async ({ page }) => {
  await hall(page);
  const before = await project(page), notes = await page.evaluate(() => (window as any).__starjam.transport.position().playing);
  expect(notes).toBe(false);
  await hitPad(page, 13); expect(await live(page)).toBe('drift');
  await cc(page, 28, 127); await expect.poll(() => live(page)).toBe('critters');
  await cc(page, 28, 0); await expect.poll(() => live(page)).toBe('starship');
  await cc(page, 20, 10); await cc(page, 9, 90); await cc(page, 27, 127); await cc(page, 27, 0);
  await hitPad(page, 5); expect(await live(page)).toBe('critters'); await expect(page.getByTestId('arcade-hub')).toBeVisible();
  await hitPad(page, 5); await expect(page.getByTestId('arcade-lobby')).toBeVisible();
  expect(await project(page)).toBe(before);
});
test('leaving the arcade gives the pads back', async ({ page }) => {
  await hall(page);
  await page.getByTestId('tab-play').click();
  await expect(page.getByTestId('arcade-hub')).toHaveCount(0);
  await expect(page.locator('.sp-pad').first()).not.toHaveText(/Open|Today/);
  await cc(page, 60, 127); await cc(page, 60, 0);
  await expect.poll(() => page.evaluate(() => (window as any).__starjam.transport.position().playing)).toBe(true);
});
test('today: the challenge starts with its own seed and pays once', async ({ page }) => {
  await hall(page);
  await page.getByTestId('arcade-today').click();
  await expect(page.getByTestId('arcade-stage')).toHaveAttribute('data-phase', 'running', { timeout: 30_000 });
  await finish(page, { win: true, stars: 1, score: 1234 });
  await expect(page.getByTestId('arcade-result')).toContainText('Today’s challenge');
  expect(Object.values((await saved(page)).daily)).toEqual([1234]);
});
test('a lobby works from the controller: choose, difficulty, try, play, back', async ({ page }) => {
  await hall(page); await page.locator('[data-game=critters]').click(); await page.waitForTimeout(450);
  const lobby = page.getByTestId('arcade-lobby');
  await expect(page.locator('[data-level=mud]')).toBeDisabled();
  await hitPad(page, 13); await hitPad(page, 13); await expect(lobby).toBeVisible(); // locked
  await hitPad(page, 1); await expect(page.getByRole('radio', { name: /Expert/ })).toBeChecked();
  await hitPad(page, 2); await expect(lobby).toHaveAttribute('data-trying', 'true');
  await hitPad(page, 0); await hitPad(page, 3); await expect(lobby).toBeVisible();
  await expect(lobby).toHaveAttribute('data-trying', 'false', { timeout: 8000 });
  await cc(page, 28, 100); await expect.poll(() => page.evaluate(() => (document.querySelector('.hub-device') as HTMLElement).style.getPropertyValue('--K1'))).toBe('0.787');
  await page.getByRole('switch', { name: /Open all levels/ }).click(); await expect(page.locator('[data-level=mud]')).toBeEnabled();
  await hitPad(page, 13); await hitPad(page, 13);
  await expect(page.getByTestId('arcade-stage')).toHaveAttribute('data-phase', 'running', { timeout: 30_000 });
  expect(await page.evaluate(() => { const h = (window as any).__starjam.arcade; return [h.level, h.difficulty]; })).toEqual(['mud', 'expert']);
  await cc(page, 60, 127); await cc(page, 60, 0); await hitPad(page, 3); await expect(lobby).toBeVisible();
  await page.waitForTimeout(450); await hitPad(page, 3); await expect(page.getByTestId('arcade-hub')).toBeVisible();
});
test('late hits never choose on the result card, and initials are written with the pads', async ({ page }) => {
  await openLevel(page, 'critters', 'meadow');
  await finish(page, { win: true, stars: 3, score: 4321 });
  const card = page.getByTestId('arcade-result');
  // A drum roll that runs well past the first 1.3 seconds, over the pads for Next, Again and Arcade.
  for (let i = 0; i < 24; i++) { await hitPad(page, [0, 1, 3][i % 3], 100, 30); await page.waitForTimeout(60); }
  await expect(card).toBeVisible(); await expect(card).toHaveAttribute('data-ready', 'false');
  await expect(card).toHaveAttribute('data-ready', 'true'); await expect(card).toContainText('Bucket Brigade is open');
  await hitPad(page, 2); await expect(card).toHaveAttribute('data-signing', 'true');
  await hitPad(page, 8); await hitPad(page, 14); await hitPad(page, 14); await hitPad(page, 14); await hitPad(page, 12); // M, I, A
  await expect(card.locator('input')).toHaveValue('MIA');
  await hitPad(page, 0); await hitPad(page, 0); await expect(card).toBeVisible(); await expect(card).toHaveAttribute('data-signing', 'false');
  expect((await saved(page)).levels['critters/meadow'].scores[0]).toMatchObject({ name: 'MIA', score: 4321 });
  await page.waitForTimeout(900); await hitPad(page, 0);
  await expect.poll(() => page.evaluate(() => (window as any).__starjam.arcade.level)).toBe('mud');
});
test('initials from the computer keyboard', async ({ page }) => {
  await openLevel(page, 'critters', 'meadow'); await finish(page, { win: true, stars: 1, score: 500 });
  const card = page.getByTestId('arcade-result'); await expect(card).toHaveAttribute('data-ready', 'true');
  await page.keyboard.press('c'); await expect(card.locator('input')).toBeFocused();
  await page.keyboard.type('zoe'); await expect(card.locator('input')).toHaveValue('ZOE');
  await page.keyboard.press('Enter'); await expect(card).toBeVisible(); await expect(card).toHaveAttribute('data-signing', 'false');
  expect((await saved(page)).prefs.name).toBe('ZOE');
});
test('fits every colour theme and three window sizes', async ({ page }) => {
  test.setTimeout(120_000);
  await hall(page);
  const themes = ['cosmic', 'hardware', 'campfire', 'reef', 'sunset', 'firefly', 'toybox', 'moonlight', 'handheld', 'riso', 'lolly', 'daylight', 'contrast', 'colorsafe'];
  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844]]) {
    await page.setViewportSize({ width, height });
    for (const themeId of themes) {
      await page.evaluate((id) => (window as any).__starjam.store.getState().setSettings({ themeId: id }), themeId);
      await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe(themeId);
      const bad = await page.evaluate(() => {
        const main = document.querySelector('.shell-body > main')!, out: string[] = [];
        if (main.scrollWidth > main.clientWidth) out.push('scrolls sideways');
        for (const b of document.querySelectorAll('[data-game] .hub-marquee')) if (b.scrollWidth > b.clientWidth + 1) out.push('cut: ' + b.textContent);
        for (const b of document.querySelectorAll('.hub button')) if (b.getBoundingClientRect().height < 36) out.push('small: ' + b.textContent);
        return out;
      });
      expect(bad, themeId + ' at ' + width).toEqual([]);
    }
  }
});
