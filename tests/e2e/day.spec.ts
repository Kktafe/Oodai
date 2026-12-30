import { expect, type Page } from '@playwright/test';
import { seed, test } from './helpers';

const popup = (page: Page, name: string) => page.getByRole('dialog', { name });
test('the pop-up starts at 8:10, snoozes, and comes back', async ({ page }) => {
  await seed(page); await expect(popup(page, 'Plan your day')).toHaveCount(0);
  await page.clock.fastForward('01:10:15'); await expect(popup(page, 'Plan your day')).toBeVisible();
  await page.getByRole('button', { name: '20 min' }).click(); await expect(popup(page, 'Plan your day')).toHaveCount(0);
  await page.clock.fastForward('19:00'); await expect(popup(page, 'Plan your day')).toHaveCount(0);
  await page.clock.fastForward('01:20'); await expect(popup(page, 'Plan your day')).toBeVisible();
  await page.getByLabel('Remind me at').fill('11:30'); await page.getByRole('button', { name: 'Set', exact: true }).click(); await expect(page.getByText('Back at 11:30')).toBeVisible();
  await page.clock.fastForward('02:30:00'); await expect(popup(page, 'Plan your day')).toHaveCount(0);
  await page.clock.fastForward('31:00'); await expect(popup(page, 'Plan your day')).toBeVisible();
  await page.getByRole('button', { name: 'Tomorrow' }).click(); await page.clock.fastForward('07:00:00'); await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('hours are filled with work and personal topics, and Today shows the current one', async ({ page }) => {
  await seed(page); await page.goto('./#/day');
  await page.getByLabel('Focus at 08:00').selectOption({ label: 'Commit: Send gateway options paper' });
  await page.getByLabel('Focus at 18:00').selectOption({ label: 'Topic: School admission' });
  await expect(page.getByText('Work · Commit · Today')).toBeVisible(); await expect(page.getByText('Personal', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Place them for me' }).click(); await expect(page.getByLabel('Focus at 09:00')).not.toHaveValue('');
  await page.reload(); await expect(page.getByLabel('Focus at 18:00')).toHaveValue('topic:t3');
  await page.getByRole('button', { name: 'Start the day' }).click();
  await page.clock.fastForward('01:15:00'); await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload(); await expect(page.getByRole('link', { name: /Now, 08:00/ })).toContainText('Send gateway options paper');
});
test('marking leave suggests a new plan and changes nothing until it is applied', async ({ page }) => {
  await seed(page); await page.goto('./#/day/2026-12-29');
  await page.getByLabel('This day is').selectOption({ label: 'On leave' }); await expect(page.getByRole('heading', { level: 1 })).toHaveText('Replan around your leave');
  await expect(page.getByText(/Move to Wed/).first()).toBeVisible(); await expect(page.getByText('Collect the forms')).toHaveCount(0);
  await page.goto('./#/item/i2'); await expect(page.getByLabel('Meeting date')).toHaveValue('2026-12-29');
  await page.goto('./#/replan/2026-12-29'); await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText(/Hi Meera, I am away on Tuesday/)).toBeVisible();
  await page.goto('./#/item/i2'); await expect(page.getByLabel('Meeting date')).toHaveValue('2026-12-30');
});
test('closing the day settles late work and hides it until morning', async ({ page }) => {
  await seed(page); await page.clock.fastForward('10:41:00'); await expect(popup(page, 'Close your day')).toBeVisible();
  await page.getByRole('button', { name: 'Close my day' }).click(); await expect(page.getByText('finished today')).toBeVisible();
  const card = page.locator('article', { hasText: 'Send gateway options paper' }); await card.getByRole('button', { name: 'Done' }).click(); await expect(card).toHaveCount(0);
  await page.locator('article', { hasText: 'Interface list' }).getByRole('button', { name: 'Tomorrow' }).click();
  await page.getByRole('button', { name: 'Close the day' }).last().click();
  await expect(page.getByText('Your day is closed.')).toBeVisible(); await expect(page.getByText('Load test script')).toHaveCount(0); await expect(page.getByText('Collect the forms')).toBeVisible();
  await page.clock.fastForward('10:00'); await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Show work anyway' }).click(); await expect(page.getByText('Load test script')).toBeVisible();
});
test('the pop-up never interrupts typing', async ({ page }) => {
  await seed(page); await page.goto('./#/item/i1'); await page.getByLabel('What is it?').focus();
  await page.clock.fastForward('01:15:00'); await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('What is it?').blur(); await page.clock.fastForward('00:15'); await expect(popup(page, 'Plan your day')).toBeVisible();
});
test('tips can be switched off', async ({ page }) => {
  await seed(page); await page.goto('./#/day'); await expect(page.locator('.tip')).toHaveCount(1);
  await page.goto('./#/settings/day'); await page.getByRole('switch', { name: /small line of wisdom/ }).uncheck();
  await page.goto('./#/day'); await expect(page.locator('h1')).toHaveText('My day'); await expect(page.locator('.tip')).toHaveCount(0);
});
test('data saved by version 1.0 is kept when the database grows', async ({ page }) => {
  await page.goto('./icons/stream-192.png');
  await page.evaluate(() => new Promise<void>((ok, no) => {
    const q = indexedDB.open('oodai', 1);
    q.onupgradeneeded = () => { for (const t of ['topics', 'items', 'people', 'agents', 'templates', 'notes', 'settings']) q.result.createObjectStore(t, { keyPath: 'id' }); q.result.createObjectStore('keep'); };
    q.onerror = () => no(new Error('old')); q.onsuccess = () => { const tx = q.result.transaction('topics', 'readwrite'); tx.objectStore('topics').put({ id: 'old1', updatedAt: 1, title: 'From version one', origin: 'own' }); tx.oncomplete = () => { q.result.close(); ok(); }; };
  }));
  await page.goto('./#/topics'); await expect(page.getByText('From version one')).toBeVisible();
  await page.goto('./#/day'); await page.getByLabel('Focus at 08:00').selectOption({ label: 'Topic: From version one' }); await page.reload(); await expect(page.getByLabel('Focus at 08:00')).toHaveValue('topic:old1');
});
