import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { PAGES, seed } from './helpers';

for (const theme of ['kanchi', 'standard'] as const) for (const width of [360, 407, 1280]) {
  test(`${theme} at ${width} px: accessible, no sideways scroll, easy to tap`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await seed(page, theme);
    const bad: string[] = [];
    for (const p of PAGES) {
      await page.goto(`./#/${p}`); await page.locator('h1').waitFor();
      const r = await new AxeBuilder({ page: page as never }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      for (const v of r.violations) bad.push(`${p}: ${v.id} ${v.nodes[0]?.html.slice(0, 120)}`);
      bad.push(...(await page.evaluate((name) => {
        const out: string[] = [], wide = document.documentElement.scrollWidth - innerWidth; if (wide > 0) out.push(`${name}: ${wide} px too wide`);
        const b = document.querySelector('.body'); if (b && b.scrollWidth > b.clientWidth + 1) out.push(`${name}: content too wide`);
        for (const e of document.querySelectorAll<HTMLElement>('button, a, select, input:not([type=checkbox])')) { const q = e.getBoundingClientRect(); if (q.width && (q.height < 43.5 || q.width < 43.5)) out.push(`${name}: small target ${Math.round(q.width)}x${Math.round(q.height)} ${e.textContent || e.id}`); }
        return out;
      }, p)));
    }
    expect(bad).toEqual([]);
  });
}
test('main controls sit in reach of the right thumb', async ({ page }) => {
  await seed(page);
  const plus = (await page.getByRole('link', { name: 'Capture something' }).boundingBox())!;
  expect(plus.x).toBeGreaterThan(407 * 0.75); expect(plus.y).toBeGreaterThan(800 * 0.75);
  await page.goto('./#/capture');
  for (const b of await page.getByRole('group', { name: 'File as' }).getByRole('button').all()) { const q = (await b.boundingBox())!; expect(q.y).toBeGreaterThan(800 * 0.5); expect(q.x).toBeGreaterThanOrEqual(0); expect(q.x + q.width).toBeLessThanOrEqual(407); }
  // Each pleat must receive its own tap, with none hidden behind another.
  const hit = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.fan button')].map((b) => { const q = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2)); }));
  expect(hit).toEqual(Array(7).fill(true));
});
