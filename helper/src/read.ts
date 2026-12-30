import type { DayState, PushAddress } from '../../shared/api';
import { isZone } from '../../shared/clock';
import { isPushHost, unb64 } from './push';

/** Nothing from outside is trusted. Each reader returns a clean copy or null. */
const obj = (v: unknown): Record<string, unknown> | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const time = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const day = (v: unknown): v is string => v === '' || (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)));
const size = (v: unknown, n: number): v is string => { try { return typeof v === 'string' && v.length < 200 && unb64(v).length === n; } catch { return false; } };
const DAY = 864e5;

export function readState(v: unknown, now: number): DayState | null {
  const o = obj(v), t = obj(o?.times);
  if (!o || !t || typeof t.on !== 'boolean' || !time(t.morning) || !time(t.evening) || typeof t.zone !== 'string' || !isZone(t.zone) || !day(o.planned) || !day(o.closed) || typeof o.until !== 'number' || !Number.isFinite(o.until)) return null;
  // A day in the far future, sent by a phone with a wrong clock, must not silence the alerts for good.
  const limit = new Date(now + 2 * DAY).toISOString().slice(0, 10), sane = (d: string) => (d <= limit ? d : '');
  return { times: { on: t.on, morning: t.morning, evening: t.evening, zone: t.zone }, until: Math.min(Math.max(0, o.until), now + 2 * DAY), planned: sane(o.planned), closed: sane(o.closed) };
}
export function readAddress(v: unknown): PushAddress | null {
  const o = obj(v);
  return o && typeof o.endpoint === 'string' && o.endpoint.length < 1000 && isPushHost(o.endpoint) && size(o.p256dh, 65) && size(o.auth, 16) ? { endpoint: o.endpoint, p256dh: o.p256dh, auth: o.auth } : null;
}
export const readField = (v: unknown, k: string): unknown => obj(v)?.[k];
