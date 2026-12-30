import type { DayState, Moment } from './api';

/** When to ring. Plain functions, so they can run on any server. All clock times are in the phone's own time zone. */
export const REPEAT = 20 * 60_000;
const formats = new Map<string, Intl.DateTimeFormat>();
function parts(at: number, zone: string) {
  let f = formats.get(zone);
  if (!f) formats.set(zone, (f = new Intl.DateTimeFormat('en-CA', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })));
  return Object.fromEntries(f.formatToParts(at).map((p) => [p.type, p.value])) as Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', string>;
}
export const isZone = (z: string): boolean => { try { new Intl.DateTimeFormat('en', { timeZone: z }); return z.length < 60; } catch { return false; } };
export const zonedDay = (at: number, zone: string): string => { const p = parts(at, zone); return `${p.year}-${p.month}-${p.day}`; };
/** The moment when clocks in the zone show this day and time. Right also on days when the clocks change. */
export function zonedMoment(day: string, time: string, zone: string): number {
  const want = Date.parse(`${day}T${time}:00Z`), off = (at: number) => { const p = parts(at, zone); return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`) - at; };
  const first = want - off(want);
  return want - off(first);
}
const plus = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

export function dueAt(s: DayState, at: number): Moment | null {
  const { on, morning, evening, zone } = s.times;
  if (!on || at < s.until) return null;
  const day = zonedDay(at, zone), when = (t: string) => zonedMoment(day, t, zone);
  if (at >= when(evening)) return s.closed < day && at < when(evening < '22:30' ? '23:00' : '23:59') ? 'evening' : null;
  return at >= when(morning) && s.planned < day && s.closed < day ? 'morning' : null;
}
export interface Rung { day: string; moment: Moment; at: number }
/** The next time to ring, or null. An unanswered alert repeats every 20 minutes. */
export function nextRing(s: DayState, now: number, last: Rung | null = null): number | null {
  if (!s.times.on) return null;
  const from = Math.max(now, s.until), today = zonedDay(from, s.times.zone);
  for (let n = 0; n < 3; n++) for (const m of ['morning', 'evening'] as const) {
    const day = plus(today, n);
    let at = Math.max(zonedMoment(day, s.times[m], s.times.zone), from);
    if (last && last.day === day && last.moment === m) at = Math.max(at, last.at + REPEAT);
    if (zonedDay(at, s.times.zone) === day && dueAt(s, at) === m) return at;
  }
  return null;
}
