import { resolve } from 'node:path';
import { chromium, expect, test, type Page } from '@playwright/test';

/** Chrome's stand-in microphone plays a public domain recording, so this is the whole way from sound to saved text. */
async function open(baseURL: string, file: string): Promise<{ page: Page; close: () => Promise<void> }> {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${resolve(file)}%noloop`] });
  const c = await b.newContext({ baseURL, viewport: { width: 407, height: 800 }, permissions: ['microphone'] });
  return { page: await c.newPage(), close: () => b.close() };
}
test('dictates into a field, offline, after the download', async ({ baseURL }) => {
  test.setTimeout(90_000);
  const { page, close } = await open(baseURL!, 'tests/sound/jfk.wav'), outside: string[] = [];
  page.on('request', (r) => { if (!/^(http:\/\/localhost:4173\/|data:|blob:)/.test(r.url())) outside.push(r.url()); });
  await page.goto('./#/capture'); await expect(page.getByRole('button', { name: /^Dictate/ })).toHaveCount(0);
  await page.goto('./#/settings/speech'); await page.getByRole('button', { name: /^Download, about 36/ }).click(); await expect(page.getByRole('button', { name: 'Remove from this device' })).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => navigator.serviceWorker.ready); await page.context().setOffline(true);
  // A slow screen, like a busy phone: words arrive faster than they are drawn.
  await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 20 });
  await page.goto('./#/capture'); const box = page.getByLabel('What just came up?'); await box.fill('Note:');
  await page.getByRole('button', { name: /^Dictate/ }).click(); await expect(page.getByText('Listening')).toBeVisible({ timeout: 15_000 });
  await expect(box).toHaveValue(/^Note: .*ask not what your country can do for you.*do for your country/is, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Stop dictation' }).click(); await expect(page.getByRole('button', { name: /^Dictate/ })).toBeEnabled({ timeout: 10_000 });
  await page.getByRole('group', { name: 'File as' }).getByRole('button', { name: 'Commit' }).click(); await expect(box).toHaveValue('');
  expect(outside).toEqual([]); await close();
});
test('filing while still listening leaves the next draft empty', async ({ baseURL }) => {
  test.setTimeout(60_000);
  const { page, close } = await open(baseURL!, 'tests/sound/jfk.wav');
  await page.goto('./#/settings/speech'); await page.getByRole('button', { name: /^Download, about 36/ }).click(); await expect(page.getByRole('button', { name: 'Remove from this device' })).toBeVisible({ timeout: 20_000 });
  await page.goto('./#/capture'); const box = page.getByLabel('What just came up?'); await page.getByRole('button', { name: /^Dictate/ }).click(); await expect(box).toHaveValue(/fellow/i, { timeout: 25_000 });
  await page.getByRole('group', { name: 'File as' }).getByRole('button', { name: 'Commit' }).click(); await page.waitForTimeout(2500); await expect(box).toHaveValue(''); await close();
});
