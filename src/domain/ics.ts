import { addDays } from './dates';

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
/** Calendar lines may hold at most 75 bytes; longer ones continue after a space. */
const fold = (s: string) => {
  const out: string[] = []; let line = '';
  const size = (x: string) => new TextEncoder().encode(x).length;
  for (const ch of s) { if (size(line + ch) > (out.length ? 74 : 75)) { out.push(line); line = ''; } line += ch; }
  return [...out, line].join('\r\n ');
};
/** An all-day calendar entry with an alert at 09:00 on the day. */
export function calendarFile(id: string, title: string, day: string, note: string, now = new Date()): string {
  const d = (s: string) => s.replaceAll('-', '');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Topic Planner//EN', 'BEGIN:VEVENT', `UID:${id}@topic-planner.local`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${d(day)}`, `DTEND;VALUE=DATE:${d(addDays(day, 1))}`,
    `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(note)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, 'TRIGGER;RELATED=START:PT9H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR',
  ].map(fold).join('\r\n') + '\r\n';
}
