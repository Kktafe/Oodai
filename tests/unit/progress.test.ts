import { describe, expect, it } from 'vitest';
import { newItem, newTopic } from '../../src/domain/defaults';
import { doneChanges, progressOf, reopenChanges, stepsOf, taskLines, todayList } from '../../src/domain/rules';
import { ASPECTS } from '../../src/domain/types';
import { readData, readRecord } from '../../src/data/validate';

describe('topic progress', () => {
  it('moves for every kind of work, each counting the same', () => {
    let items = ['' as const, ...ASPECTS].map((aspect) => newItem({ topicId: 't', aspect })), last = 0;
    expect(progressOf('t', items)).toEqual({ done: 0, total: 8, percent: 0 });
    for (let n = 0; n < items.length; n++) { items = items.map((i, k) => (k === n ? { ...i, ...doneChanges(i) } : i)); const p = progressOf('t', items)!; expect(p.percent, items[n]!.aspect).toBeGreaterThan(last); expect(p.done).toBe(n + 1); last = p.percent; }
    expect(last).toBe(100); items = items.map((i, k) => (k === 2 ? { ...i, ...reopenChanges(i) } : i)); expect(progressOf('t', items)!.percent).toBe(87);
  });
  it('never claims 100% early, counts only its own topic, and says nothing for an empty one', () => {
    const many = Array.from({ length: 300 }, (_, n) => newItem({ topicId: 't', doneAt: n < 299 ? 1 : null })); expect(progressOf('t', many)!.percent).toBe(99);
    expect(progressOf('t', many.map((i, n) => ({ ...i, doneAt: n ? null : 1 })))!.percent).toBe(1); expect(progressOf('other', many)).toBeNull();
  });
});
describe('plain tasks', () => {
  it('reads one task a line from a pasted list', () => { expect(taskLines('- Book room\n\n* [ ] Send invite\n2. Write 3.5 notes\n  • Call  \n2026 plan\n-5 degrees')).toEqual(['Book room', 'Send invite', 'Write 3.5 notes', 'Call', '2026 plan', '-5 degrees']); });
  it('are not nagged to be sorted, unlike loose captures', () => {
    const t = newTopic(), a = newItem({ topicId: t.id, due: '2026-01-05' }), b = newItem({}), l = todayList([a, b], [t], '2026-01-05'); expect(l.now).toEqual([a]); expect(l.unsorted).toEqual([b]);
  });
  it('survive in a template and its backup', () => {
    const steps = stepsOf([newItem({ title: 'Plain', createdAt: 1 }), newItem({ title: 'Promise', aspect: 'commit', createdAt: 2 })]); expect(steps).toEqual([{ aspect: '', title: 'Plain' }, { aspect: 'commit', title: 'Promise' }]);
    expect(readRecord('templates', { id: 'x', steps })!.steps).toEqual(steps); expect(readRecord('templates', { id: 'x', steps: [{ aspect: 'evil', title: 'x' }] })!.steps[0]!.aspect).toBe('commit');
  });
  it('keep half-typed drafts by topic', () => { expect(readData({ settings: [{ id: 'me', taskDrafts: { t1: 'half', 'bad id!': 'x', t2: 5 } }] }).settings[0]!.taskDrafts).toEqual({ t1: 'half' }); });
});
