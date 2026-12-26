import { cc, expect, hitPad, installFakeMidi, send, test } from './fixtures';
import type { Page } from '@playwright/test';

interface State {
  project: { pads: { action: { type: string; instrumentId?: string; note?: number }; color: string }[]; master: { filter: number }; controls: Record<string, unknown> };
  bank: number; playing: boolean; selection: unknown; settings: { customProfiles: { pads: unknown[] }[]; noteOffset: number };
  set(p: object): void; setSettings(p: object): void; edit(f: (p: State['project']) => void): void;
}
type Hook = { __starjam: { store: { getState(): State }; bus: { on(t: string, f: (e: never) => void): void }; midi: { connect(): Promise<void> } }; heard: { note: number; instrumentId: string; velocity: number }[] };
const state = <T,>(page: Page, fn: (s: State) => T) => page.evaluate('(' + fn.toString() + ')(window.__starjam.store.getState())') as Promise<T>;

async function boot(page: Page, view: string, connected = true) {
  await page.addInitScript(() => {
    if (!localStorage.getItem('starjam.settings.v1')) localStorage.setItem('starjam.settings.v1', JSON.stringify({ tourDone: true }));
  });
  await installFakeMidi(page, { connected });
  await page.goto('/');
  await page.getByTestId('start').click();
  await expect(page.getByTestId('start')).toHaveCount(0); // it takes every key until it has faded out
  await page.evaluate(async (v) => {
    const w = window as unknown as Hook;
    await w.__starjam.midi.connect();
    w.heard = [];
    w.__starjam.bus.on('voice', (e) => w.heard.push(e));
    w.__starjam.store.getState().set({ view: v });
  }, view);
  await expect(page.locator('.sp-grid')).toBeVisible();
}

test('the replica mirrors pads, banks, knobs and the toggle Record button', async ({ page }) => {
  await boot(page, 'controller');
  await send(page, [0x99, 36, 120]);
  await expect(page.locator('[data-pad="0"]')).toHaveAttribute('data-down');
  await send(page, [0x89, 36, 0]);
  await expect(page.locator('[data-pad="0"]')).not.toHaveAttribute('data-down');
  await expect.poll(() => page.evaluate(() => (window as unknown as Hook).heard.length)).toBeGreaterThan(0);

  await hitPad(page, 20);
  await expect(page.locator('[data-pad="20"]')).toBeVisible();
  expect(await state(page, (s) => s.bank)).toBe(1);

  // Soft takeover: a jump is ignored and shown as waiting, passing the value picks it up.
  await cc(page, 28, 10);
  await expect(page.locator('[data-control="K1:0"]')).toHaveAttribute('data-waiting');
  expect(await state(page, (s) => s.project.master.filter)).toBe(0.5);
  await cc(page, 28, 80); await cc(page, 28, 100);
  expect(await state(page, (s) => s.project.master.filter)).toBeCloseTo(100 / 127, 2);
  await expect(page.locator('[data-control="K1:0"]')).not.toHaveAttribute('data-waiting');

  await state(page, (s) => s.edit((p) => { p.controls.REC = { type: 'command', command: 'fullLevel' }; }));
  const full = () => page.evaluate(() => (window as unknown as { __starjam: { store: { getState(): { fullLevel: boolean } } } }).__starjam.store.getState().fullLevel);
  await cc(page, 62, 127); expect(await full()).toBe(true);
  await cc(page, 62, 0); expect(await full()).toBe(false);
});

test('hit a pad, give it a duck, hear the duck', async ({ page }) => {
  await boot(page, 'controller');
  await hitPad(page, 5);
  const panel = page.locator('.sc-panel');
  await expect(panel.getByText('Pad 6, bank A')).toBeVisible();
  await panel.getByRole('searchbox').fill('duck');
  await panel.getByRole('button', { name: /^.*Quack/ }).first().click();
  await expect(page.locator('[data-pad="5"]')).toContainText('Quack');
  await page.evaluate(() => { (window as unknown as Hook).heard.length = 0; });
  await hitPad(page, 5);
  await expect.poll(() => page.evaluate(() => (window as unknown as Hook).heard.at(-1)?.instrumentId)).toBe('fx:quack');
});

