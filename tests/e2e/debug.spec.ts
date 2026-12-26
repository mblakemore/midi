import { cc, expect, installFakeMidi, send, test } from './fixtures';

test('typing #debug opens a screen that explains what is wrong', async ({ page }) => {
  await installFakeMidi(page);
  await page.goto('/#debug');
  const verdict = page.getByTestId('midi-verdict');
  await expect(verdict).toContainText('Nothing received yet');
  await expect(verdict).toContainText('D8');
  await send(page, [0xf8], [0xf8]);
  await expect(verdict).toContainText('D7');
  await send(page, [0x99, 36, 100], [0x89, 36, 0]);
  await cc(page, 28, 40);
  await expect(verdict).toContainText('The Starrypad works');
  await expect(page.getByText('Note 36 on, velocity 100 (channel 10)')).toBeVisible();
  await page.getByRole('button', { name: 'Test sound' }).click();
  await expect(verdict).toContainText('OK');
  await page.screenshot({ path: 'test-results/shots/debug.png' });
  await page.getByRole('button', { name: 'Restart MIDI' }).click();
  await expect(verdict).toContainText('D8');
  await send(page, [0x99, 40, 100], [0x89, 40, 0]);
  await expect(verdict).toContainText('OK');
});

test('a wrong channel setting is found and fixed', async ({ page }) => {
  await installFakeMidi(page);
  await page.addInitScript(() => localStorage.setItem('starjam.settings.v1', JSON.stringify({ midiChannel: 3 })));
  await page.goto('/#debug');
  await expect(page.getByTestId('midi-verdict')).toContainText('D8');
  await send(page, [0x99, 36, 100], [0x89, 36, 0]);
  await expect(page.getByTestId('midi-verdict')).toContainText('D10');
  await page.getByRole('button', { name: 'Reset MIDI settings' }).click();
  await send(page, [0x99, 36, 100], [0x89, 36, 0]);
  await expect(page.getByTestId('midi-verdict')).toContainText('The Starrypad works');
});

test('no device plugged in', async ({ page }) => {
  await installFakeMidi(page, { connected: false });
  await page.goto('/#debug');
  await expect(page.getByTestId('midi-verdict')).toContainText('D5');
});
