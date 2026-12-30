import { expect, type BrowserContext } from '@playwright/test';
import { answer, fakeRepo, KEY, type FakeRepo } from '../github';
import { seed, test } from './helpers';

const PW = 'a long enough password';
const github = (c: BrowserContext, r: FakeRepo) => c.route('https://api.github.com/**', async (route) => {
  const q = route.request(), a = answer(r, q.method(), q.url(), await q.headerValue('authorization') ?? undefined, q.postData());
  await route.fulfill({ status: a.status, json: a.json, headers: { 'Access-Control-Allow-Origin': '*' } });
});
test('two devices share one planner through a locked file', async ({ page, context, browser, baseURL }) => {
  const repo = fakeRepo(); await github(context, repo); await seed(page);
  await page.goto('./#/settings/sync'); await page.getByLabel('Private repository').fill('me/data'); await page.getByLabel('Access key').fill(KEY);
  const on = page.getByRole('button', { name: 'Turn on sync' }); await page.getByLabel(/^Sync password/).fill('short'); await page.getByLabel('Same password again').fill('short'); await expect(on).toBeDisabled();
  await page.getByLabel(/^Sync password/).fill(PW); await page.getByLabel('Same password again').fill(PW); await on.click(); await expect(page.getByText('Sync is on')).toBeVisible();
  expect(repo.file!.text).not.toMatch(/Raghavan|gateway|github_pat/i);

  const other = await browser.newContext({ baseURL, viewport: { width: 1280, height: 800 } }); await other.clock.install({ time: new Date('2026-12-28T07:05:00') }); await github(other, repo); const laptop = await other.newPage();
  await laptop.goto('./#/settings/sync'); await laptop.getByLabel('Private repository').fill('https://github.com/me/data'); await laptop.getByLabel('Access key').fill(KEY); await laptop.getByRole('button', { name: 'Another device' }).click();
  await laptop.getByLabel('Your sync password').fill('something else'); await laptop.getByRole('button', { name: 'Turn on sync' }).click(); await expect(laptop.getByRole('alert')).toContainText('does not open');
  await laptop.getByLabel('Your sync password').fill(PW); await laptop.getByRole('button', { name: 'Turn on sync' }).click(); await expect(laptop.getByText('Sync is on')).toBeVisible();
  await laptop.goto('./#/edit/t1'); await laptop.getByLabel('Title').first().fill('Gateway, from the laptop'); await laptop.goto('./#/settings/sync'); await laptop.getByRole('button', { name: 'Sync now' }).click(); await expect(laptop.getByText('Synced', { exact: true })).toBeVisible();

  await page.reload(); await page.goto('./#/topics'); await expect(page.getByText('Gateway, from the laptop')).toBeVisible(); // by itself, on opening
  const saves = repo.saves.length; await page.goto('./#/edit/t1'); await page.getByLabel('Title').first().fill('Gateway, from the phone'); await page.clock.fastForward(60_000); await expect.poll(() => repo.saves.length).toBeGreaterThan(saves); // by itself, after a change
  await laptop.reload(); await laptop.goto('./#/topics'); await expect(laptop.getByText('Gateway, from the phone')).toBeVisible(); await other.close();
});
test('an expired key is reported and nothing is lost; turning off forgets the key', async ({ page, context }) => {
  const repo = fakeRepo(); await github(context, repo); await seed(page); await page.goto('./#/settings/sync');
  await page.getByLabel('Private repository').fill('me/data'); await page.getByLabel('Access key').fill(KEY); await page.getByLabel(/^Sync password/).fill(PW); await page.getByLabel('Same password again').fill(PW); await page.getByRole('button', { name: 'Turn on sync' }).click(); await expect(page.getByText('Sync is on')).toBeVisible();
  repo.status = 401; await page.reload(); await expect(page.getByRole('alert')).toContainText('expired'); await page.goto('./#/settings'); await expect(page.getByText('Needs your attention')).toBeVisible();
  repo.status = 0; await page.goto('./#/settings/sync'); await page.getByLabel('Access key').fill(KEY); await page.getByRole('button', { name: 'Use this key' }).click(); await expect(page.getByText('New key is in use')).toBeVisible();
  await page.getByRole('button', { name: 'Turn off sync here' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Turn off' }).click(); await expect(page.getByRole('button', { name: 'Turn on sync' })).toBeVisible();
  const kept = await page.evaluate(() => new Promise<unknown[]>((ok) => { const q = indexedDB.open('oodai'); q.onsuccess = () => { const g = q.result.transaction('keep').objectStore('keep').getAllKeys(); g.onsuccess = () => ok(g.result); }; })); expect(kept).not.toContain('sync'); expect(kept).not.toContain('beforeSync');
  await page.goto('./#/topics'); await expect(page.getByText('Payments gateway migration')).toBeVisible();
});
