import { readFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { seed, test } from './helpers';

test('text typed without any button survives a killed tab', async ({ page, context }) => {
  await page.goto('./#/capture');
  await page.getByLabel('What just came up?').pressSequentially('Ask about token ref');
  await page.close({ runBeforeUnload: false });
  const again = await context.newPage();
  await again.goto('./#/capture');
  await expect(again.getByLabel('What just came up?')).toHaveValue('Ask about token ref');
});
test('capture, file, open and finish an item', async ({ page }) => {
  await page.goto('./#/capture');
  await page.getByLabel('What just came up?').fill('Send options paper');
  await page.getByRole('group', { name: 'File as' }).getByRole('button', { name: 'Commit' }).click();
  await expect(page.getByLabel('What just came up?')).toHaveValue('');
  await page.getByRole('button', { name: 'Open' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Commit');
  await page.getByLabel('If-then plan').fill('When the vendor replies, I update page 2');
  await page.reload();
  await expect(page.getByLabel('If-then plan')).toHaveValue('When the vendor replies, I update page 2');
  await page.getByRole('button', { name: 'Mark done' }).click();
  await expect(page.getByRole('status').filter({ hasText: /^Done/ })).toBeVisible();
});
test('works with no network, also after a restart', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).length)).toBe(1);
  await context.setOffline(true);
  await page.goto('./#/topics'); await page.reload();
  await page.getByRole('button', { name: 'New topic' }).click();
  await page.getByLabel('Title').fill('Made offline'); await page.reload();
  await expect(page.getByLabel('Title')).toHaveValue('Made offline');
});
test('contacts no other site and shows no errors', async ({ page }) => {
  const outside: string[] = [], errors: string[] = [];
  page.on('request', (r) => { if (!/^(http:\/\/localhost:4173\/|data:|blob:)/.test(r.url())) outside.push(r.url()); });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await seed(page);
  for (const p of ['capture', 'topic/t1', 'item/i3', 'nudge/i4', 'mentor', 'settings/backup']) { await page.goto(`./#/${p}`); await page.getByRole('heading', { level: 1 }).waitFor(); }
  const blocked = await page.evaluate(() => fetch('https://example.com').then(() => false, () => true));
  expect(blocked).toBe(true); expect(outside).toEqual([]);
  expect(errors.filter((e) => !e.includes('example.com'))).toEqual([]);
});
test('a pleat switched off leaves the fan but keeps its items', async ({ page }) => {
  await seed(page);
  await page.goto('./#/settings/pleats');
  await page.getByRole('switch', { name: /Deploy/ }).uncheck();
  await page.goto('./#/capture');
  const fan = page.getByRole('group', { name: 'File as' });
  await expect(fan.getByRole('button')).toHaveCount(6); await expect(fan.getByRole('button', { name: 'Deploy' })).toHaveCount(0);
  await page.goto('./#/topic/t1'); await expect(page.getByText('Load test script')).toBeVisible();
});
test('the last pleat cannot be switched off', async ({ page }) => {
  await page.goto('./#/settings/pleats');
  for (const n of ['Commit', 'Meet', 'Deploy', 'Support', 'Redirect', 'Prompt']) await page.getByRole('switch', { name: new RegExp(`^${n}`) }).uncheck();
  await expect(page.getByRole('switch', { name: /^Template/ })).toBeDisabled();
});
test('theme changes at once and is remembered', async ({ page }) => {
  await page.goto('./#/settings/appearance');
  await page.getByRole('button', { name: 'Standard' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'standard'); await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'standard');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});
