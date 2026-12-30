/** All planner dates are local calendar days written as YYYY-MM-DD. */
const pad = (n: number) => String(n).padStart(2, '0');
export const dayOf = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = (): string => dayOf(new Date());
export const isDay = (s: string): boolean => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(+m[1]!, +m[2]! - 1, +m[3]!);
  return dayOf(d) === s;
};
const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y!, m! - 1, d); };
export const addDays = (s: string, n: number): string => { const d = parse(s); d.setDate(d.getDate() + n); return dayOf(d); };
export const addWorkDays = (s: string, n: number): string => {
  let day = s, left = n;
  while (left > 0) { day = addDays(day, 1); const w = parse(day).getDay(); if (w !== 0 && w !== 6) left--; }
  return day;
};
export const isTime = (s: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
/** The moment of a clock time on a day, in the phone's own time zone. */
export const momentOf = (day: string, time: string): number => { const d = parse(day), [h, m] = time.split(':').map(Number); d.setHours(h!, m, 0, 0); return d.getTime(); };
export const isWeekend = (s: string): boolean => [0, 6].includes(parse(s).getDay());
export const daysBetween = (a: string, b: string): number => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5);
export const label = (s: string, now = today()): string => {
  if (!s) return '';
  const n = daysBetween(now, s);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n < 0) return n === -1 ? '1 day late' : `${-n} days late`;
  if (n < 7) return parse(s).toLocaleDateString('en-GB', { weekday: 'short' });
  return parse(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};
export const shortDay = (s: string): string => parse(s).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
export const longDay = (s: string): string => parse(s).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
/** Monday of the week that holds the day. */
export const weekOf = (s: string): string => addDays(s, -((parse(s).getDay() + 6) % 7));
export const stamp = (t: number): string =>
  new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
