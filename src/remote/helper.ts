import type { DayState, Paired, PushAddress } from '../../shared/api';
import { HELPER } from '../app-info';
import { getKept, setKept } from '../data/db';
import { getData, getSettings, onChange, patch, patchSettings, put } from '../data/store';
import { today } from '../domain/dates';
import { newDay } from '../domain/defaults';
import { planOf } from '../domain/day';

/**
 * The only file that uses the network. It tells the helper when to ring. Only a mail brief, when the owner has turned that on, says anything about work or people.
 * If the helper is off or unreachable, everything else works as before.
 */
export interface Link extends Paired { url: string }
const NAMES = { denied: 'Notifications are blocked. Allow them for Oodai in the phone’s settings, then try again.', code: 'That code is not right.', busy: 'Too many tries. Wait a minute.', off: 'The helper did not answer. Check the connection and try again.' };
let link: Link | undefined, sent = '', timer: ReturnType<typeof setTimeout> | undefined;

async function call<T>(path: string, data: object, to: Pick<Link, 'id' | 'key'> | undefined = link): Promise<T> {
  let r: Response;
  try { r = await fetch(HELPER + path, { method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'application/json', ...(to ? { Authorization: `Bearer ${to.id}.${to.key}` } : {}) }, signal: AbortSignal.timeout(path === '/mail' ? 30_000 : 10_000), credentials: 'omit', referrerPolicy: 'no-referrer' }); }
  catch (e) { throw new Error(NAMES.off, { cause: e }); }
  if (r.status === 401) { if (to) { link = undefined; await setKept('helper', undefined); throw new Error('This phone is no longer connected. Connect it again.'); } throw new Error(NAMES.code); }
  if (r.status === 409) throw new Error('The helper has no Claude routine yet. See the guide on GitHub, or use Copy and open Claude.');
  if (r.status === 424) throw new Error('Claude did not accept this. The routine may be paused, or its token has changed.');
  if (r.status === 429) throw new Error(NAMES.busy);
  if (!r.ok) throw new Error(NAMES.off);
  return (r.status === 204 ? undefined : await r.json()) as T;
}
const b64 = (b: ArrayBuffer | null) => btoa(String.fromCharCode(...new Uint8Array(b ?? new ArrayBuffer(0)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function address(push: string, fresh: boolean): Promise<PushAddress> {
  const m = (await navigator.serviceWorker.ready).pushManager, old = await m.getSubscription();
  if (old && fresh) await old.unsubscribe();
  const s = (!fresh && old) || (await m.subscribe({ userVisibleOnly: true, applicationServerKey: push }));
  return { endpoint: s.endpoint, p256dh: b64(s.getKey('p256dh')), auth: b64(s.getKey('auth')) };
}
export const helperReady = (): boolean => HELPER !== '' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const isConnected = (): boolean => link !== undefined;

/** Everything the helper is told. */
export function dayState(): DayState {
  const s = getSettings(), days = getData().days, last = (k: 'plannedAt' | 'closedAt') => days.filter((d) => d[k] !== null).map((d) => d.id).sort().at(-1) ?? '';
  return { times: { on: s.dayOn, morning: s.morning, evening: s.evening, zone: Intl.DateTimeFormat().resolvedOptions().timeZone }, until: s.snoozeUntil, planned: last('plannedAt'), closed: last('closedAt') };
}
/** Another device may have planned the day or snoozed. */
function learn(d: Pick<DayState, 'until' | 'planned' | 'closed'>): void {
  const day = today(), mine = planOf(getData().days, day), at = Date.now();
  const news = { ...(d.planned === day && mine.plannedAt === null ? { plannedAt: at } : {}), ...(d.closed === day && mine.closedAt === null ? { closedAt: at } : {}) };
  if (Object.keys(news).length) { if (mine.updatedAt) patch('days', day, news); else put('days', newDay(day, news)); }
  if (d.until > getSettings().snoozeUntil && d.until > at) patchSettings({ snoozeUntil: d.until });
}
async function sync(): Promise<void> {
  if (!link) return;
  const state = dayState(), text = JSON.stringify(state);
  if (text === sent) return;
  try { learn(await call<DayState>('/day', state)); sent = text; } catch { sent = ''; /* tried again at the next change, or when the app is opened */ }
}
const soon = () => { if (!link) return; clearTimeout(timer); timer = setTimeout(() => void sync(), 1000); };

/** A snooze chosen on the notification is left here by the service worker. */
async function takeSnooze(): Promise<void> {
  const until = await getKept<number>('snoozed');
  if (until === undefined) return;
  await setKept('snoozed', undefined);
  learn({ until, planned: '', closed: '' });
}
export async function startHelper(): Promise<void> {
  if (!helperReady()) return;
  link = await getKept<Link>('helper');
  if (link && link.url !== HELPER) { link = undefined; await setKept('helper', undefined); }
  await takeSnooze();
  onChange(soon);
  const woke = () => { if (!document.hidden) void takeSnooze().then(() => { sent = ''; return sync(); }); };
  document.addEventListener('visibilitychange', woke); addEventListener('online', woke);
  navigator.serviceWorker.addEventListener('message', (e: MessageEvent<{ open?: string }>) => { if (e.data?.open === 'day/plan' || e.data?.open === 'day/close') location.hash = `#/${e.data.open}`; });
  if (!link) return;
  void sync();
  // The browser may have changed the push address since last time.
  if (Notification.permission === 'granted') address(link.push, false).then((a) => call('/address', a)).catch(() => undefined);
}
export async function connect(code: string): Promise<void> {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error(NAMES.denied);
  const p = await call<Paired>('/pair', { code: code.trim() }, undefined);
  try { await call('/address', await address(p.push, true), p); } catch (e) { await call('/unpair', {}, p).catch(() => undefined); throw e; }
  link = { ...p, url: HELPER }; await setKept('helper', link);
  sent = ''; await sync();
}
export async function disconnect(): Promise<void> {
  if (!link) return;
  await call('/unpair', {}).catch(() => undefined);
  link = undefined; sent = ''; await setKept('helper', undefined);
  await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe().catch(() => false);
}
/** Passes the mail brief on. The helper keeps no copy. */
export const sendBrief = (text: string): Promise<unknown> => call('/mail', { text });
export async function sendTest(): Promise<void> { if (!(await call<{ sent: boolean }>('/test', {})).sent) throw new Error('The test could not be delivered. Turn alerts off and on again.'); }
