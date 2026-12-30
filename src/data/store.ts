import { useEffect, useState } from 'preact/hooks';
import { defaultSettings, starter } from '../domain/defaults';
import { linkNames } from '../domain/rules';
import { TABLES, type Data, type Settings, type TableName, type Tables } from '../domain/types';
import { eraseEverything, readAll, replaceAll, writeChanges, type Change } from './db';
import { readData, readRecord } from './validate';

/**
 * Auto-save works in two steps, so nothing typed is lost:
 * 1. Each change is written at once to a small journal in localStorage (survives a killed app).
 * 2. Shortly after, or when the app is hidden, it goes to IndexedDB and leaves the journal.
 * On start, anything still in the journal is replayed.
 */
const JOURNAL = 'oodai.journal', DELAY = 300;
export type SaveState = 'saved' | 'saving' | 'failed';

let data: Data = starter();
let saveState: SaveState = 'saved';
const pending = new Map<string, Change>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
let writing: Promise<void> | undefined;
let channel: BroadcastChannel | undefined;

const tell = () => listeners.forEach((f) => f());
const keyOf = (c: { table: string; id: string }) => `${c.table}/${c.id}`;
const setSave = (s: SaveState) => { if (s !== saveState) { saveState = s; tell(); } };

function journal(): void {
  try {
    if (pending.size) localStorage.setItem(JOURNAL, JSON.stringify([...pending.values()]));
    else localStorage.removeItem(JOURNAL);
  } catch { /* storage full or blocked: IndexedDB still saves */ }
}
function apply(c: Change): void {
  const rows = data[c.table] as { id: string }[];
  const at = rows.findIndex((r) => r.id === c.id);
  const next = c.rec ? (at < 0 ? [...rows, c.rec] : rows.map((r, i) => (i === at ? c.rec! : r))) : rows.filter((r) => r.id !== c.id);
  data = { ...data, [c.table]: next };
}
function change(c: Change): void {
  apply(c);
  pending.set(keyOf(c), c);
  journal();
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), DELAY);
  saveState = 'saving';
  tell();
}

export async function flush(): Promise<void> {
  clearTimeout(timer);
  if (writing) await writing.catch(() => undefined);
  if (!pending.size) return;
  const batch = [...pending.values()];
  writing = writeChanges(batch);
  try {
    await writing;
    for (const c of batch) if (pending.get(keyOf(c)) === c) pending.delete(keyOf(c));
    journal();
    channel?.postMessage(batch);
    if (!pending.size) setSave('saved');
  } catch {
    setSave('failed');
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), 3000);
  } finally { writing = undefined; }
}

export async function load(): Promise<void> {
  const raw = await readAll();
  // Only a completely empty planner is new. Anything else is kept, even if its settings are missing.
  if (TABLES.every((t) => !raw[t].length)) { data = starter(); await replaceAll(data); }
  else data = readData(raw);
  try {
    const left = JSON.parse(localStorage.getItem(JOURNAL) ?? '[]') as Change[];
    for (const c of left) {
      if (!TABLES.includes(c.table)) continue;
      const rec = c.rec ? readRecord(c.table, c.rec) : null;
      if (c.rec && !rec) continue;
      const ch = { table: c.table, id: rec?.id ?? c.id, rec };
      apply(ch); pending.set(keyOf(ch), ch);
    }
  } catch { /* an unreadable journal is dropped */ }
  data = linkNames(data);
  await flush();
  if ('BroadcastChannel' in globalThis && !channel) {
    channel = new BroadcastChannel('oodai');
    channel.onmessage = (e: MessageEvent<Change[] | 'reload'>) => {
      if (e.data === 'reload') { pending.clear(); journal(); location.reload(); return; }
      for (const c of e.data) if (!pending.has(keyOf(c))) apply(c);
      tell();
    };
  }
  tell();
}

/** Runs after every change, for parts of the app that are not a screen. */
export const onChange = (f: () => void): void => { listeners.add(f); };
export const getData = (): Data => data;
export const getSettings = (): Settings => data.settings[0] ?? defaultSettings();
export function put<K extends TableName>(table: K, rec: Tables[K]): Tables[K] {
  const next = { ...rec, updatedAt: Date.now() };
  change({ table, id: rec.id, rec: next });
  return next;
}
export function patch<K extends TableName>(table: K, id: string, part: Partial<Tables[K]>): void {
  const cur = (data[table] as Tables[K][]).find((r) => r.id === id);
  if (cur) put(table, { ...cur, ...part });
}
export const patchSettings = (part: Partial<Settings>): void => { put('settings', { ...getSettings(), ...part }); };
export const remove = (table: TableName, id: string): void => change({ table, id, rec: null });

/** Takes in what another device changed, with its times as they are. False if this device could not save it. */
export async function takeIn(changes: Change[], part: Partial<Settings>): Promise<boolean> {
  for (const c of [...changes, ...(Object.keys(part).length ? [{ table: 'settings' as const, id: 'me', rec: { ...getSettings(), ...part } }] : [])]) { apply(c); pending.set(keyOf(c), c); }
  journal(); tell();
  await flush();
  return saveState !== 'failed';
}
/** Swap everything, as a restore does. */
export async function swapAll(next: Data): Promise<void> {
  await flush();
  await replaceAll(next);
  pending.clear(); journal();
  data = linkNames(next); saveState = 'saved';
  channel?.postMessage('reload');
  tell();
}
export async function eraseAll(): Promise<void> {
  clearTimeout(timer);
  await writing?.catch(() => undefined);
  await eraseEverything();
  pending.clear(); journal();
  data = starter();
  await replaceAll(data);
  saveState = 'saved';
  channel?.postMessage('reload');
  tell();
}

export function useStore(): { data: Data; settings: Settings; save: SaveState } {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set((n) => n + 1); listeners.add(f); f(); return () => { listeners.delete(f); }; }, []);
  return { data, settings: getSettings(), save: saveState };
}