test('swap, copy, chords, layouts and painting', async ({ page }) => {
  await boot(page, 'controller');
  const pad = (i: number) => page.locator('[data-pad="' + i + '"]');
  const panel = page.locator('.sc-panel');
  await pad(0).click();
  await panel.getByRole('button', { name: 'Swap', exact: true }).click();
  await panel.getByRole('button', { name: 'Swap with Pad 2' }).click();
  await expect(pad(1)).toContainText('Kick');
  await panel.getByRole('button', { name: 'Copy', exact: true }).click();
  await pad(2).click();
  await panel.getByRole('button', { name: 'Paste', exact: true }).click();
  await expect(pad(2)).toContainText('Kick');
  await pad(1).dragTo(pad(3));
  await expect(pad(1)).toContainText('Clap');

  await pad(8).click();
  await panel.getByRole('button', { name: 'Chord', exact: true }).click();
  await panel.getByRole('button', { name: 'Minor 7', exact: true }).click();
  await expect(pad(8)).toContainText('m7');

  await panel.getByRole('button', { name: 'Layouts', exact: true }).click();
  await panel.getByRole('button', { name: 'Use Sound board' }).click();
  await expect(pad(0)).toContainText('Boing');
  await panel.getByRole('button', { name: 'Colours', exact: true }).click();
  await pad(0).click(); await pad(6).click();
  await panel.getByRole('button', { name: 'Match hardware banks' }).click();
  const colors = await state(page, (s) => s.project.pads.slice(0, 8).map((p) => p.color));
  expect([colors[0], colors[6]]).toEqual(['#ff3355', '#ff3355']);
  expect(colors[1]).not.toBe('#ff3355');
});

test('knob targets can be changed by moving the knob', async ({ page }) => {
  await boot(page, 'controller');
  await cc(page, 14, 64);
  const panel = page.locator('.sc-panel');
  await expect(panel.getByRole('heading', { name: 'Knob 1' })).toBeVisible();
  await panel.getByRole('button', { name: 'Swing', exact: true }).click();
  expect(await state(page, (s) => s.project.controls['K1:2'])).toEqual({ type: 'param', param: 'swing' });
});

test('setup checks, teaches and monitors', async ({ page }) => {
  await boot(page, 'controller');
  await page.getByRole('button', { name: /Controller setup/ }).first().click();
  const dlg = page.getByRole('dialog', { name: 'Controller setup' });
  await dlg.getByRole('button', { name: 'Check', exact: true }).click();
  await hitPad(page, 7); await expect(dlg.getByText('That was pad 8.')).toBeVisible();
  await hitPad(page, 0); await cc(page, 28, 50); await send(page, [0xb0, 60, 127], [0xb0, 60, 0]);
  await expect(dlg.getByText('All done.')).toBeVisible();
  expect(await state(page, (s) => s.playing)).toBe(false);

  await dlg.getByRole('button', { name: 'Teach', exact: true }).click();
  await dlg.getByRole('button', { name: /^Pad 1 / }).click();
  await send(page, [0x90, 99, 100], [0x80, 99, 0]);
  await expect(dlg.getByRole('button', { name: /^Pad 1 / })).toContainText('Note 99');
  await dlg.getByRole('button', { name: 'Monitor', exact: true }).click();
  await send(page, [0x90, 99, 100], [0xe0, 0, 70], [0xf8], [0x80, 99, 0]);
  await expect(dlg.getByText('Note 99 on, velocity 100 (channel 1)')).toBeVisible();
  await expect(dlg.getByText('Pitch bend (channel 1)')).toBeVisible();
  await page.keyboard.press('Escape');
  await send(page, [0x90, 99, 100]);
  await expect(page.locator('[data-pad="0"]')).toHaveAttribute('data-down');
  await send(page, [0x80, 99, 0]);
});

test('hot plug, unplug while holding, and cheat sheet', async ({ page }) => {
  await boot(page, 'controller', false);
  const plug = (on: boolean) => page.evaluate((v) => { const f = (window as unknown as { __fakeMidi: { plug(): void; unplug(): void } }).__fakeMidi; if (v) f.plug(); else f.unplug(); }, on);
  await expect(page.locator('.sp-link')).not.toHaveClass(/on/);
  await plug(true);
  await expect(page.locator('.sp-link')).toHaveClass(/on/);
  await send(page, [0x99, 38, 100]);
  await expect(page.locator('[data-pad="2"]')).toHaveAttribute('data-down');
  await plug(false);
  await expect(page.locator('[data-pad="2"]')).not.toHaveAttribute('data-down');

  await page.keyboard.press('Shift+Slash');
  const sheet = page.getByRole('dialog', { name: 'Cheat sheet' });
  await expect(sheet).toContainText('DJ filter');
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await page.keyboard.press('Shift+Slash'); await expect(sheet).toBeVisible();
  await page.keyboard.press('Shift+Slash'); await expect(sheet).toHaveCount(0);
});
