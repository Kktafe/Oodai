import { addWorkDays, dayOf, today } from './dates';
import { newItem, newTopic } from './defaults';
import { aspectOf } from './metadata';
import { PERSONAS, type Data, type Item, type MentorNote, type Person, type TemplateStep, type Topic } from './types';

export const MAX_TONE = 4;
export const TONES = ['Helpful', 'Specific', 'Options', 'Escalate'] as const;
export const MENTOR_CHECKS = [
  'My boss already knows this news', 'It is a lesson or a question, not status',
  'I name my boss and the team in it', 'I would be fine if my boss read it',
] as const;

export const isOpen = (i: Item): boolean => i.doneAt === null;
/** Plain tasks live in a topic and need no pleat. Only loose captures still have to be sorted. */
export const isSorted = (i: Item): boolean => i.aspect !== '' || i.topicId !== '';
export interface Progress { done: number; total: number; percent: number }
/**
 * How far a topic is: finished entries out of all, whatever their kind, each counting the same. It is worked out from the entries each time and
 * never stored, so it cannot be wrong. 100% only when everything is finished. Null for a topic with nothing in it.
 */
export function progressOf(topicId: string, items: Item[]): Progress | null {
  const all = items.filter((i) => i.topicId === topicId), done = all.filter((i) => !isOpen(i)).length;
  return all.length ? { done, total: all.length, percent: done ? Math.max(1, Math.floor((done / all.length) * 100)) : 0 } : null;
}
/** One task a line. Bullets, numbers and tick boxes from a pasted list are dropped. */
export const taskLines = (text: string): string[] => text.split('\n').map((s) => s.replace(/^\s*(?:[-*•–]\s+|\d{1,3}[.)]\s+)?(?:\[[ xX]?\]\s+)?/, '').trim()).filter(Boolean).slice(0, 100);
/** The day an item needs attention: the earlier of its due date and its next prompt. */
export const nextDay = (i: Item): string => [i.due, i.promptAt].filter(Boolean).sort()[0] ?? '';
const byDay = (a: Item, b: Item) => (nextDay(a) || '9999').localeCompare(nextDay(b) || '9999') || a.createdAt - b.createdAt;

/** The one rule for what is private. Every work list, count, brief and mail goes through it. */
export const isPersonal = (t: Topic | undefined): boolean => t?.origin === 'personal';
export const workTopics = (topics: Topic[]): Topic[] => topics.filter((t) => !isPersonal(t));
export function workItems(items: Item[], topics: Topic[]): Item[] {
  const mine = new Set(topics.filter(isPersonal).map((t) => t.id));
  return items.filter((i) => !mine.has(i.topicId));
}

export interface TodayList { unsorted: Item[]; now: Item[]; waiting: Item[]; later: Item[]; personal: Item[] }
export function todayList(items: Item[], topics: Topic[], day = today()): TodayList {
  const closed = new Set(topics.filter((t) => t.closedAt !== null).map((t) => t.id));
  const all = items.filter((i) => isOpen(i) && !closed.has(i.topicId)).sort(byDay), open = workItems(all, topics), work = new Set(open);
  const sorted = open.filter(isSorted);
  const isNow = (i: Item) => { const d = nextDay(i); return d !== '' && d <= day; };
  return {
    personal: all.filter((i) => !work.has(i)),
    unsorted: open.filter((i) => !isSorted(i)),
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

/** Back to work: the last status would say it is finished. */
export const reopenChanges = (i: Item): Partial<Item> => ({ doneAt: null, step: i.aspect ? Math.min(i.step, 1) : 0 });

/* ---- People ---- */
export const byPersona = (people: Person[]): Person[] =>
  [...people].sort((a, b) => PERSONAS.indexOf(a.persona) - PERSONAS.indexOf(b.persona) || a.name.localeCompare(b.name));
export const namesOf = (ids: string[], people: Person[]): string[] => ids.map((id) => people.find((p) => p.id === id)?.name.trim() ?? '').filter(Boolean);
export const creditNames = (t: Topic, people: Person[]): string => [...namesOf(t.creditIds, people), t.credit.trim()].filter(Boolean).join(', ');

export const splitNames = (s: string): string[] => [...new Set(s.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean))];
/** Names typed before 1.1 become links when they match exactly one person. The rest stay as typed. */
export function linkNames(d: Data): Data {
  const find = (name: string) => { const n = name.trim().toLowerCase(), m = d.people.filter((p) => p.name.trim().toLowerCase() === n); return n && m.length === 1 ? m[0]!.id : ''; };
  if (!d.topics.some((t) => t.assignedBy || t.credit)) return d;
  return { ...d, topics: d.topics.map((t) => {
    const by = t.assignedById ? '' : find(t.assignedBy), parts = splitNames(t.credit), ids = parts.map(find);
    if (!by && !ids.some(Boolean)) return t;
    return { ...t, ...(by ? { assignedById: by, assignedBy: '' } : {}), creditIds: [...new Set([...t.creditIds, ...ids.filter(Boolean)])], credit: ids.some(Boolean) ? parts.filter((_, n) => !ids[n]).join(', ') : t.credit };
  }) };
}

/* ---- Partners: we direct them, so money, contract and the boss come first ---- */
export const PARTNER_CHECKS = ['Budget is approved', 'The contract covers this work', 'My boss agrees'] as const;
const GAPS = ['budget', 'contract', 'boss’s agreement'];
export const needsPartnerChecks = (i: Item, p: Person | undefined): boolean => p?.persona === 'partner' && i.direction === 'they-owe';
export const partnerGaps = (i: Item, p: Person | undefined): string[] => (isOpen(i) && needsPartnerChecks(i, p) ? GAPS.filter((_, n) => !i.partnerChecks[n]) : []);

/* ---- Reusing a topic ---- */
const inOrder = (items: Item[]) => [...items].sort((a, b) => a.createdAt - b.createdAt);
/** A fresh copy: steps, details and people stay; dates, progress and approvals start again. */
export function cloneTopic(t: Topic, items: Item[], now = Date.now()): { topic: Topic; items: Item[] } {
  const topic = newTopic({ title: `${t.title || 'Untitled topic'} (copy)`, origin: t.origin, assignedById: t.assignedById, assignedBy: t.assignedBy, closing: t.closing, creditIds: t.creditIds, credit: t.credit, createdAt: now });
  return { topic, items: inOrder(items).map((i, n) => newItem({ title: i.title, topicId: topic.id, aspect: i.aspect, personId: i.personId, confidence: i.confidence, direction: i.direction, fields: { ...i.fields }, agentId: i.agentId, createdAt: now + n })) };
}
export const stepsOf = (items: Item[]): TemplateStep[] => inOrder(items).map((i) => ({ aspect: i.aspect, title: i.title }));
