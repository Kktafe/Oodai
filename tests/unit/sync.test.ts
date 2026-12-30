import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answer, fakeRepo, KEY, type FakeRepo } from '../github';

let repo: FakeRepo; const asked: string[] = [];
beforeEach(() => {
  repo = fakeRepo(); asked.length = 0; localStorage.clear();
  vi.stubGlobal('fetch', (url: string, o: RequestInit) => {
    asked.push(`${o.method} ${url}`); const a = answer(repo, o.method!, url, (o.headers as Record<string, string>).Authorization, (o.body as string) ?? null);
    return Promise.resolve(new Response(JSON.stringify(a.json), { status: a.status }));
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

/** Each device has its own database and its own copy of the app. Only one is awake at a time, as they share one test process. */
function device() {
  const idb = new IDBFactory(); let app!: Awaited<ReturnType<typeof boot>>;
  async function boot() {
    vi.stubGlobal('indexedDB', idb); vi.resetModules();
    const store = await import('../../src/data/store'), db = await import('../../src/data/db'), make = await import('../../src/domain/defaults'), sync = await import('../../src/remote/sync');
    await store.load(); return { store, db, make, sync };
  }
  const wake = async () => { app = await boot(); if (await app.db.getKept('sync')) { const k = await app.db.getKept<{ repo: string }>('sync'); expect(k!.repo).toBe('me/data'); } await app.sync.startSync(); await app.sync.syncNow().catch(() => undefined); return app; };
  return { open: async () => (app = await boot()), wake, get app() { return app; } };
}
const PW = 'a long enough password', join = (a: { sync: typeof import('../../src/remote/sync') }, pw = PW) => a.sync.joinSync('https://github.com/me/data', KEY, pw);
const titles = (a: { store: typeof import('../../src/data/store') }) => a.store.getData().topics.map((t) => t.title).sort();

/** A phone and a laptop that already share one topic. */
async function pair() {
  const phone = device(), laptop = device();
  const p = await phone.open(); p.store.put('topics', p.make.newTopic({ id: 't1', title: 'Gateway' })); p.store.patchSettings({ profileName: 'Sam', captureDraft: 'half' }); p.store.remove('agents', 'agent-4'); await join(p);
  const l = await laptop.open(); l.store.patchSettings({ theme: 'standard' }); l.store.put('topics', l.make.newTopic({ id: 't2', title: 'Laptop idea' })); await join(l);
  return { phone, laptop };
}

describe('sync', { timeout: 60_000 }, () => {
  it('sends only a locked file, to one repository', async () => {
    const { phone } = await pair(); await phone.wake();
    for (const s of repo.saves) { expect(s).not.toMatch(/Gateway|Sam|Laptop|github_pat|password/); expect(JSON.parse(s)).toMatchObject({ app: 'oodai-sync', locked: { rounds: 600_000 } }); }
    expect(asked.every((a) => /^(GET|PUT) https:\/\/api\.github\.com\/repos\/me\/data(\/contents\/oodai\.json|\/git\/blobs\/\w+)?$/.test(a))).toBe(true);
  });
  it('joins a second device without losing either side, and keeps device settings apart', async () => {
    const { phone, laptop } = await pair(), l = laptop.app;
    expect(titles(l)).toEqual(['Gateway', 'Laptop idea']); expect(l.store.getSettings()).toMatchObject({ profileName: 'Sam', theme: 'standard', captureDraft: '' });
    expect(l.store.getData().agents.map((a) => a.name)).toEqual(['Alpha', 'K', 'Quick']); // an untouched starter that was deleted elsewhere does not return
    const p = await phone.wake(); expect(titles(p)).toEqual(['Gateway', 'Laptop idea']); expect(p.store.getSettings()).toMatchObject({ theme: 'kanchi', captureDraft: 'half' });
    const n = repo.saves.length; await p.sync.syncNow(); await laptop.wake(); expect(repo.saves).toHaveLength(n); // nothing new, nothing sent
  });
  it('carries edits and deletions, and the later edit wins', async () => {
    const { phone, laptop } = await pair(); let p = await phone.wake();
    p.store.patch('topics', 't1', { title: 'Phone edit' }); p.store.remove('topics', 't2'); await p.sync.syncNow();
    let l = await laptop.wake(); expect(titles(l)).toEqual(['Phone edit']);
    p = await phone.open(); p.store.patch('topics', 't1', { title: 'Older' }); await p.store.flush(); await new Promise((r) => setTimeout(r, 5));
    l = await laptop.open(); l.store.patch('topics', 't1', { title: 'Newer' }); await l.sync.startSync(); await l.sync.syncNow();
    p = await phone.wake(); expect(titles(p)).toEqual(['Newer']);
  });
  it('keeps an edited entry that the other device deleted, and items of a deleted topic', async () => {
    const { phone, laptop } = await pair(); let p = await phone.wake();
    p.store.remove('topics', 't1'); p.store.remove('topics', 't2'); await p.sync.syncNow();
    const l = await laptop.open(); l.store.patch('topics', 't2', { title: 'Still wanted' }); l.store.put('items', l.make.newItem({ id: 'i1', title: 'Added late', topicId: 't1' })); await l.sync.startSync(); await l.sync.syncNow();
    p = await phone.wake(); expect(titles(p)).toEqual(['Still wanted']); expect(p.store.getData().items).toMatchObject([{ title: 'Added late', topicId: '' }]);
  });
  it('combines again when the other device saved in between', async () => {
    const { phone, laptop } = await pair(); let p = await phone.wake(); const old = repo.file!;
    p.store.put('topics', p.make.newTopic({ title: 'From phone' })); await p.sync.syncNow(); const newer = repo.file!;
    const l = await laptop.open(); repo.file = old; repo.before = () => { repo.file = newer; }; l.store.put('topics', l.make.newTopic({ title: 'From laptop' })); await l.sync.startSync(); await l.sync.syncNow();
    expect(titles(l)).toEqual(['From laptop', 'From phone', 'Gateway', 'Laptop idea']); p = await phone.wake(); expect(titles(p)).toHaveLength(4);
  });
  it('refuses a public repository, one with Pages, a broad key and a wrong password, and sends nothing', async () => {
    const d = device(), a = await d.open();
    repo.private = false; await expect(join(a)).rejects.toThrow('public'); repo.private = true; repo.pages = true; await expect(join(a)).rejects.toThrow('Pages'); repo.pages = false;
    await expect(a.sync.joinSync('me/data', `ghp_${'a'.repeat(36)}`, PW)).rejects.toThrow('all your repositories');
    for (const bad of ['me', '../data', 'me/..', 'me/data/contents', 'https://evil.test/me/data']) await expect(a.sync.joinSync(bad, KEY, PW), bad).rejects.toThrow('owner/name');
    expect(repo.saves).toEqual([]); await join(a); const b = await device().open(); await expect(join(b, 'not the password')).rejects.toThrow('does not open'); expect(b.sync.syncState().repo).toBe('');
    const again = await d.open(), n = repo.saves.length; repo.private = false; again.store.put('topics', again.make.newTopic({ title: 'x' })); await again.sync.startSync(); await expect(again.sync.syncNow()).rejects.toThrow('public'); expect(repo.saves).toHaveLength(n);
  });
  it('changes nothing here when the copy is damaged, weakly locked or newer', async () => {
    const { phone } = await pair(), p = await phone.wake(), good = repo.file!.text, f = JSON.parse(good) as { version: number; locked: { rounds: number; data: string } };
    const before = JSON.stringify(p.store.getData()), n = repo.saves.length;
    for (const [text, need] of [['{oops', 'repo'], [JSON.stringify({ ...f, locked: { ...f.locked, rounds: 1 } }), 'repo'], [JSON.stringify({ ...f, version: 2 }), 'update'], [JSON.stringify({ ...f, locked: { ...f.locked, data: `AAAA${f.locked.data.slice(4)}` } }), 'password']] as const) {
      repo.file!.text = text; await expect(p.sync.syncNow()).rejects.toThrow(); expect(p.sync.syncState().need).toBe(need);
    }
    expect(JSON.stringify(p.store.getData())).toBe(before); expect(repo.saves).toHaveLength(n); repo.file!.text = good; await p.sync.syncNow(); expect(p.sync.syncState()).toMatchObject({ need: '', error: '' });
  });
  it('asks before most of the copy would go, and can bring it back', async () => {
    const d = device(), a = await d.open(); for (let i = 0; i < 40; i++) a.store.put('topics', a.make.newTopic({ title: `T${i}` })); await join(a);
    for (const t of a.store.getData().topics) a.store.remove('topics', t.id);
    await expect(a.sync.syncNow()).rejects.toThrow('missing on this device'); expect(a.sync.syncState().need).toBe('choose');
    await a.sync.syncNow('copy'); expect(titles(a)).toHaveLength(40);
    for (const t of a.store.getData().topics) a.store.remove('topics', t.id); await a.sync.syncNow('here'); expect((await d.wake()).store.getData().topics).toHaveLength(0);
  });
  it('deletes nothing when an old version was put back', async () => {
    const { phone, laptop } = await pair(); let p = await phone.wake(); const old = { ...repo.file! }; p.store.put('topics', p.make.newTopic({ title: 'Later work' })); await p.sync.syncNow();
    repo.file = old; p = await phone.wake(); expect(titles(p)).toContain('Later work'); expect(titles(await laptop.wake())).toContain('Later work');
  });
  it('can undo what came in, on both devices', async () => {
    const { phone, laptop } = await pair(); let p = await phone.wake(); p.store.patch('topics', 't1', { title: 'Mistake' }); await p.sync.syncNow();
    const l = await laptop.wake(); expect(titles(l)).toContain('Mistake'); expect(l.sync.syncState().undo).toBeGreaterThan(0); await l.sync.undoSync(); expect(titles(l)).toEqual(['Gateway', 'Laptop idea']); await l.sync.syncNow();
    p = await phone.wake(); expect(titles(p)).toEqual(['Gateway', 'Laptop idea']);
  });
  it('changes the password, and the other device asks for it', async () => {
    const { phone, laptop } = await pair(), p = await phone.wake(); await p.sync.changePassword('another long password'); p.store.put('topics', p.make.newTopic({ title: 'After' })); await p.sync.syncNow();
    const l = await laptop.wake(); expect(l.sync.syncState().need).toBe('password'); await expect(l.sync.enterPassword(PW)).rejects.toThrow('does not open'); await l.sync.enterPassword('another long password'); expect(titles(l)).toContain('After'); expect(l.sync.syncState().need).toBe('');
  });
  it('says so when the key expired, keeps working, and forgets the key when turned off', async () => {
    const { phone } = await pair(), p = await phone.wake(); repo.status = 401; await expect(p.sync.syncNow()).rejects.toThrow('expired'); expect(p.sync.syncState().need).toBe('key'); p.store.put('topics', p.make.newTopic({ title: 'Offline' }));
    repo.status = 0; repo.big = true; await p.sync.newKey(KEY); expect(p.sync.syncState().need).toBe(''); const n = asked.length;
    await p.sync.leaveSync(); expect(await p.db.getKept('sync')).toBeUndefined(); await p.sync.syncNow(); expect(asked).toHaveLength(n); expect(titles(p)).toContain('Offline');
  });
  it('never puts the key or password in a backup', async () => { const { phone } = await pair(); await phone.open(); const { makeBackup } = await import('../../src/data/backup'); expect(await makeBackup(phone.app.store.getData())).not.toMatch(/github_pat|me\/data|long enough/); });
});
