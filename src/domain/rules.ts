import { addWorkDays, dayOf, today } from './dates';
import { aspectOf } from './metadata';
import type { Item, MentorNote, Person, Topic } from './types';

export const MAX_TONE = 4;
export const TONES = ['Helpful', 'Specific', 'Options', 'Escalate'] as const;
export const MENTOR_CHECKS = [
  'My boss already knows this news', 'It is a lesson or a question, not status',
  'I name my boss and the team in it', 'I would be fine if my boss read it',
] as const;

export const isOpen = (i: Item): boolean => i.doneAt === null;
/** The day an item needs attention: the earlier of its due date and its next prompt. */
export const nextDay = (i: Item): string => [i.due, i.promptAt].filter(Boolean).sort()[0] ?? '';
const byDay = (a: Item, b: Item) => (nextDay(a) || '9999').localeCompare(nextDay(b) || '9999') || a.createdAt - b.createdAt;

export interface TodayList { unsorted: Item[]; now: Item[]; waiting: Item[]; later: Item[] }
export function todayList(items: Item[], topics: Topic[], day = today()): TodayList {
  const closed = new Set(topics.filter((t) => t.closedAt !== null).map((t) => t.id));
  const open = items.filter((i) => isOpen(i) && !closed.has(i.topicId)).sort(byDay);
  const sorted = open.filter((i) => i.aspect);
  const isNow = (i: Item) => { const d = nextDay(i); return d !== '' && d <= day; };
  return {
    unsorted: open.filter((i) => !i.aspect),
    now: sorted.filter(isNow),
    waiting: sorted.filter((i) => !isNow(i) && i.direction === 'they-owe'),
    later: sorted.filter((i) => !isNow(i) && i.direction === 'i-owe'),
  };
}

/** Own ideas need the boss to hear first; assigned work came from the boss. */
export const needsBoss = (t: Topic): boolean => t.closedAt === null && t.origin === 'own' && t.bossKnowsAt === null;

export interface Kept { kept: number; total: number }
/** Finished commitments in the month of `day` that had a due date, and how many were on time. */
export function promisesKept(items: Item[], day = today()): Kept {
  const month = day.slice(0, 7);
  const done = items.filter((i) => i.aspect === 'commit' && i.due && i.doneAt !== null && dayOf(new Date(i.doneAt)).startsWith(month));
  return { kept: done.filter((i) => dayOf(new Date(i.doneAt!)) <= i.due).length, total: done.length };
}

export const balance = (p: Person, items: Item[]): { iOwe: number; theyOwe: number } => {
  const mine = items.filter((i) => isOpen(i) && i.personId === p.id);
  return { iOwe: mine.filter((i) => i.direction === 'i-owe').length, theyOwe: mine.filter((i) => i.direction === 'they-owe').length };
};

export const mentorReady = (n: MentorNote): boolean => n.text.trim() !== '' && MENTOR_CHECKS.every((_, i) => n.checks[i] === true);
export function mentorMessage(n: MentorNote): string {
  if (!n.text.trim()) return 'Write your lesson or question first.';
  if (!n.checks[0]) return 'Hold on: tell your boss first.';
  const left = MENTOR_CHECKS.filter((_, i) => !n.checks[i]).length;
  if (left) return left === 1 ? 'One check left.' : `${left} checks left.`;
  return 'Ready. Share what you learned with your boss after.';
}

/** After a prompt goes out: wait three working days, then use the next tone. */
export const afterPrompt = (i: Item, day = today()): Partial<Item> => ({
  prompts: i.prompts + 1, tone: Math.min(MAX_TONE, i.tone + 1), promptAt: addWorkDays(day, 3),
});

export const doneChanges = (i: Item, now = Date.now()): Partial<Item> => ({
  doneAt: now, step: i.aspect ? aspectOf(i.aspect).flow.length - 1 : 0,
});
