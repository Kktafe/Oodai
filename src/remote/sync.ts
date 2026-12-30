import { useEffect, useState } from 'preact/hooks';
import { fromB64, lockLike, lockSmall, makeLock, ROUNDS, saltOf, toB64, unlockSmall, type Lock, type Locked } from '../data/crypto';
import { getKept, setKept } from '../data/db';
import { baseOf, copyOf, merge, prefsOf, sameCopy, SYNCED, type Base, type Copy } from '../data/merge';
import { flush, getData, onChange, swapAll, takeIn } from '../data/store';
import { readData } from '../data/validate';
import type { Data } from '../domain/types';
import { checkPlace, getFile, putFile, readKey, readRepo, Stop, type Need, type Place } from './github';

/**
 * Keeps devices the same through one locked file in the owner's private GitHub repository.
 * Always in this order: read, unlock, combine here, save here, lock, send. The file is replaced only if it is still the one that was read.
 */
/** Raise this whenever a stored field is added, so that an older app never drops it from the copy. */
const FORMAT = 2; // 2: templates hold plain tasks
const APP = 'oodai-sync', QUIET = 45_000, OFTEN = 5 * 60_000;
interface Link extends Place { lock: Lock; base: Base | null; turn: number; at: number }
interface Inside { format: number; turn: number; data: Record<string, unknown>; prefs: Record<string, unknown> }
type Trust = 'copy' | 'here';
export interface SyncState { repo: string; at: number; busy: boolean; error: string; need: Need; undo: number }

let state: SyncState = { repo: '', at: 0, busy: false, error: '', need: '', undo: 0 }, running: Promise<void> | null = null, stopped = 0, seen: Data | null = null, tried = 0, pausedUntil = 0;
let timer: ReturnType<typeof setTimeout> | undefined, problem: (text: string) => void = () => undefined;
const watchers = new Set<() => void>();
const show = (p: Partial<SyncState>) => { state = { ...state, ...p }; watchers.forEach((f) => f()); };
export const onSyncProblem = (f: (text: string) => void): void => { problem = f; };
export const syncState = (): SyncState => state;
export function useSync(): SyncState {
  const [, draw] = useState(0);
  useEffect(() => { const f = () => draw((n) => n + 1); watchers.add(f); f(); return () => { watchers.delete(f); }; }, []);
  return state;
}

const damaged = () => new Stop('The copy on GitHub is damaged. Nothing here was changed. GitHub keeps earlier versions of the file.', 'repo');
function readLocked(text: string): Locked {
  let f: { app?: unknown; version?: unknown; locked?: Partial<Locked> };
  try { f = JSON.parse(text) as typeof f; } catch { throw damaged(); }
  if (f?.app !== APP) throw damaged();
  if (f.version !== 1) throw new Stop('The other device has a newer Oodai. Update this one first.', 'update');
  const l = f.locked;
  // A weaker lock than ours means somebody tampered with the file.
  if (!l || typeof l.salt !== 'string' || typeof l.iv !== 'string' || typeof l.data !== 'string' || !Number.isInteger(l.rounds) || l.rounds! < ROUNDS || l.rounds! > 5_000_000) throw damaged();
  return l as Locked;
}
const wrong = () => new Stop('This password does not open the copy on GitHub.', 'password');
async function openCopy(l: Locked, lock: Lock): Promise<{ copy: Copy; turn: number }> {
  let i: Inside;
  try { i = JSON.parse(await unlockSmall(l, lock)) as Inside; } catch { throw wrong(); }
  if (i.format > FORMAT) throw new Stop('The other device has a newer Oodai. Update this one first.', 'update');
  let d: Data;
  try { d = readData({ ...i.data, settings: [{ ...i.prefs, id: 'me' }] }); } catch { throw damaged(); }
  return { copy: { ...copyOf(d), prefs: prefsOf(d.settings[0]!) }, turn: Number.isSafeInteger(i.turn) ? i.turn : 0 };
}
async function pack(c: Copy, turn: number, lock: Lock): Promise<string> {
  const inside: Inside = { format: FORMAT, turn, data: c.rows, prefs: c.prefs };
  return toB64(JSON.stringify({ app: APP, version: 1, locked: await lockSmall(JSON.stringify(inside), lock) }));
}

