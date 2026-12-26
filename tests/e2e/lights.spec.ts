import type { Page } from '@playwright/test';
import { expect, hitPad, installFakeConfig, installFakeMidi, test } from './fixtures';

type Unit = { blocks: number[][]; writes: number; restarts: number; touchDuringWrite: boolean };
const unit = (page: Page) => page.evaluate(() => (window as unknown as { __unit: Unit }).__unit);
async function open(page: Page, o: { odd?: boolean; silent?: boolean } = {}, name?: string) {
  await page.addInitScript(() => { if (!localStorage.getItem('starjam.settings.v1')) localStorage.setItem('starjam.settings.v1', JSON.stringify({ tourDone: true })); });
  await installFakeMidi(page, { name });
  await installFakeConfig(page, o);
  await page.goto('/');
  await page.getByTestId('start').click();
  await expect(page.getByTestId('start')).toHaveCount(0);
  await page.getByTestId('tab-controller').first().click();
  await page.getByRole('button', { name: 'Starrypad lights' }).click();
  const dlg = page.getByRole('dialog', { name: 'Starrypad lights' });
  await expect(dlg).toBeVisible();
  return { dlg, status: dlg.getByTestId('lights-status'), send: dlg.getByRole('button', { name: 'Send to Starrypad' }) };
}

test('paint, send, survive a touch in the middle, and restore', async ({ page }) => {
  const { dlg, status, send } = await open(page);
  const before = (await unit(page)).blocks;
  await dlg.getByRole('button', { name: /Rainbow/ }).click();
  await dlg.getByRole('button', { name: 'Green', exact: true }).click();
  await dlg.locator('[data-light="0"]').click();
  await dlg.getByRole('button', { name: 'When hit', exact: true }).click();
  await dlg.getByRole('button', { name: 'Blue', exact: true }).click();
  await dlg.locator('[data-light="0"]').click();
  await page.screenshot({ path: 'test-results/shots/lights.png' });
  await page.evaluate(() => { (window as unknown as { __unit: Unit }).__unit.touchDuringWrite = true; });
  await send.click();
  await expect(status).toContainText('Done!', { timeout: 40_000 });
  const after = await unit(page);
  expect(after.writes).toBe(1); expect(after.restarts).toBe(0);
  expect(after.blocks[10][0] & 15).toBe(3); expect(after.blocks[10][12] & 15).toBe(2);
  expect(after.blocks.slice(0, 10)).toEqual(before.slice(0, 10)); // notes, knobs and settings untouched
  expect(after.blocks[10].slice(8, 12)).toEqual(before[10].slice(8, 12));

  await send.click();
  await expect(status).toContainText('already has exactly', { timeout: 20_000 });
  expect((await unit(page)).writes).toBe(1);

  await dlg.getByRole('button', { name: 'Restore everything' }).click();
  await expect(status).toContainText('back to how', { timeout: 20_000 });
  expect((await unit(page)).blocks).toEqual(before);
  await expect(dlg.locator('[data-light="0"]')).toHaveAttribute('data-led', '1'); // factory: red when hit
});

test('waits for a player who is still hitting pads', async ({ page }) => {
  const { dlg, status, send } = await open(page);
  await hitPad(page, 3);
  await expect(dlg).toBeVisible();
  await send.click();
  await expect(status).toContainText('Hands off');
  await expect(status).toContainText('Done!', { timeout: 30_000 });
  expect((await unit(page)).restarts).toBe(0);
});

test('never writes to a unit it does not understand', async ({ page }) => {
  const { status, send } = await open(page, { odd: true });
  await send.click();
  await expect(status).toContainText('nothing was changed', { timeout: 30_000 });
  expect((await unit(page)).writes).toBe(0);
});
test('says what to do when the unit does not answer', async ({ page }) => {
  const { status, send } = await open(page, { silent: true });
  await send.click();
  await expect(status).toContainText('did not answer', { timeout: 30_000 });
});
test('refuses a Mini', async ({ page }) => {
  const { status, send } = await open(page, {}, 'STARRYPAD MINI');
  await send.click();
  await expect(status).toContainText('Starrypad Mini');
});

test('designs are saved, themes and screen colours follow', async ({ page }) => {
  const { dlg } = await open(page);
  await dlg.getByRole('button', { name: /Heart, smile, ghost/ }).click();
  await expect(dlg.locator('[data-light="13"]')).toHaveAttribute('data-led', '0');
  await hitPad(page, 13, 100, 0);
  await dlg.getByLabel('Design name').fill('Hearts');
  await dlg.getByRole('button', { name: 'Save design' }).click();
  await dlg.getByRole('button', { name: 'Moonlight' }).click();
  await dlg.getByRole('button', { name: 'Undo' }).click();
  await expect(dlg.getByRole('button', { name: 'Hearts', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await dlg.getByRole('button', { name: 'Use on screen too' }).click();
  await page.reload();
  await page.getByTestId('start').click();
  await page.getByTestId('tab-controller').first().click();
  await page.getByRole('button', { name: 'Starrypad lights' }).click();
  await expect(dlg.getByRole('button', { name: 'Hearts', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await dlg.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/shots/lights-phone.png' });
});
