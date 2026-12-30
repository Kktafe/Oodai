import { test as base, type Page } from '@playwright/test';

/** Every test starts on Monday 28 December 2026 at 07:00, before the My day pop-up, so results never depend on the hour. */
export const test = base.extend({ context: async ({ context }, use) => { await context.clock.install({ time: new Date('2026-12-28T07:00:00') }); await use(context); } });

/** Fills the planner through the database, using sample names only. */
export async function seed(page: Page, theme: 'kanchi' | 'standard' = 'kanchi'): Promise<void> {
  await page.goto('./#/today');
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.evaluate(async (th) => {
    const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const now = Date.now(), r = (id: string) => ({ id, updatedAt: now });
    const item = (id: string, aspect: string, title: string, personId: string, due: string, more: object = {}) => ({ ...r(id), title, topicId: 't1', aspect, personId, due, confidence: 80, direction: ['deploy', 'redirect', 'prompt'].includes(aspect) ? 'they-owe' : 'i-owe', step: 1, fields: {}, agentId: '', agentResult: '', promptAt: '', tone: 2, prompts: 1, doneAt: null, createdAt: now, ...more });
    const topic = (id: string, title: string, origin: string, due: string) => ({ ...r(id), title, origin, assignedBy: 'Boss', due, closing: 'All partners moved for 7 days with no rollback.', bossKnowsAt: null, credit: 'Divya, Joseph', closedAt: null, createdAt: now });
    const rows: Record<string, object[]> = {
      topics: [topic('t1', 'Payments gateway migration', 'assigned', day(17)), topic('t2', 'EU data residency blueprint', 'own', ''), topic('t3', 'School admission', 'personal', day(9))],
      people: [['p1', 'Raghavan', 'boss'], ['p2', 'Meera', 'pmo'], ['p3', 'Anil', 'peer'], ['p4', 'Divya', 'colleague'], ['p5', 'Lucia', 'virtual'], ['p6', 'Nordlys Consulting', 'partner']].map(([id, name, persona]) => ({ ...r(id!), name, persona, note: '', timeZone: id === 'p5' ? 'Europe/Lisbon' : '' })),
      items: [item('i1', 'commit', 'Send gateway options paper', 'p1', day(0)), item('i2', 'meet', 'Integration review', 'p2', day(1)), item('i3', 'deploy', 'Load test script', 'p4', day(2)), item('i4', 'prompt', 'Interface list', 'p3', day(0)), item('i5', 'redirect', 'Partner sign-on queries', 'p3', day(3)), item('i6', 'support', 'Dependency list', 'p2', day(4)), item('i7', 'template', 'Partner checklist', 'p4', ''), item('i8', 'commit', 'Cost view', 'p2', day(0), { doneAt: now }), item('i10', 'deploy', 'Connector build', 'p6', day(6)), item('i11', 'commit', 'Collect the forms', '', day(1), { topicId: 't3' }), item('i9', '', 'Ask about token refresh', '', '', { topicId: '' })],
    };
    const db = await new Promise<IDBDatabase>((ok, no) => { const q = indexedDB.open('oodai'); q.onsuccess = () => ok(q.result); q.onerror = () => no(new Error('open')); });
    await new Promise<void>((ok, no) => {
      const tx = db.transaction([...Object.keys(rows), 'settings'], 'readwrite');
      for (const [t, list] of Object.entries(rows)) for (const x of list) tx.objectStore(t).put(x);
      const s = tx.objectStore('settings'), g = s.get('me');
      g.onsuccess = () => s.put({ ...(g.result as object), theme: th });
      tx.oncomplete = () => ok(); tx.onerror = () => no(new Error('seed'));
    });
    db.close();
  }, theme);
  await page.reload();
  await page.getByRole('heading', { level: 1 }).waitFor();
}
export const PAGES = ['today', 'capture', 'topics', 'topic/t1', 'edit/t1', 'topic/t3', 'edit/t3', 'item/i1', 'item/i3', 'item/i10', 'nudge/i4', 'day', 'day/close', 'day/2026-12-29', 'replan/2026-12-28', 'settings/day', 'settings/mail', 'settings/speech', 'settings/sync', 'mentor', 'people', 'person/p5', 'templates', 'plan/tpl-decision', 'review', 'settings', 'settings/profile', 'settings/appearance', 'settings/pleats', 'settings/agents', 'settings/backup', 'settings/privacy'];
