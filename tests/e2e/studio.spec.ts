import type { Page } from '@playwright/test';
import { expect, installFakeMidi, test } from './fixtures';

async function openStudio(page: Page) {
  await installFakeMidi(page);
  await page.addInitScript(() => localStorage.setItem('starjam.settings.v1', JSON.stringify({ tourDone: true })));
  await page.goto('./');
  await page.getByTestId('start').click();
  await expect(page.getByTestId('start')).toHaveCount(0);
  await page.getByRole('button', { name: 'Studio', exact: true }).first().click();
  await expect(page.locator('.st-root')).toBeVisible();
}
const cell = (page: Page, row: number, step: number) => page.locator('.st-cell[data-r="' + row + '"][data-s="' + step + '"]');
const track = (page: Page, name: string) => page.locator('.st-tracks').getByRole('option', { name: new RegExp(name) });
const undo = (page: Page) => page.keyboard.press('Control+z');
/** Notes on the current roll, read from the app itself. */
async function noteCount(page: Page): Promise<number> {
  await page.getByRole('button', { name: 'More note tools' }).click();
  await page.getByRole('button', { name: 'Select all' }).click();
  const title = await page.locator('.st-pop-head strong').innerText();
  await page.locator('.st-pop').getByRole('button', { name: 'Close' }).click();
  return Number(/^(\d+) selected/.exec(title)?.[1] ?? 0);
}
const spot = async (page: Page, x: number, y: number) => { const b = (await page.locator('.st-ng-scroll').boundingBox())!; return { x: b.x + x, y: b.y + y }; };
async function drag(page: Page, a: { x: number; y: number }, b: { x: number; y: number }) { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await page.mouse.move(b.x, b.y, { steps: 4 }); await page.mouse.up(); }

test('step sequencer: toggle, paint, loudness, roll, fill, spread and undo', async ({ page }) => {
  await openStudio(page);
  const kick = cell(page, 0, 0);
  await kick.click(); await expect(kick).toHaveAttribute('aria-pressed', 'true');
  await kick.click(); await expect(kick).toHaveAttribute('aria-pressed', 'false');

  const from = (await cell(page, 6, 0).boundingBox())!, to = (await cell(page, 6, 7).boundingBox())!;
  await drag(page, { x: from.x + 10, y: from.y + 15 }, { x: to.x + 10, y: to.y + 15 });
  await expect(page.locator('.st-cell[data-r="6"][aria-pressed="true"]')).toHaveCount(8);
  await undo(page);
  await expect(page.locator('.st-cell[data-r="6"][aria-pressed="true"]')).toHaveCount(0);

  const snare = cell(page, 2, 4); await snare.click();
  const s = (await snare.boundingBox())!;
  await drag(page, { x: s.x + 12, y: s.y + 12 }, { x: s.x + 12, y: s.y + 57 });
  await expect(snare).toHaveAttribute('aria-label', /loudness (3[0-9]|4[0-9])%/);
  await snare.click({ button: 'right' });
  await page.getByRole('group', { name: 'Roll' }).getByRole('button', { name: '×3' }).click();
  await expect(snare).toHaveAttribute('aria-label', /3 hits/);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Kick row tools' }).click();
  await page.getByRole('button', { name: 'Every beat' }).click();
  await expect(page.locator('.st-cell[data-r="0"][aria-pressed="true"]')).toHaveCount(4);
  await page.getByRole('slider', { name: 'Hits per bar' }).fill('7');
  await expect(page.locator('.st-cell[data-r="0"][aria-pressed="true"]')).toHaveCount(7);
});