test('the mentor note waits until the boss knows', async ({ page }) => {
  await page.goto('./#/mentor');
  await page.getByLabel(/One lesson/).pressSequentially('A lesson about rollbacks');
  const share = page.getByRole('button', { name: 'Copy for mentor' });
  for (const n of [1, 2, 3]) await page.locator('.check').nth(n).click();
  await expect(share).toBeDisabled(); await expect(page.getByText('tell your boss first')).toBeVisible();
  await page.locator('.check').first().click(); await expect(share).toBeEnabled();
});
test('an agent brief is copied and its project opened', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await context.route('https://claude.ai/**', (r) => r.fulfill({ body: 'project' }));
  await seed(page);
  await page.goto('./#/settings/agents');
  const link = page.getByLabel('Claude Project link').first();
  await link.fill('javascript:alert(1)'); await expect(page.getByText('Not saved yet').first()).toBeVisible();
  await link.fill('https://claude.ai/project/sample');
  await page.goto('./#/item/i3'); await page.getByLabel('Agent', { exact: true }).selectOption({ label: 'Alpha' });
  await page.getByLabel('Desired result').fill('Passes at twice the peak');
  const opened = context.waitForEvent('page');
  await page.getByRole('button', { name: /Copy brief and open Alpha/ }).click();
  expect((await opened).url()).toBe('https://claude.ai/project/sample');
  await page.bringToFront();
  const brief = await page.evaluate(() => navigator.clipboard.readText());
  expect(brief).toContain('Passes at twice the peak'); expect(brief).not.toContain('Divya');
});
test('backup with a password, erase, then restore', async ({ page }) => {
  await seed(page, 'standard');
  await page.goto('./#/settings/backup');
  await page.getByLabel('Password, at least 10 characters').fill('a long sample phrase'); await page.getByLabel('Same password again').fill('a long sample phrase');
  await page.getByRole('button', { name: 'Set password' }).click(); await expect(page.getByText('New backups are locked')).toBeVisible();
  const got = page.waitForEvent('download'); await page.getByRole('button', { name: 'To Downloads' }).click();
  const path = await (await got).path(), text = await readFile(path, 'utf8');
  expect(text).not.toContain('Payments');
  await page.goto('./#/settings/privacy'); await page.getByRole('button', { name: 'Erase everything' }).click(); await page.getByRole('button', { name: 'Erase', exact: true }).click();
  await expect(page.getByText('Everything was erased')).toBeVisible(); await expect(page.locator('html')).toHaveAttribute('data-theme', 'kanchi');
  await page.goto('./#/settings/backup');
  await page.getByLabel('Choose a backup file').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await page.getByLabel('Password of this backup').fill('a long sample phrase'); await page.getByRole('button', { name: 'Unlock' }).click();
  await page.getByRole('button', { name: 'Restore' }).click(); await expect(page.getByText('Backup restored')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'standard');
  await page.goto('./#/topics'); await expect(page.getByText('Payments gateway migration')).toBeVisible();
});
test('backs up to a chosen folder and remembers it', async ({ baseURL }) => {
  // An installed app uses a normal profile. Chrome 153 crashes when a private window stores a folder, so the usual test page cannot be used.
  const context = await chromium.launchPersistentContext('', { baseURL, viewport: { width: 407, height: 800 } }), page = await context.newPage();
  // The system folder window cannot be driven by a test, so the browser's private folder stands in.
  await page.addInitScript(() => { Object.assign(window, { showDirectoryPicker: async () => (await navigator.storage.getDirectory()).getDirectoryHandle('My backups', { create: true }) }); });
  await page.goto('./#/settings/backup'); await page.getByRole('button', { name: 'Choose a backup folder' }).click();
  await expect(page.getByText('first backup saved')).toBeVisible(); await page.reload();
  await expect(page.getByRole('button', { name: 'Back up to My backups' })).toBeVisible();
  const files = await page.evaluate(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('My backups'), out: string[] = []; for await (const [n, h] of (d as unknown as { entries: () => AsyncIterable<[string, FileSystemFileHandle]> }).entries()) out.push(n, await (await h.getFile()).text()); return out; });
  expect(files[0]).toMatch(/^oodai-backup-\d{4}-\d\d-\d\d\.json$/); expect(files[1]).toContain('"app":"oodai"');
  await context.close();
});
test('a template starts a topic with its steps', async ({ page }) => {
  await page.goto('./#/plan/tpl-decision'); await page.getByRole('button', { name: 'Start a topic' }).click();
  await page.getByRole('button', { name: 'Open topic' }).click(); await expect(page.getByText('Publish the decision record')).toBeVisible();
});
