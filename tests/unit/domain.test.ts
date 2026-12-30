import { describe, expect, it } from 'vitest';
import { agentBrief, safeUrl } from '../../src/domain/brief';
import { addDays, addWorkDays, daysBetween, isDay, label, weekOf } from '../../src/domain/dates';
import { newAgent, newItem, newNote, newPerson, newTopic, starter } from '../../src/domain/defaults';
import { calendarFile } from '../../src/domain/ics';
import { followUp } from '../../src/domain/messages';
import { aspects, personas } from '../../src/domain/metadata';
import { afterPrompt, balance, doneChanges, mentorMessage, mentorReady, needsBoss, promisesKept, todayList, cloneTopic, creditNames, linkNames, partnerGaps, stepsOf, workItems } from '../../src/domain/rules';
import { ASPECTS, PERSONAS } from '../../src/domain/types';
import { pleatAngles } from '../../src/ui/Fan';
import { parseRoute } from '../../src/ui/router';

const DAY = '2026-12-28'; // a Monday
const at = (d: string) => new Date(`${d}T10:00:00`).getTime();

describe('metadata', () => {
  it('covers every pleat and persona', () => {
    expect(aspects.map((a) => a.id)).toEqual([...ASPECTS]);
    expect(Object.keys(personas)).toEqual([...PERSONAS]);
    for (const a of aspects) { expect(Object.keys(a.say).sort()).toEqual([...PERSONAS].sort()); expect(a.flow.length).toBeGreaterThan(2); }
  });
  it('gives every field its own key', () => {
    const keys = aspects.flatMap((a) => a.fields.map((f) => f.key));
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of keys) expect(k).toMatch(/^[a-z]+\.[a-z-]{1,60}$/);
  });
});
describe('dates', () => {
  it('counts across months, years and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(daysBetween('2026-12-28', '2027-01-04')).toBe(7);
  });
  it('skips weekends for working days', () => { expect(addWorkDays('2026-12-31', 3)).toBe('2027-01-05'); });
  it('finds Monday, also from Sunday', () => { expect(weekOf('2027-01-03')).toBe(DAY); expect(weekOf(DAY)).toBe(DAY); });
  it('rejects dates that do not exist', () => { expect(isDay('2026-02-30')).toBe(false); expect(isDay('2026-2-3')).toBe(false); expect(isDay(DAY)).toBe(true); });
  it('names days in plain words', () => {
    expect(label(DAY, DAY)).toBe('Today'); expect(label('2026-12-29', DAY)).toBe('Tomorrow'); expect(label('2026-12-27', DAY)).toBe('1 day late'); expect(label('2026-12-25', DAY)).toBe('3 days late');
  });
});
describe('today list', () => {
  const t = newTopic({ closedAt: 1 });
  const due = newItem({ aspect: 'commit', due: DAY }), late = newItem({ aspect: 'commit', due: '2026-12-20' }), wait = newItem({ aspect: 'deploy', due: '2027-01-05' });
  const nudge = newItem({ aspect: 'prompt', due: '2027-01-05', promptAt: DAY }), raw = newItem(), later = newItem({ aspect: 'meet' });
  const hidden = newItem({ aspect: 'commit', due: DAY, topicId: t.id }), done = newItem({ aspect: 'commit', due: DAY, doneAt: 1 });
  const l = todayList([due, late, wait, nudge, raw, later, hidden, done], [t], DAY);
  it('puts late work first and includes follow-ups that are due', () => { expect(l.now[0]).toBe(late); expect(new Set(l.now)).toEqual(new Set([late, due, nudge])); });
  it('separates waiting, later and unsorted', () => { expect(l.waiting).toEqual([wait]); expect(l.later).toEqual([later]); expect(l.unsorted).toEqual([raw]); });
});
describe('boss and mentor rules', () => {
  it('asks to tell the boss only about own open ideas', () => {
    expect(needsBoss(newTopic({ origin: 'own' }))).toBe(true); expect(needsBoss(newTopic({ origin: 'assigned' }))).toBe(false);
    expect(needsBoss(newTopic({ origin: 'own', bossKnowsAt: 5 }))).toBe(false); expect(needsBoss(newTopic({ origin: 'own', closedAt: 5 }))).toBe(false);
  });
  it('holds a mentor note until all four checks pass', () => {
    const n = newNote({ text: 'A lesson', checks: [false, true, true, true] });
    expect(mentorReady(n)).toBe(false); expect(mentorMessage(n)).toContain('boss first');
    expect(mentorReady({ ...n, checks: [true, true, true, true] })).toBe(true); expect(mentorReady({ ...n, text: ' ', checks: [true, true, true, true] })).toBe(false);
  });
});
describe('promises and people', () => {
  it('counts only finished commitments with a date this month', () => {
    const c = (due: string, done: string | null, aspect: 'commit' | 'meet' = 'commit') => newItem({ aspect, due, doneAt: done ? at(done) : null });
    expect(promisesKept([c('2026-12-10', '2026-12-10'), c('2026-12-10', '2026-12-11'), c('2026-12-30', null), c('', '2026-12-09'), c('2026-11-10', '2026-11-10'), c('2026-12-10', '2026-12-10', 'meet')], DAY)).toEqual({ kept: 1, total: 2 });
  });
  it('balances both directions', () => {
    const p = newPerson();
    expect(balance(p, [newItem({ aspect: 'commit', personId: p.id }), newItem({ aspect: 'deploy', personId: p.id }), newItem({ aspect: 'deploy', personId: p.id, doneAt: 1 }), newItem({ aspect: 'commit' })])).toEqual({ iOwe: 1, theyOwe: 1 });
  });
  it('moves the tone up to 4 and no further', () => {
    expect(afterPrompt(newItem({ tone: 1 }), DAY)).toEqual({ prompts: 1, tone: 2, promptAt: '2026-12-31' }); expect(afterPrompt(newItem({ tone: 4 }), DAY).tone).toBe(4);
  });
  it('ends on the last status', () => { expect(doneChanges(newItem({ aspect: 'commit' }), 9)).toEqual({ doneAt: 9, step: 4 }); });
});
describe('wording', () => {
  it('fills every line for every persona', () => {
    for (const p of PERSONAS) for (const tone of [1, 2, 3, 4]) for (const name of ['Asha', '']) {
      const s = followUp(p, tone, { title: 'the API list', due: '' }, name);
      expect(s).not.toMatch(/[{}]| ,|undefined/); expect(s).toContain('the API list');
    }
  });
  it('never treats typed text as a pattern', () => { expect(followUp('peer', 1, { title: '$& {n}', due: '' }, 'Asha')).toContain('$&'); });
});
describe('agent hand-over', () => {
  it('accepts only secure links without credentials', () => {
    expect(safeUrl('https://claude.ai/project/abc')).toBe('https://claude.ai/project/abc');
    for (const bad of ['javascript:alert(1)', 'http://claude.ai', 'data:text/html,x', 'https://user:pw@claude.ai', 'claude.ai', '']) expect(safeUrl(bad)).toBe('');
  });
  it('includes the filled fields and leaves people out', () => {
    const i = newItem({ aspect: 'deploy', title: 'Load test', personId: 'x', fields: { [aspects[2]!.fields[0]!.key]: 'Passes at twice peak' } });
    const b = agentBrief(i, newTopic({ title: 'Gateway', credit: 'Secret Name', assignedBy: 'Secret Boss' }), newAgent({ name: 'Alpha', purpose: 'Testing' }));
    expect(b).toContain('Passes at twice peak'); expect(b).toContain('Testing'); expect(b).toContain('Do not guess'); expect(b).not.toContain('Secret');
  });
  it('starts with four agents', () => { expect(starter().agents.map((a) => a.name)).toEqual(['Alpha', 'K', 'Quick', 'Vagai']); });
});
describe('calendar file', () => {
  const f = calendarFile('id', 'Review; plan, சேலை '.repeat(8), '2026-12-31', 'a\nb', new Date('2026-12-28T01:02:03.456Z'));
  it('escapes text and folds long lines', () => {
    expect(f).toContain('Review\\; plan\\,'); expect(f).toContain('DESCRIPTION:a\\nb'); expect(f).toContain('DTEND;VALUE=DATE:20270101'); expect(f).toContain('DTSTAMP:20261228T010203Z');
    for (const l of f.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
});
describe('fan and addresses', () => {
  it('keeps every number of pleats inside the quarter circle', () => {
    for (let n = 1; n <= 7; n++) { const a = pleatAngles(n); expect(a).toHaveLength(n); expect(a[0]!.from).toBeGreaterThanOrEqual(83); expect(a.at(-1)!.to).toBeLessThanOrEqual(182.5); }
  });
  it('reads addresses and falls back to Today', () => { expect(parseRoute('#/item/a-1')).toEqual({ page: 'item', id: 'a-1' }); expect(parseRoute('#/<x>')).toEqual({ page: 'today', id: '' }); expect(parseRoute('')).toEqual({ page: 'today', id: '' }); });
});
describe('personal topics', () => {
  const p = newTopic({ origin: 'personal' }), w = newTopic(), mine = newItem({ aspect: 'commit', topicId: p.id, due: DAY }), work = newItem({ aspect: 'commit', topicId: w.id, due: DAY }), loose = newItem();
  it('stay out of every work list and never ask for the boss', () => {
    const l = todayList([mine, work, loose], [p, w], DAY);
    expect(l.personal).toEqual([mine]); expect(l.now).toEqual([work]); expect(l.unsorted).toEqual([loose]);
    expect(workItems([mine, work, loose], [p, w])).toEqual([work, loose]); expect(needsBoss(p)).toBe(false);
  });
});
describe('partners', () => {
  const partner = newPerson({ persona: 'partner' }), i = newItem({ aspect: 'deploy', partnerChecks: [true, false, false] });
  it('flags open work given to a partner until all is settled', () => {
    expect(partnerGaps(i, partner)).toHaveLength(2); expect(partnerGaps({ ...i, partnerChecks: [true, true, true] }, partner)).toEqual([]);
    expect(partnerGaps(i, newPerson({ persona: 'peer' }))).toEqual([]); expect(partnerGaps({ ...i, direction: 'i-owe' }, partner)).toEqual([]); expect(partnerGaps({ ...i, doneAt: 1 }, partner)).toEqual([]);
  });
});
describe('copying a topic', () => {
  const t = newTopic({ title: 'Gateway', due: DAY, closing: 'Live', bossKnowsAt: 5, closedAt: 6, assignedById: 'b' });
  const a = newItem({ title: 'One', aspect: 'deploy', personId: 'x', due: DAY, step: 3, doneAt: 9, agentResult: 'secret', promptAt: DAY, prompts: 2, partnerChecks: [true, true, true], fields: { 'deploy.a': 'b' }, createdAt: 2 }), b = newItem({ title: 'Zero', aspect: 'meet', createdAt: 1 });
  const c = cloneTopic(t, [a, b], 100);
  it('keeps steps, details and people', () => { expect(c.topic).toMatchObject({ title: 'Gateway (copy)', closing: 'Live', assignedById: 'b' }); expect(c.items.map((i) => i.title)).toEqual(['Zero', 'One']); expect(c.items[1]).toMatchObject({ personId: 'x', fields: { 'deploy.a': 'b' }, topicId: c.topic.id }); });
  it('starts dates, progress and approvals again', () => {
    expect(c.topic).toMatchObject({ due: '', bossKnowsAt: null, closedAt: null }); expect(c.items[1]).toMatchObject({ due: '', step: 0, doneAt: null, agentResult: '', promptAt: '', prompts: 0, partnerChecks: [false, false, false] });
    expect(c.topic.id).not.toBe(t.id); expect(c.items[1]!.id).not.toBe(a.id); expect(c.items[1]!.fields).not.toBe(a.fields);
  });
  it('turns everything in a topic into template steps, in order', () => { expect(stepsOf([a, newItem({ title: 'raw' }), b])).toEqual([{ aspect: 'meet', title: 'Zero' }, { aspect: 'deploy', title: 'One' }, { aspect: '', title: 'raw' }]); });
});
describe('names typed in version 1.0', () => {
  const d = (credit: string, by: string) => ({ ...starter(), people: [newPerson({ id: 'p1', name: 'Asha' }), newPerson({ id: 'p2', name: 'Ravi' }), newPerson({ id: 'p3', name: 'ravi ' })], topics: [newTopic({ credit, assignedBy: by })] });
  it('link only when exactly one person matches, and lose nothing', () => {
    const t = linkNames(d('asha, Joseph; Ravi', ' ASHA ')).topics[0]!;
    expect(t).toMatchObject({ assignedById: 'p1', assignedBy: '', creditIds: ['p1'], credit: 'Joseph, Ravi' }); expect(creditNames(t, d('', '').people)).toBe('Asha, Joseph, Ravi');
    expect(linkNames(d('Joseph and the PMO', 'Ravi')).topics[0]).toMatchObject({ assignedById: '', assignedBy: 'Ravi', creditIds: [], credit: 'Joseph and the PMO' });
  });
});