test('step sequencer works from the keyboard', async ({ page }) => {
  await openStudio(page);
  await cell(page, 0, 0).focus();
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  await expect(cell(page, 1, 1)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Delete');
  await expect(cell(page, 1, 1)).toHaveAttribute('aria-pressed', 'false');
  await cell(page, 0, 0).click(); await page.keyboard.press('Space');
  await expect(page.locator('.st-steps .st-playline')).toHaveCSS('opacity', '1');
  await expect(cell(page, 0, 0)).toHaveAttribute('aria-pressed', 'true');
});

test('song mode plays through repeats on the arranger', async ({ page }) => {
  await openStudio(page);
  await page.getByRole('button', { name: 'Arrange', exact: true }).click();
  await page.locator('.st-slot').first().click();
  await page.getByRole('button', { name: 'More repeats' }).click();
  await page.getByRole('button', { name: 'Play song' }).click();
  await page.getByTestId('transport-play').click();
  const x = () => page.locator('.st-arr .st-playline').evaluate((e) => Number(/\(([\d.]+)px/.exec((e as HTMLElement).style.transform)?.[1] ?? 0));
  await expect.poll(x, { timeout: 8000 }).toBeGreaterThan(160);
});

test('piano roll: draw, move, stretch, box select, copy, paste, erase', async ({ page }) => {
  await openStudio(page);
  await track(page, 'Lead').click();
  await page.mouse.click(...Object.values(await spot(page, 20, 200)) as [number, number]);
  expect(await noteCount(page)).toBe(1);
  await drag(page, await spot(page, 300, 260), await spot(page, 480, 260));
  expect(await noteCount(page)).toBe(2);

  await page.locator('.st-ng-scroll').focus();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await drag(page, await spot(page, 250, 120), await spot(page, 700, 400));
  await page.getByRole('button', { name: 'More note tools' }).click();
  await expect(page.locator('.st-pop-head strong')).toHaveText('1 selected');
  await page.keyboard.press('Escape');
  await page.locator('.st-ng-scroll').focus();
  await page.keyboard.press('Control+d');
  expect(await noteCount(page)).toBe(3);
  await page.locator('.st-ng-scroll').focus();
  await page.keyboard.press('Control+a'); await page.keyboard.press('Delete');
  expect(await noteCount(page)).toBe(0);
  await page.locator('.st-ng-scroll').focus();
  await undo(page);
  expect(await noteCount(page)).toBe(3);
});

test('patterns: add, rename, double, duplicate, delete and undo', async ({ page }) => {
  await openStudio(page);
  await cell(page, 0, 0).click();
  await page.getByRole('button', { name: 'Pattern settings' }).click();
  await page.getByRole('textbox', { name: 'Pattern name' }).fill('Verse'); await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Double it' }).click();
  await expect(page.getByRole('tab', { name: /Verse 2 bars/ })).toBeVisible();
  await expect(cell(page, 0, 16)).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.st-pop').getByRole('button', { name: 'Duplicate' }).click();
  await expect(page.getByRole('tab', { name: /Verse 2 2 bars/ })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'New pattern', exact: true }).click();
  await expect(page.getByRole('tab')).toHaveCount(3);
  await page.getByRole('button', { name: 'Pattern settings' }).click();
  await page.locator('.st-pop').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('tab')).toHaveCount(2);
  await page.getByRole('button', { name: 'Undo' }).last().click();
  await expect(page.getByRole('tab')).toHaveCount(3);
});

test('arranger: add, repeat, reorder by drag, remove', async ({ page }) => {
  await openStudio(page);
  await page.getByRole('button', { name: 'New pattern', exact: true }).click();
  await page.getByRole('button', { name: 'Arrange', exact: true }).click();
  const slots = page.locator('.st-slot');
  await expect(slots).toHaveCount(1);
  await page.getByRole('button', { name: 'Add Pattern 2 to the song' }).click();
  await expect(slots).toHaveCount(2);
  await page.getByRole('button', { name: 'More repeats' }).click(); await page.getByRole('button', { name: 'More repeats' }).click();
  await expect(slots.nth(1)).toContainText('×3');
  await expect(page.locator('.st-arr-mode')).toContainText('4 bars');
  const a = (await slots.nth(1).boundingBox())!, b = (await slots.nth(0).boundingBox())!;
  await drag(page, { x: a.x + 40, y: a.y + 20 }, { x: b.x + 5, y: b.y + 20 });
  await expect(slots.nth(0)).toContainText('Pattern 2');
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(slots).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Play song' })).toHaveAttribute('aria-pressed', 'true');
});

