import { expect } from '@playwright/test';
import { seed, test } from './helpers';

test('a new person can be added while choosing who assigned the work', async ({ page }) => {
  await seed(page); await page.goto('./#/edit/t1');
  await expect(page.getByRole('button', { name: 'Remove Divya' })).toBeVisible(); // typed in 1.0, now linked
  await page.getByRole('button', { name: 'Joseph', exact: true }).click(); await expect(page.getByRole('button', { name: 'Remove Joseph' })).toBeVisible();
  await page.getByLabel('Assigned by').selectOption('Someone new…'); await page.getByLabel('New person’s name').pressSequentially('Fatima');
  await page.reload(); await expect(page.getByLabel('Assigned by')).toHaveValue(/.+/);
  await page.goto('./#/topic/t1'); await expect(page.getByText('Assigned by Fatima')).toBeVisible(); await expect(page.getByText('Divya, Joseph')).toBeVisible();
  await page.goto('./#/people'); await expect(page.getByText('Fatima')).toHaveCount(1);
});
test('several new people can be credited one after another', async ({ page }) => {
  await seed(page); await page.goto('./#/edit/t2'); const add = page.locator('#t-credit');
  await add.selectOption('Someone new…'); await page.getByLabel('New person’s name').pressSequentially('Kiran');
  await add.selectOption({ label: 'Anil, Peer' }); await add.selectOption('Someone new…'); await page.getByLabel('New person’s name').pressSequentially('Mina');
  for (const n of ['Kiran', 'Anil', 'Mina']) await expect(page.getByRole('button', { name: `Remove ${n}` })).toBeVisible();
});
test('closing offers a template or a copy, and the copy has no dates', async ({ page }) => {
  await seed(page); await page.goto('./#/topic/t1');
  await page.getByRole('button', { name: 'Close this topic' }).click(); await page.getByRole('button', { name: 'Close topic' }).click();
  await expect(page.getByRole('dialog', { name: 'Topic closed' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Make a copy' }).click();
  await expect(page.getByLabel('Title')).toHaveValue('Payments gateway migration (copy)'); await expect(page.getByLabel('Due date')).toHaveValue('');
  await page.getByRole('button', { name: 'Undo' }).click(); await expect(page.getByText(/^Closed /).first()).toBeVisible();
  await page.goto('./#/topics'); await expect(page.getByText('(copy)')).toHaveCount(0);
  await page.goto('./#/topic/t1'); await page.getByRole('button', { name: 'Open again' }).click(); await page.getByRole('button', { name: 'Close this topic' }).click(); await page.getByRole('button', { name: 'Close topic' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save as template' }).click(); await expect(page.getByRole('heading', { level: 1 })).toHaveText('Payments gateway migration');
});
test('personal topics have their own place and no boss or agent', async ({ page }) => {
  await seed(page); await page.goto('./#/today');
  await expect(page.locator('section', { has: page.getByRole('heading', { name: 'Personal' }) }).getByText('Collect the forms')).toBeVisible(); await expect(page.getByText('Collect the forms')).toHaveCount(1);
  await page.goto('./#/topics'); await expect(page.getByText('School admission')).toHaveCount(0);
  await page.getByRole('button', { name: 'Personal' }).click(); await page.getByText('School admission').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('School admission'); await expect(page.getByText(/Boss/)).toHaveCount(0);
  await page.goto('./#/item/i11'); await page.getByRole('group', { name: 'Pleat' }).getByRole('button', { name: 'Deploy' }).click(); await expect(page.getByText('Hand to an agent')).toHaveCount(0);
});
test('work for a partner stays flagged until money, contract and boss are settled', async ({ page }) => {
  await seed(page); await page.goto('./#/today'); const flag = page.getByText(/Connector build” is with Nordlys Consulting, but not settled/);
  await expect(flag).toBeVisible(); await flag.click();
  for (const c of ['Budget is approved', 'The contract covers this work', 'My boss agrees']) await page.getByRole('button', { name: c }).click();
  await page.goto('./#/today'); await expect(page.getByText('Connector build', { exact: true })).toBeVisible(); await expect(flag).toHaveCount(0);
});
test('without a helper, mail drafts are copied for Claude', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']); await context.route('https://claude.ai/**', (r) => r.fulfill({ body: 'claude' }));
  await seed(page); await page.goto('./#/person/p4'); await page.getByLabel('Mail address').fill('divya@example.org');
  await page.goto('./#/settings/mail'); await page.getByRole('switch', { name: /Prepare mail drafts/ }).check();
  await page.goto('./#/item/i3'); await page.getByRole('button', { name: 'Mark done' }).click();
  await page.goto('./#/settings/mail'); await expect(page.getByText('Work finished · Divya, divya@example.org')).toBeVisible();
  const opened = context.waitForEvent('page'); await page.getByRole('button', { name: 'Copy and open Claude' }).click(); expect((await opened).url()).toBe('https://claude.ai/new');
  await page.bringToFront(); const text = await page.evaluate(() => navigator.clipboard.readText()); expect(text).toContain('Load test script'); expect(text).toContain('Never send a mail');
  await expect(page.getByText('Nothing is waiting.')).toBeVisible(); await expect(page.getByRole('heading', { name: 'Passed to Claude' })).toBeVisible();
});
