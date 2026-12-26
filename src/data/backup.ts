import { dayOf } from '../domain/dates';
import type { Data } from '../domain/types';
import { lockText, unlockText, type Lock, type Locked } from './crypto';
import { getKept, setKept } from './db';
import { flush, getData, getSettings, patchSettings, swapAll } from './store';
import { readData } from './validate';

const APP = 'topic-planner', MAX_BYTES = 50_000_000;
interface BackupFile { app: typeof APP; version: 1; savedAt: string; locked?: Locked; data?: Data }

export const fileName = (d = new Date()): string => `topic-planner-backup-${dayOf(d)}.json`;

export async function makeBackup(data: Data, lock?: Lock): Promise<string> {
  const head = { app: APP, version: 1, savedAt: new Date().toISOString() } as const;
  const file: BackupFile = lock ? { ...head, locked: await lockText(JSON.stringify(data), lock) } : { ...head, data };
  return JSON.stringify(file);
}
export class NeedsPassword extends Error {}
export async function readBackup(text: string, password = ''): Promise<{ data: Data; savedAt: string }> {
  if (text.length > MAX_BYTES) throw new Error('This backup file is too large.');
  let f: BackupFile;
  try { f = JSON.parse(text) as BackupFile; } catch { throw new Error('This is not a planner backup file.'); }
  if (f?.app !== APP) throw new Error('This is not a planner backup file.');
  if (f.version !== 1) throw new Error('This backup was made by a newer version. Update the app first.');
  const savedAt = typeof f.savedAt === 'string' ? f.savedAt : '';
  if (!f.locked) return { data: readData(f.data), savedAt };
  if (!password) throw new NeedsPassword('This backup has a password.');
  return { data: readData(JSON.parse(await unlockText(f.locked, password))), savedAt };
}

/* Folder access exists only in some browsers, so every use is checked at run time. */
type Permission = 'granted' | 'denied' | 'prompt';
type Folder = FileSystemDirectoryHandle & {
  queryPermission?: (o: { mode: 'readwrite' }) => Promise<Permission>;
  requestPermission?: (o: { mode: 'readwrite' }) => Promise<Permission>;
};
type Picker = { showDirectoryPicker?: (o: { id: string; mode: 'readwrite' }) => Promise<Folder> };
export const canPickFolder = (): boolean => typeof (globalThis as Picker).showDirectoryPicker === 'function';
export const savedFolder = (): Promise<Folder | undefined> => getKept<Folder>('folder');
export const savedLock = (): Promise<Lock | undefined> => getKept<Lock>('lock');

export async function pickFolder(): Promise<string> {
  const f = await (globalThis as Picker).showDirectoryPicker!({ id: 'planner-backup', mode: 'readwrite' });
  await setKept('folder', f);
  return f.name;
}
async function allowed(f: Folder, ask: boolean): Promise<boolean> {
  const o = { mode: 'readwrite' } as const;
  if (!f.queryPermission || (await f.queryPermission(o)) === 'granted') return true;
  return ask && (await f.requestPermission?.(o)) === 'granted';
}

export type BackupWay = 'folder' | 'share' | 'download';
const wasCancelled = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

/** Returns how the file was handed over, or null if the user cancelled. */
export async function backUpNow(way: BackupWay): Promise<BackupWay | null> {
  await flush();
  const text = await makeBackup(getData(), await savedLock()), name = fileName();
  if (way === 'folder') {
    const f = await savedFolder();
    if (!f) throw new Error('Choose a folder first.');
    if (!(await allowed(f, true))) throw new Error('Android did not allow this folder. Choose it again.');
    await writeTo(f, name, text);
  } else {
    const file = new File([text], name, { type: 'application/json' });
    // Android's share sheet takes plain text files in more versions than JSON ones.
    const asText = new File([text], name.replace('.json', '.txt'), { type: 'text/plain' });
    const shareable = [file, asText].find((x) => navigator.canShare?.({ files: [x] }));
    if (way === 'share' && shareable) {
      try { await navigator.share({ files: [shareable] }); } catch (e) { if (wasCancelled(e)) return null; throw e; }
    } else { download(file); way = 'download'; }
  }
  patchSettings({ lastBackupAt: Date.now() });
  return way;
}
async function writeTo(f: Folder, name: string, text: string): Promise<void> {
  const h = await f.getFileHandle(name, { create: true }), w = await h.createWritable();
  await w.write(text);
  await w.close();
}
export function download(file: File): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}

/** Runs once a day when the app opens, only if Android still allows the folder. Never asks. */
export async function autoBackup(): Promise<boolean> {
  const s = getSettings();
  if (!s.autoBackup || (s.lastBackupAt && dayOf(new Date(s.lastBackupAt)) === dayOf(new Date()))) return false;
  try {
    const f = await savedFolder();
    if (!f || !(await allowed(f, false))) return false;
    await writeTo(f, fileName(), await makeBackup(getData(), await savedLock()));
    patchSettings({ lastBackupAt: Date.now() });
    return true;
  } catch { return false; }
}

/** Keeps a copy of what was there, so a wrong restore can be undone. */
export async function restore(next: Data): Promise<void> {
  await setKept('beforeRestore', getData());
  await swapAll(next);
}
export const canUndoRestore = async (): Promise<boolean> => (await getKept('beforeRestore')) !== undefined;
export async function undoRestore(): Promise<void> {
  const old = await getKept('beforeRestore');
  if (!old) return;
  await swapAll(readData(old));
  await setKept('beforeRestore', undefined);
}
