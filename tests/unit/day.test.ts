import { describe, expect, it } from 'vitest';
import { affectedBy, applyFix, doneOn, fillDay, freeHours, kindOf, leftOver, moveTo, nextTime, planOf, promptDue, setBlock, workdayAfter, workdayBefore } from '../../src/domain/day';
import { newDay, newItem, newTopic, starter } from '../../src/domain/defaults';
import { tipFor, tips } from '../../src/domain/tips';
import { readData } from '../../src/data/validate';
import type { Data, Item } from '../../src/domain/types';

const MON = '2026-12-28', at = (t: string, d = MON) => new Date(`${d}T${t}:00`).getTime();
const make = (items: Partial<Item>[] = []): Data => ({ ...starter(), topics: [newTopic({ id: 'w' }), newTopic({ id: 'p', origin: 'personal' })], items: items.map((i, n) => newItem({ id: `i${n}`, topicId: 'w', aspect: 'commit', direction: 'i-owe', ...i })) });
const S = (d: Data) => d.settings[0]!;

describe('working days', () => {
  it('skips weekends, leave and holidays, in both directions', () => {
    const days = [newDay('2027-01-01', { kind: 'holiday' }), newDay('2027-01-04', { kind: 'leave' }), newDay('2027-01-05', { kind: 'am' })];
    expect(kindOf([], '2027-01-02')).toBe('off'); expect(workdayAfter(days, '2026-12-31')).toBe('2027-01-05'); expect(workdayBefore(days, '2027-01-05')).toBe('2026-12-31');
  });
});
describe('hours', () => {
  it('keeps one focus per hour and offers only working hours', () => {
    const d = make([{ due: MON }]); let b = setBlock([], 9, { kind: 'item', ref: 'i0' }); b = setBlock(b, 9, { kind: 'topic', ref: 'w' });
    expect(b).toEqual([{ hour: 9, kind: 'topic', ref: 'w' }]);
    d.days = [newDay(MON, { kind: 'am' })]; expect(freeHours(d, S(d), MON)[0]).toBe(13); d.days = [newDay(MON, { kind: 'leave' })]; expect(freeHours(d, S(d), MON)).toEqual([]);
  });
  it('fills free hours, late work first, and leaves placed work and personal work alone', () => {
    const d = make([{ due: MON }, { due: '2026-12-21' }, { due: MON, topicId: 'p' }]); d.days = [newDay(MON, { blocks: [{ hour: 9, kind: 'topic', ref: 'p' }] })];
    expect(fillDay(d, S(d), MON, 9)).toEqual([{ hour: 9, kind: 'topic', ref: 'p' }, { hour: 10, kind: 'item', ref: 'i1' }, { hour: 11, kind: 'item', ref: 'i0' }]);
  });
});
describe('the pop-up', () => {
  const d = make([{}]);
  it.each([['08:09', null], ['08:10', 'morning'], ['17:39', 'morning'], ['17:40', 'evening'], ['23:59', 'evening']])('at %s shows %s', (t, want) => { expect(promptDue(d, S(d), at(t))).toBe(want); });
  it('stops when planned, closed, snoozed, switched off, or empty', () => {
    const p = (x: Partial<Data>, s = {}) => promptDue({ ...d, ...x }, { ...S(d), ...s }, at('09:00'));
    expect(p({ days: [newDay(MON, { plannedAt: 1 })] })).toBeNull(); expect(p({}, { snoozeUntil: at('09:01') })).toBeNull(); expect(p({}, { dayOn: false })).toBeNull(); expect(p({ topics: [], items: [] })).toBeNull();
    expect(promptDue({ ...d, days: [newDay(MON, { closedAt: 1 })] }, S(d), at('18:00'))).toBeNull(); expect(p({}, {})).toBe('morning');
    expect(promptDue(d, S(d), at('09:00', '2027-01-02'))).toBe('morning');
  });
  it('takes a passed time as tomorrow', () => { expect(nextTime('10:30', at('09:00'))).toBe(at('10:30')); expect(nextTime('08:00', at('09:00'))).toBe(at('08:00', '2026-12-29')); });
});
describe('leave', () => {
  const day = '2026-12-30', d = make([{ due: day }, { due: day, aspect: 'meet' }, { due: day, direction: 'they-owe', aspect: 'deploy' }, { due: '2026-12-31' }, { promptAt: day }, { due: day, topicId: 'p' }, { due: day, doneAt: 1 }]);
  it('changes nothing on a normal day', () => { expect(affectedBy(d, day, MON)).toEqual([]); });
  it('suggests a sensible step for each and never lists personal or finished work', () => {
    d.days = [newDay(day, { kind: 'leave' })]; const a = affectedBy(d, day, MON);
    expect(Object.fromEntries(a.map((x) => [x.item.id, x.suggest]))).toEqual({ i0: 'before', i1: 'move', i2: 'keep', i3: 'before', i4: 'move' });
    const of = (id: string) => a.find((x) => x.item.id === id)!;
    expect(applyFix(d, of('i0'), 'before', day)).toEqual({ due: '2026-12-29' }); expect(applyFix(d, of('i0'), 'move', day)).toEqual({ due: '2026-12-31' });
    expect(applyFix(d, of('i3'), 'move', day)).toEqual({ due: '2027-01-01' }); expect(applyFix(d, of('i4'), 'move', day)).toEqual({ promptAt: '2026-12-31' }); expect(applyFix(d, of('i0'), 'keep', day)).toEqual({});
    expect(applyFix(d, of('i0'), 'hand', day)).toMatchObject({ aspect: 'redirect', direction: 'they-owe' });
  });
  it('does not suggest a day that has passed', () => { const today = affectedBy(d, day, day); expect(today.find((x) => x.item.id === 'i0')!.suggest).toBe('move'); expect(today.every((x) => !x.fixes.includes('before'))).toBe(true); });
});
describe('closing', () => {
  it('counts what was finished and what is left', () => {
    const d = make([{ doneAt: at('10:00') }, { doneAt: at('10:00', '2026-12-27') }, { due: MON }, { due: '2026-12-29' }, { due: MON, topicId: 'p' }]);
    expect(doneOn(d.items, MON).map((i) => i.id)).toEqual(['i0']); expect(leftOver(d, MON).map((i) => i.id)).toEqual(['i2']);
    expect(moveTo(newItem({ due: '2027-02-01', promptAt: MON }), MON, '2026-12-29')).toEqual({ promptAt: '2026-12-29' });
  });
});
describe('stored days and tips', () => {
  it('cleans a damaged day', () => {
    const d = readData({ days: [{ id: MON, kind: 'party', blocks: [{ hour: 99, kind: 'x', ref: 'a' }, { hour: 9, ref: '../' }, 'z'] }], settings: [{ id: 'me', morning: '25:00', hourFrom: -4 }] });
    expect(planOf(d.days, MON)).toMatchObject({ kind: '', blocks: [{ hour: 23, kind: 'item', ref: 'a' }], plannedAt: null }); expect(S(d)).toMatchObject({ morning: '08:10', hourFrom: 0, tips: true });
  });
  it('has a source for every line and keeps book quotes to a title', () => {
    for (const t of Object.values(tips).flat()) { expect(t.text.trim()).not.toBe(''); expect(t.from).not.toBe(''); if (!t.ta) expect(t.text.split(' ').length).toBeLessThan(10); }
    expect(tipFor('plan', MON)).toEqual(tipFor('plan', MON));
  });
});
