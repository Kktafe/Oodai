import { expect, type Page } from '@playwright/test';
import { seed, test } from './helpers';

const far = (page: Page, n: number, words: string) => expect(page.locator('.far.big')).toHaveText(`${n}% complete, ${words}`);
test('tasks are added in the topic, one by one or as a list, and each one finished moves it', async ({ page }) => {
  await seed(page); await page.goto('./#/topic/t2'); await expect(page.getByText('Write down everything this topic needs')).toBeVisible();
  const box = page.getByLabel('Add a task', { exact: true }); await box.fill('Read the law'); await box.press('Enter'); await expect(box).toHaveValue(''); await expect(box).toBeFocused();
  await far(page, 0, '0 of 1 done'); await box.fill('- List the regions\n- Draw the flow\n- Ask legal'); await page.getByRole('button', { name: 'Add task' }).click(); await far(page, 0, '0 of 4 done');
  await box.fill('half a tho'); await page.reload(); await expect(box).toHaveValue('half a tho'); await box.fill('');
  await page.getByRole('button', { name: 'Done: Read the law' }).click(); await far(page, 25, '1 of 4 done'); await expect(page.getByText('is now 25% complete')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click(); await far(page, 0, '0 of 4 done');
  for (const t of ['Read the law', 'List the regions', 'Draw the flow', 'Ask legal']) await page.getByRole('button', { name: `Done: ${t}` }).click();
  await far(page, 100, '4 of 4 done'); await page.getByRole('button', { name: 'Done: Ask legal' }).click(); await far(page, 75, '3 of 4 done');
  await page.goto('./#/topics'); await expect(page.locator('.card', { hasText: 'EU data residency' })).toContainText('75% 3 of 4 done');
});
test('commits, deploys and every other pleat count too, from any screen', async ({ page }) => {
  await seed(page); await page.goto('./#/topic/t1'); await far(page, 11, '1 of 9 done');
  await page.getByRole('button', { name: 'Done: Send gateway options paper' }).click(); await far(page, 22, '2 of 9 done'); // a commit, ticked in the list
  await page.goto('./#/item/i3'); await page.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'Accepted' }).click(); await expect(page.getByText('is now 33% complete')).toBeVisible(); // a deploy, by its last status
  await page.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'Under way' }).click(); await page.goto('./#/topic/t1'); await far(page, 22, '2 of 9 done');
  await page.goto('./#/item/i2'); await page.getByRole('button', { name: 'Mark done' }).click(); await page.goto('./#/topic/t1'); await far(page, 33, '3 of 9 done'); // a meeting, by its button
  await page.getByRole('group', { name: 'Pleat' }).getByRole('button', { name: 'Deploy' }).click(); await page.getByLabel('Add a deploy').fill('Pilot run'); await page.getByRole('button', { name: 'Add deploy' }).click(); await far(page, 30, '3 of 10 done');
  await expect(page.locator('.col', { hasText: 'Pilot run' })).toContainText('Deploy0 of 3');
});
test('a finished topic offers to close, against its own closing words', async ({ page }) => {
  await seed(page); await page.goto('./#/topic/t3'); await page.getByRole('button', { name: 'Done: Collect the forms' }).click(); await far(page, 100, '1 of 1 done');
  await expect(page.getByText('Everything is done. Is this true now')).toBeVisible(); await page.getByRole('button', { name: 'Close this topic' }).click(); await expect(page.getByRole('dialog', { name: 'Topic closed' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Finish' }).click(); await expect(page.getByLabel(/^Add a/)).toHaveCount(0);
});