async function work(how: { trust?: Trust; lock?: Lock }): Promise<void> {
  const mine = stopped, on = () => { if (mine !== stopped) throw new Stop('Sync was turned off.'); };
  for (let n = 0; n < 4; n++) {
    const link = await getKept<Link>('sync'); on();
    if (!link) return;
    await checkPlace(link);
    const file = await getFile(link, fromB64), locked = file && readLocked(file.text);
    if (locked && locked.salt !== saltOf(link.lock)) throw new Stop('The sync password was changed on another device. Enter the new one here.', 'password');
    const theirs = locked && (await openCopy(locked, link.lock));
    await flush(); on();
    // An older copy than last time (somebody put an old version back): bring together, delete nothing.
    const base = how.trust === 'copy' || (theirs && theirs.turn < link.turn) ? null : link.base;
    let next = copyOf(getData()), done = false;
    if (theirs) {
      let m = merge(getData(), base, theirs.copy);
      const many = SYNCED.reduce((sum, t) => sum + theirs.copy.rows[t].length, 0);
      if (!how.trust && m.gone >= 20 && m.gone * 2 > many) throw new Stop(`${m.gone} of ${many} entries on GitHub are missing on this device. Choose what is right.`, 'choose');
      if (m.changes.length || Object.keys(m.prefs).length) {
        const at = Date.now();
        await setKept('beforeSync', { at, data: getData() }); on();
        m = merge(getData(), base, theirs.copy); // something may have been typed meanwhile
        next = m.next;
        if (!(await takeIn(m.changes, m.prefs))) throw new Stop('This device could not save what came in. Free some space, then try again.');
        on(); show({ undo: at });
      } else next = m.next;
      done = sameCopy(next, theirs.copy) && !how.lock;
    }
    const turn = Math.max(link.turn, theirs?.turn ?? 0) + (done ? 0 : 1), lock = how.lock ?? link.lock;
    if (!done) {
      const content = await pack(next, turn, lock); on();
      if (!(await putFile(link, content, file?.sha))) continue; // another device was faster: read its copy and combine again
    }
    on();
    const at = Date.now();
    await setKept('sync', { ...link, lock, base: baseOf(next), turn, at } satisfies Link);
    show({ at }); return;
  }
  throw new Stop('Another device is saving at the same time. Sync will try again.');
}
/** One run at a time, also across tabs. */
function run(how: Parameters<typeof work>[0] = {}): Promise<void> {
  if (running) return running.catch(() => undefined).then(() => run(how));
  clearTimeout(timer); tried = Date.now(); seen = getData();
  show({ busy: true });
  const locks = (navigator as { locks?: LockManager }).locks;
  running = (locks ? locks.request('oodai-sync', () => work(how)).then(() => undefined) : work(how))
    .then(() => { show({ busy: false, error: '', need: '' }); }, (e: unknown) => {
      const s = e instanceof Stop ? e : new Stop('Sync did not finish. It will try again.');
      if (!state.repo) { show({ busy: false }); throw s; }
      if (s.wait) pausedUntil = Date.now() + s.wait;
      if (s.need && s.need !== state.need) problem(s.message);
      show({ busy: false, error: s.message, need: s.need }); throw s;
    }).finally(() => { running = null; if (state.repo && getData() !== seen && !state.need) { tried = 0; later(); } });
  return running;
}
export const syncNow = (trust?: Trust): Promise<void> => { pausedUntil = 0; return run({ trust }); };
/** Runs by itself only when nothing is wrong that needs the owner. */
const quietly = () => { if (state.repo && !state.need && !running && Date.now() > pausedUntil && navigator.onLine !== false) void run().catch(() => undefined); };
const later = () => { clearTimeout(timer); timer = setTimeout(quietly, QUIET); };

export async function startSync(): Promise<void> {
  const link = await getKept<Link>('sync'), before = await getKept<{ at: number }>('beforeSync');
  seen = getData();
  if (link) show({ repo: link.repo, at: link.at, undo: before?.at ?? 0 });
  onChange(() => { if (state.repo && !running && getData() !== seen) { seen = getData(); tried = 0; later(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden ? tried === 0 : Date.now() - tried > 60_000) quietly(); });
  addEventListener('online', quietly);
  setInterval(() => { if (!document.hidden && Date.now() - tried > OFTEN) quietly(); }, 60_000);
  quietly();
}
/** Joins this device. A copy that is already there is combined with what is here. */
export async function joinSync(repo: string, key: string, password: string): Promise<void> {
  const place: Place = { repo: readRepo(repo), key: readKey(key) };
  await checkPlace(place);
  const file = await getFile(place, fromB64), locked = file && readLocked(file.text);
  const lock = locked ? await lockLike(locked, password) : await makeLock(password);
  if (locked) await openCopy(locked, lock);
  await setKept('sync', { ...place, lock, base: null, turn: 0, at: 0 } satisfies Link);
  show({ repo: place.repo, at: 0, error: '', need: '' });
  await run();
}
async function change(f: (l: Link) => Promise<Link>): Promise<void> {
  await running?.catch(() => undefined);
  const link = await getKept<Link>('sync');
  if (!link) throw new Stop('Sync is off on this device.');
  await setKept('sync', await f(link)); show({ error: '', need: '' });
  await run();
}
export const newKey = (text: string): Promise<void> => change(async (l) => { const n = { ...l, key: readKey(text) }; await checkPlace(n); return n; });
/** After the password was changed on another device. */
export const enterPassword = (password: string): Promise<void> => change(async (l) => {
  const file = await getFile(l, fromB64);
  if (!file) return l;
  const locked = readLocked(file.text), lock = await lockLike(locked, password);
  await openCopy(locked, lock);
  return { ...l, lock };
});
/** Locks the copy anew. Earlier versions on GitHub keep the old password. */
export const changePassword = async (password: string): Promise<void> => run({ lock: await makeLock(password) });
/** Forgets the key and the password here. The copy on GitHub and what is on this device stay. */
export async function leaveSync(): Promise<void> {
  stopped++; clearTimeout(timer);
  show({ repo: '', at: 0, error: '', need: '', undo: 0 });
  await running?.catch(() => undefined);
  await setKept('sync', undefined); await setKept('beforeSync', undefined);
}
/** Back to how this device was before other devices' changes last came in. The other devices follow. */
export async function undoSync(): Promise<void> {
  await running?.catch(() => undefined);
  const old = await getKept<{ at: number; data: unknown }>('beforeSync');
  if (!old) return;
  await setKept('beforeSync', undefined); show({ undo: 0 });
  await swapAll(readData(old.data));
}
