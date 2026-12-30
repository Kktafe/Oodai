import { addDays, dayOf, isWeekend, shortDay, momentOf, today } from './dates';
import { newDay } from './defaults';
import { isOpen, isSorted, isPersonal, nextDay, workItems } from './rules';
import type { Block, Data, DayKind, DayPlan, Item, Person, Settings, Topic } from './types';

export const planOf = (days: DayPlan[], day: string): DayPlan => days.find((d) => d.id === day) ?? newDay(day, { updatedAt: 0 });
/** What the day really is, with the weekend filled in. */
export const kindOf = (days: DayPlan[], day: string): Exclude<DayKind, ''> | 'off' => planOf(days, day).kind || (isWeekend(day) ? 'off' : 'work');
export const KIND_NAME: Record<Exclude<DayKind, ''> | 'off', string> = { work: 'Work day', am: 'Leave in the morning', pm: 'Leave in the afternoon', leave: 'On leave', holiday: 'Public holiday', off: 'Weekend' };
const worksAt = (kind: ReturnType<typeof kindOf>, hour: number) => kind === 'work' || (kind === 'am' && hour >= 13) || (kind === 'pm' && hour < 13);
/** True when at least part of the day is for work. */
export const isWorkday = (days: DayPlan[], day: string): boolean => ['work', 'am', 'pm'].includes(kindOf(days, day));
export function workdayAfter(days: DayPlan[], day: string): string { let d = addDays(day, 1); for (let n = 0; n < 400 && !isWorkday(days, d); n++) d = addDays(d, 1); return d; }
export function workdayBefore(days: DayPlan[], day: string): string { let d = addDays(day, -1); for (let n = 0; n < 400 && !isWorkday(days, d); n++) d = addDays(d, -1); return d; }

/* ---- Planning the hours ---- */
export const hoursOf = (s: Pick<Settings, 'hourFrom' | 'hourTo'>, blocks: Block[]): number[] => {
  const all = [...blocks.map((b) => b.hour), s.hourFrom, s.hourTo - 1], from = Math.min(...all), to = Math.max(...all);
  return Array.from({ length: to - from + 1 }, (_, n) => from + n);
};
export const onLeave = (days: DayPlan[], day: string, hour: number): boolean => { const k = kindOf(days, day); return ['am', 'pm', 'leave', 'holiday'].includes(k) && !worksAt(k, hour) && (k === 'leave' || k === 'holiday' || (k === 'am' ? hour < 13 : hour >= 13)); };
export function setBlock(blocks: Block[], hour: number, to: Omit<Block, 'hour'> | null): Block[] {
  return [...blocks.filter((b) => b.hour !== hour), ...(to ? [{ hour, ...to }] : [])].sort((a, b) => a.hour - b.hour);
}
/** Open work that wants attention on this day or is late, and has no hour yet. */
export function unplaced(d: Data, day: string): Item[] {
  const closed = new Set(d.topics.filter((t) => t.closedAt !== null).map((t) => t.id)), blocks = planOf(d.days, day).blocks;
  const has = (i: Item) => blocks.some((b) => (b.kind === 'item' ? b.ref === i.id : b.ref === i.topicId));
  return workItems(d.items, d.topics).filter((i) => isOpen(i) && isSorted(i) && !closed.has(i.topicId) && nextDay(i) !== '' && nextDay(i) <= day && !has(i)).sort((a, b) => nextDay(a).localeCompare(nextDay(b)));
}
/** Free working hours, from `after` onwards. */
export function freeHours(d: Data, s: Settings, day: string, after = 0): number[] {
  const p = planOf(d.days, day), k = kindOf(d.days, day);
  return hoursOf(s, []).filter((h) => h >= after && worksAt(k, h) && !p.blocks.some((b) => b.hour === h));
}
/** Puts waiting work into the free hours, most urgent first. Nothing already placed is moved. */
export function fillDay(d: Data, s: Settings, day: string, after = 0): Block[] {
  const free = freeHours(d, s, day, after), todo = unplaced(d, day);
  return todo.slice(0, free.length).reduce((b, i, n) => setBlock(b, free[n]!, { kind: 'item', ref: i.id }), planOf(d.days, day).blocks);
}
export interface Focus { title: string; item?: Item; topic?: Topic; personal: boolean }
export function focusOf(d: Data, b: Block): Focus | null {
  const item = b.kind === 'item' ? d.items.find((i) => i.id === b.ref) : undefined, topic = d.topics.find((t) => t.id === (item ? item.topicId : b.kind === 'topic' ? b.ref : ''));
  if (!item && !topic) return null;
  return { title: (item ? item.title : topic!.title) || 'Untitled', item, topic, personal: isPersonal(topic) };
}
export const focusNow = (d: Data, day: string, hour: number): Focus | null => { const b = planOf(d.days, day).blocks.find((x) => x.hour === hour); return b ? focusOf(d, b) : null; };

