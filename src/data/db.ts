import { TABLES, type Data, type TableName } from '../domain/types';

const NAME = 'topic-planner', VERSION = 1;
const failed = (e: DOMException | null, why = 'The planner database did not answer') => new Error(e?.message ?? why, { cause: e });
let opening: Promise<IDBDatabase> | undefined;

/** `keep` holds things that never go in a backup: folder handle, encryption key, undo copy. */
export type Store = TableName | 'keep';
export interface Change { table: TableName; id: string; rec: { id: string } | null }

export function openDb(): Promise<IDBDatabase> {
  return (opening ??= new Promise((ok, no) => {
    const r = indexedDB.open(NAME, VERSION);
    r.onupgradeneeded = () => {
      for (const t of TABLES) if (!r.result.objectStoreNames.contains(t)) r.result.createObjectStore(t, { keyPath: 'id' });
      if (!r.result.objectStoreNames.contains('keep')) r.result.createObjectStore('keep');
    };
    r.onsuccess = () => {
      r.result.onversionchange = () => { r.result.close(); opening = undefined; };
      r.result.onclose = () => { opening = undefined; };
      ok(r.result);
    };
    r.onerror = () => { opening = undefined; no(failed(r.error)); };
  }));
}
const finished = (tx: IDBTransaction) => new Promise<void>((ok, no) => {
  tx.oncomplete = () => ok(); tx.onerror = () => no(failed(tx.error)); tx.onabort = () => no(failed(tx.error, 'Save was stopped'));
});
const ask = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(failed(r.error)); });

export async function readAll(): Promise<Record<TableName, unknown[]>> {
  const tx = (await openDb()).transaction(TABLES);
  const rows = await Promise.all(TABLES.map((t) => ask(tx.objectStore(t).getAll())));
  return Object.fromEntries(TABLES.map((t, i) => [t, rows[i]])) as Record<TableName, unknown[]>;
}
export async function writeChanges(changes: Change[]): Promise<void> {
  if (!changes.length) return;
  const tx = (await openDb()).transaction(TABLES, 'readwrite'), end = finished(tx);
  for (const c of changes) { const s = tx.objectStore(c.table); if (c.rec) s.put(c.rec); else s.delete(c.id); }
  return end;
}
/** All or nothing: if any part fails, the old data stays. */
export async function replaceAll(data: Data): Promise<void> {
  const tx = (await openDb()).transaction(TABLES, 'readwrite'), end = finished(tx);
  for (const t of TABLES) { const s = tx.objectStore(t); s.clear(); for (const r of data[t]) s.put(r); }
  return end;
}
export async function getKept<T>(key: string): Promise<T | undefined> {
  return ask((await openDb()).transaction('keep').objectStore('keep').get(key)) as Promise<T | undefined>;
}
export async function setKept(key: string, value: unknown): Promise<void> {
  const tx = (await openDb()).transaction('keep', 'readwrite'), end = finished(tx);
  if (value === undefined) tx.objectStore('keep').delete(key); else tx.objectStore('keep').put(value, key);
  return end;
}
export async function eraseEverything(): Promise<void> {
  const db = await openDb(), all: Store[] = [...TABLES, 'keep'];
  const tx = db.transaction(all, 'readwrite'), end = finished(tx);
  for (const t of all) tx.objectStore(t).clear();
  return end;
}