test('magic fills every track, plays, moves the playhead and meters, and undoes in one step', async ({ page }) => {
  await openStudio(page);
  await page.getByRole('button', { name: 'Magic', exact: true }).click();
  await page.getByRole('button', { name: 'House', exact: true }).click();
  await page.getByRole('button', { name: 'Make everything' }).click();
  await expect(page.locator('.st-cell[aria-pressed="true"]').first()).toBeVisible();
  const x = () => page.locator('.st-steps .st-playline').evaluate((e) => (e as HTMLElement).style.transform);
  await expect.poll(x).toMatch(/translateX/);
  const first = await x();
  await expect.poll(x).not.toBe(first);
  for (const name of ['Bass', 'Chords', 'Lead']) { await track(page, name).click(); expect(await noteCount(page)).toBeGreaterThan(0); }
  await page.getByRole('button', { name: 'Mix', exact: true }).click();
  await expect.poll(() => page.locator('[data-meter="master"] i').evaluate((e) => (e as HTMLElement).style.clipPath), { timeout: 10_000 }).toMatch(/inset\((?!100)/);
  await page.getByRole('button', { name: 'Make', exact: true }).click();
  await track(page, 'Drums').click();
  await undo(page);
  await expect(page.locator('.st-cell[aria-pressed="true"]')).toHaveCount(0);
});

test('mixer controls', async ({ page }) => {
  await openStudio(page);
  await page.getByRole('button', { name: 'Mix', exact: true }).click();
  const fader = page.getByRole('slider', { name: 'Bass volume' });
  const before = Number(await fader.getAttribute('aria-valuenow'));
  await fader.focus(); await page.keyboard.press('ArrowUp');
  await expect(fader).toHaveAttribute('aria-valuenow', String(before + 2));
  const b = (await fader.boundingBox())!;
  await drag(page, { x: b.x + 20, y: b.y + 100 }, { x: b.x + 20, y: b.y + 200 });
  expect(Number(await fader.getAttribute('aria-valuenow'))).toBeLessThan(before - 10);
  await page.getByRole('button', { name: 'Mute Bass' }).click();
  await expect(page.getByRole('button', { name: 'Mute Bass' })).toHaveAttribute('aria-pressed', 'true');
});

test('tracks: add an instrument, pick a sound, delete and undo', async ({ page }) => {
  await openStudio(page);
  await page.getByRole('button', { name: 'Add track' }).click();
  await page.getByRole('button', { name: 'Instrument' }).click();
  const dialog = page.getByRole('dialog', { name: /Sound for/ });
  await dialog.getByRole('searchbox').fill('kazoo');
  await dialog.getByRole('button', { name: 'Kazoo' }).click();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: 'Sound: Kazoo. Change.' })).toBeVisible();
  await page.getByRole('button', { name: 'Marimba options' }).click();
  await page.getByRole('button', { name: 'Delete track' }).click();
  await expect(track(page, 'Marimba')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).last().click();
  await expect(track(page, 'Marimba')).toHaveCount(1);
});

test('pads lane: add a pad sound and draw it', async ({ page }) => {
  await openStudio(page);
  await track(page, 'Pad Jam').click();
  await page.getByRole('button', { name: 'Add sound' }).last().click();
  await page.getByRole('button', { name: 'Bank B' }).click();
  await page.locator('.st-padpick button').first().click();
  await page.mouse.click(...Object.values(await spot(page, 40, 8)) as [number, number]);
  expect(await noteCount(page)).toBe(1);
});

test('backing: hear, use and import', async ({ page }) => {
  await openStudio(page);
  await page.getByRole('button', { name: 'Backing tracks' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Backing tracks' });
  await dialog.getByRole('button', { name: /^Hear / }).first().click();
  await expect(dialog.getByRole('button', { name: /^Stop / }).first()).toBeVisible();
  await dialog.locator('.st-parts button').first().click();
  await expect(dialog.locator('.st-parts button').first()).toHaveAttribute('aria-pressed', 'false');
  await dialog.getByRole('button', { name: /Play along at/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.st-top').getByRole('button', { name: 'Backing tracks' })).toHaveAttribute('aria-pressed', 'true');
  const had = await page.getByRole('tab').count();
  await page.locator('.st-top').getByRole('button', { name: 'Backing tracks' }).click();
  await dialog.getByRole('button', { name: 'Copy into my project' }).click();
  await expect.poll(() => page.getByRole('tab').count()).toBeGreaterThan(had);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('tap steps and notes, nothing spills sideways', async ({ page }) => {
    await openStudio(page);
    await cell(page, 0, 2).tap(); await expect(cell(page, 0, 2)).toHaveAttribute('aria-pressed', 'true');
    await cell(page, 0, 2).tap(); await expect(cell(page, 0, 2)).toHaveAttribute('aria-pressed', 'false');
    await track(page, 'Bass').tap();
    const p = await spot(page, 90, 120); await page.touchscreen.tap(p.x, p.y);
    expect(await noteCount(page)).toBe(1);
    for (const mode of ['Arrange', 'Mix', 'Make']) {
      await page.getByRole('button', { name: mode, exact: true }).tap();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    }
  });
});