/* ---- Closing the day ---- */
export const doneOn = (items: Item[], day: string): Item[] => items.filter((i) => i.doneAt !== null && dayOf(new Date(i.doneAt)) === day);
/** What I still owe today or from earlier. Each needs a decision before the day is closed. */
export const leftOver = (d: Data, day: string): Item[] => {
  const closed = new Set(d.topics.filter((t) => t.closedAt !== null).map((t) => t.id));
  return workItems(d.items, d.topics).filter((i) => isOpen(i) && isSorted(i) && !closed.has(i.topicId) && nextDay(i) !== '' && nextDay(i) <= day).sort((a, b) => nextDay(a).localeCompare(nextDay(b)));
};
/** Moves whichever date brought the item here. */
export const moveTo = (i: Item, from: string, to: string): Partial<Item> => ({ ...(i.due && i.due <= from ? { due: to } : {}), ...(i.promptAt && i.promptAt <= from ? { promptAt: to } : {}) });

/* ---- The pop-up ---- */
export type Moment = 'morning' | 'evening';
export function promptDue(d: Data, s: Settings, now = Date.now()): Moment | null {
  if (!s.dayOn || now < s.snoozeUntil || (!d.topics.length && !d.items.length)) return null;
  const day = dayOf(new Date(now)), p = planOf(d.days, day);
  if (now >= momentOf(day, s.evening)) return p.closedAt === null ? 'evening' : null;
  return now >= momentOf(day, s.morning) && p.plannedAt === null ? 'morning' : null;
}
/** The chosen clock time today, or tomorrow when it has already passed. */
export const nextTime = (time: string, now = Date.now()): number => { const day = dayOf(new Date(now)), at = momentOf(day, time); return at > now ? at : momentOf(addDays(day, 1), time); };

/* ---- Leave ---- */
export type Fix = 'before' | 'move' | 'hand' | 'keep';
export const FIX_NAME: Record<Fix, string> = { before: 'Do before', move: 'Move', hand: 'Hand over', keep: 'Keep' };
export interface Affected { item: Item; why: string; fixes: Fix[]; suggest: Fix }
/** What a day away touches: work due that day, meetings, follow-ups, and work due the next working day that loses its preparation time. */
export function affectedBy(d: Data, day: string, from = today()): Affected[] {
  const kind = kindOf(d.days, day);
  if (!['am', 'pm', 'leave', 'holiday'].includes(kind)) return [];
  const next = workdayAfter(d.days, day), prev = workdayBefore(d.days, day), time = prev >= from, half = kind === 'am' || kind === 'pm';
  const closed = new Set(d.topics.filter((t) => t.closedAt !== null).map((t) => t.id)), out: Affected[] = [];
  for (const item of workItems(d.items, d.topics)) {
    if (!isOpen(item) || !isSorted(item) || closed.has(item.topicId)) continue;
    const mine = item.direction === 'i-owe', add = (why: string, suggest: Fix, fixes: Fix[]) => out.push({ item, why, suggest, fixes: fixes.filter((f) => f !== 'before' || time) });
    if (item.due === day && item.aspect === 'meet') add('Meeting while you are away', half ? 'keep' : 'move', ['move', 'hand', 'keep']);
    else if (item.due === day && mine) add('You owe this on that day', half ? 'keep' : time ? 'before' : 'move', ['before', 'move', 'hand', 'keep']);
    else if (item.due === day) add('Somebody delivers to you on that day', 'keep', ['move', 'keep']);
    else if (item.due === next && mine && !half) add('Due right after, with a day less to prepare', time ? 'before' : 'keep', ['before', 'move', 'hand', 'keep']);
    else if (item.promptAt === day) add('Follow-up planned for that day', half ? 'keep' : 'move', ['before', 'move', 'keep']);
  }
  return out.sort((a, b) => nextDay(a.item).localeCompare(nextDay(b.item)));
}
export function applyFix(d: Data, a: Affected, fix: Fix, day: string): Partial<Item> {
  const next = workdayAfter(d.days, day), prev = workdayBefore(d.days, day), i = a.item;
  if (fix === 'hand') return i.aspect === 'redirect' ? {} : { aspect: 'redirect', step: 0, direction: 'they-owe', partnerChecks: [false, false, false] };
  if (fix === 'keep') return {};
  const to = fix === 'before' ? prev : i.due === next ? workdayAfter(d.days, next) : next;
  return i.due === day || i.due === next ? { due: to, ...(i.promptAt === day ? { promptAt: to } : {}) } : { promptAt: to };
}
/** A short, polite line for anyone whose date moved. */
export function moveNote(i: Item, p: Person | undefined, day: string, to: string): string {
  const title = i.title.trim() || 'our item';
  return `Hi${p?.name.trim() ? ` ${p.name.trim()}` : ''}, I am away on ${shortDay(day)}. I suggest we move “${title}” to ${shortDay(to)}. Does that work for you?`;
}
