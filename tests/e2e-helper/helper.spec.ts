import { expect, test as base, type BrowserContext, type Page } from '@playwright/test';

/** A push address cannot be made without Google's servers, so a stand-in gives one. The rest is real. */
const test = base.extend({ context: async ({ context }, use) => {
  await context.grantPermissions(['notifications']);
  await context.addInitScript(() => {
    const make = async () => { const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), pub = await crypto.subtle.exportKey('raw', k.publicKey); return { endpoint: 'https://fcm.googleapis.com/fcm/send/sample', getKey: (n: string) => (n === 'auth' ? crypto.getRandomValues(new Uint8Array(16)).buffer : pub), unsubscribe: () => Promise.resolve(true) }; };
    let now: unknown = null;
    PushManager.prototype.subscribe = async () => (now = await make()) as PushSubscription; PushManager.prototype.getSubscription = () => Promise.resolve(now as PushSubscription | null);
    Notification.requestPermission = () => Promise.resolve('granted');
  });
  await use(context);
} });
const connect = async (page: Page) => {
  await page.goto('./#/settings/day'); await page.getByLabel('Helper code').fill('a-long-sample-code'); await page.getByRole('button', { name: 'Turn on alerts' }).click();
  await expect(page.getByText('This device is connected')).toBeVisible();
};
const worker = async (context: BrowserContext) => context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
const pushes = async () => ((await (await fetch('http://localhost:8788')).json()) as unknown[]).length;

test('connects with the code, sends a test, and turns off again', async ({ page }) => {
  await page.goto('./#/settings/day'); await page.getByLabel('Helper code').fill('wrong code here'); await page.getByRole('button', { name: 'Turn on alerts' }).click();
  await expect(page.getByRole('alert')).toHaveText('That code is not right.');
  await connect(page); const before = await pushes();
  await page.getByRole('button', { name: 'Send a test' }).click(); await expect(page.getByText('Test sent')).toBeVisible(); expect(await pushes()).toBe(before + 1);
  await page.reload(); await expect(page.getByText('This device is connected')).toBeVisible();
  await page.getByRole('button', { name: 'Turn off' }).click(); await expect(page.getByLabel('Helper code')).toBeVisible();
});
test('tells the helper only times and days', async ({ page }) => {
  await page.clock.install({ time: new Date(new Date().setHours(7, 0, 0, 0)) }); // before the My day pop-up, whatever the hour
  const bodies: string[] = []; page.on('request', (r) => { if (r.url().endsWith('/day')) bodies.push(r.postData() ?? ''); });
  await page.goto('./#/topics'); await page.getByRole('button', { name: 'New topic' }).click(); await page.getByLabel('Title').fill('Secret topic');
  await connect(page); await page.getByLabel('Morning').fill('09:15'); await expect.poll(() => bodies.some((b) => b.includes('09:15'))).toBe(true);
  for (const b of bodies) { expect(Object.keys(JSON.parse(b) as object).sort()).toEqual(['closed', 'planned', 'times', 'until']); expect(b).not.toContain('Secret'); }
});
test('the alert offers two snoozes, and a snooze there also quiets the app', async ({ page, context }) => {
  await connect(page); const sw = await worker(context);
  // The test browser has no place to show an alert, so this keeps what the app asked the phone to show.
  const shown = await sw.evaluate(async () => {
    const g = globalThis as unknown as { registration: ServiceWorkerRegistration; dispatchEvent: (e: Event) => boolean; ExtendableEvent: { prototype: { waitUntil: () => void } }; PushEvent: new (t: string, o: object) => Event };
    g.ExtendableEvent.prototype.waitUntil = () => undefined;
    let got: [string, { actions: { title: string }[] }] | undefined;
    Object.defineProperty(g.registration, 'showNotification', { value: (...a: [string, { actions: { title: string }[] }]) => { got = a; return Promise.resolve(); } });
    g.dispatchEvent(new g.PushEvent('push', { data: JSON.stringify({ what: 'evening' }) })); await new Promise((r) => setTimeout(r, 100));
    g.dispatchEvent(Object.assign(new Event('notificationclick'), { waitUntil: () => undefined, action: '20', notification: { close: () => undefined, data: { open: 'day/close' } } }));
    return got && { title: got[0], actions: got[1].actions.map((x) => x.title) };
  });
  expect(shown).toEqual({ title: 'Close your day', actions: ['Snooze 5 min', 'Snooze 20 min'] });
  const until = () => page.evaluate(() => new Promise<number>((ok) => { const q = indexedDB.open('oodai'); q.onsuccess = () => { const r = q.result.transaction('settings').objectStore('settings').get('me'); r.onsuccess = () => { q.result.close(); ok((r.result as { snoozeUntil: number }).snoozeUntil); }; }; }));
  await page.waitForTimeout(500); await page.reload();
  await expect.poll(async () => Math.round(((await until()) - Date.now()) / 60_000)).toBe(20);
});
test('without the helper the app keeps working', async ({ page, context }) => {
  await page.clock.install({ time: new Date(new Date().setHours(7, 0, 0, 0)) });
  await connect(page); await context.route('http://localhost:8787/**', (r) => r.abort());
  await page.goto('./#/day'); await page.getByRole('button', { name: 'Start the day' }).click(); await expect(page.getByText('Day planned')).toBeVisible();
  await page.goto('./#/settings/day'); await page.getByRole('button', { name: 'Send a test' }).click(); await expect(page.getByRole('alert')).toContainText('The helper did not answer');
});
test('a mail brief goes through the helper to the routine', async ({ page }) => {
  await connect(page); await page.goto('./#/settings/mail'); await page.getByRole('switch', { name: /Prepare mail drafts/ }).check();
  await page.goto('./#/capture'); await page.getByLabel('What just came up?').fill('Load test script'); await page.getByRole('group', { name: 'File as' }).getByRole('button', { name: 'Deploy' }).click(); await page.getByRole('button', { name: 'Open' }).click();
  await page.locator('#i-who').selectOption('Someone new…'); await page.getByLabel('New person’s name').pressSequentially('Divya'); await page.getByRole('button', { name: 'Mark done' }).click();
  await page.goto('./#/settings/mail'); await page.getByRole('button', { name: 'Send now' }).click(); await expect(page.getByText(/passed to Claude/)).toBeVisible();
  const got = (await (await fetch('http://localhost:8788')).json() as { url: string; text: string }[]).filter((x) => x.url.includes('/fire')); expect(got.at(-1)?.text).toContain('Load test script');
});
