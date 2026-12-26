import { beforeEach, describe, expect, it, vi } from 'vitest';

const JOURNAL = 'topic-planner.journal';
/** A fresh copy of the modules acts like closing and opening the app. */
async function open() {
  vi.resetModules();
  const store = await import('../../src/data/store'), db = await import('../../src/data/db'), backup = await import('../../src/data/backup'), make = await import('../../src/domain/defaults');
  await store.load();
  return { store, db, backup, make };
}
beforeEach(async () => { const { store } = await open(); await store.eraseAll(); localStorage.clear(); });

describe('auto-save', () => {
  it('keeps text typed a moment before the app is killed', async () => {
    const a = await open();
    a.store.patchSettings({ captureDraft: 'half a sen' });
    expect(localStorage.getItem(JOURNAL)).toContain('half a sen'); // before any database write
    const b = await open();
    expect(b.store.getSettings().captureDraft).toBe('half a sen');
    expect(localStorage.getItem(JOURNAL)).toBeNull();
  });
  it('writes to the database by itself', async () => {
    const a = await open(), t = a.store.put('topics', a.make.newTopic({ title: 'Gateway' }));
    await vi.waitFor(async () => expect((await a.db.readAll()).topics).toHaveLength(1));
    a.store.patch('topics', t.id, { title: 'Gateway 2' }); await a.store.flush();
    expect((await a.db.readAll()).topics).toMatchObject([{ title: 'Gateway 2' }]);
    a.store.remove('topics', t.id); await a.store.flush();
    expect((await open()).store.getData().topics).toHaveLength(0);
  });
  it('keeps a change made while a save is running', async () => {
    const a = await open(); a.store.patchSettings({ captureDraft: 'one' });
    const saving = a.store.flush(); a.store.patchSettings({ captureDraft: 'one two' }); await saving; await a.store.flush();
    expect((await open()).store.getSettings().captureDraft).toBe('one two');
  });
  it('holds on to changes when the database fails', async () => {
    const a = await open(), spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new Error('full'); });
    a.store.patchSettings({ captureDraft: 'safe' }); await a.store.flush();
    expect(localStorage.getItem(JOURNAL)).toContain('safe'); spy.mockRestore(); await a.store.flush();
    expect(localStorage.getItem(JOURNAL)).toBeNull();
  });
  it('ignores a broken journal', async () => { localStorage.setItem(JOURNAL, '{oops'); expect((await open()).store.getData().agents).toHaveLength(4); });
});
describe('restore', () => {
  it('swaps everything and can be undone', async () => {
    const a = await open(); a.store.put('topics', a.make.newTopic({ title: 'Old' })); await a.store.flush();
    await a.backup.restore({ ...a.make.starter(), topics: [a.make.newTopic({ title: 'New' })] });
    expect((await open()).store.getData().topics.map((t) => t.title)).toEqual(['New']);
    const b = await open(); expect(await b.backup.canUndoRestore()).toBe(true); await b.backup.undoRestore();
    expect((await open()).store.getData().topics.map((t) => t.title)).toEqual(['Old']);
  });
  it('erases the undo copy too', async () => { const a = await open(); await a.backup.restore(a.make.starter()); await a.store.eraseAll(); expect(await a.backup.canUndoRestore()).toBe(false); });
});
