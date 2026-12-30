import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getData, patchSettings, put, swapAll } from '../../src/data/store';
import { newItem, newPerson, newTopic, starter } from '../../src/domain/defaults';
import { holdFor, mailBrief, readyMails, ROUTINE_PROMPT, waitingMails } from '../../src/domain/mail';
import { doneChanges } from '../../src/domain/rules';
import { aspects } from '../../src/domain/metadata';
import * as helper from '../../src/remote/helper';
import { queueMail, sendNow } from '../../src/remote/mail';

beforeEach(async () => {
  const d = starter();
  d.people = [newPerson({ id: 'c', name: 'Divya', email: 'divya@example.org', note: 'PRIVATE note' }), newPerson({ id: 'm', name: 'Mentor', persona: 'mentor' }), newPerson({ id: 'x', name: 'Nordlys', persona: 'partner' })];
  d.topics = [newTopic({ id: 'w', title: 'Gateway' }), newTopic({ id: 'p', title: 'School', origin: 'personal' }), newTopic({ id: 'o', title: 'My idea', origin: 'own' })];
  const all = Object.fromEntries(aspects.flatMap((a) => a.fields.map((f) => [f.key, `text of ${f.key}`])));
  d.items = [newItem({ id: 'i1', title: 'Load test', aspect: 'deploy', topicId: 'w', personId: 'c', fields: all, agentResult: 'PRIVATE result' }), newItem({ id: 'i2', title: 'Forms', aspect: 'deploy', topicId: 'p', personId: 'c' }), newItem({ id: 'i3', title: 'Lesson', aspect: 'commit', topicId: 'w', personId: 'm' }), newItem({ id: 'i4', title: 'Build', aspect: 'deploy', topicId: 'w', personId: 'x' }), newItem({ id: 'i5', title: 'Pilot', aspect: 'deploy', topicId: 'o', personId: 'c' })];
  await swapAll(d); patchSettings({ mailOn: true });
});
describe('mail drafts', () => {
  it('are off until switched on, and never for personal work or the mentor', () => {
    expect(queueMail('i2', 'closed')).toBe(false); expect(queueMail('i3', 'assigned')).toBe(false); expect(queueMail('i1', 'assigned')).toBe(true); expect(queueMail('i1', 'assigned')).toBe(true); expect(getData().mails).toHaveLength(1);
    patchSettings({ mailOn: false }); expect(queueMail('i1', 'closed')).toBe(false);
  });
  it('leave out notes, access details, lessons and agent results', () => {
    queueMail('i1', 'assigned'); const text = mailBrief(getData(), getData().settings[0]!, readyMails(getData()));
    expect(text).toContain('divya@example.org'); expect(text).toContain('text of deploy.desired-result');
    for (const secret of ['PRIVATE', 'resources-and-access', 'what-i-learned', 'if-then', 'drop-to-fit']) expect(text).not.toContain(secret);
  });
  it('wait until a partner’s budget, contract and boss are settled, and until the boss knows an own idea', () => {
    queueMail('i4', 'assigned'); queueMail('i5', 'assigned'); expect(readyMails(getData())).toEqual([]); expect(waitingMails(getData()).map((m) => holdFor(getData(), m).slice(0, 5))).toEqual(['Waits', 'Waits']);
    put('items', { ...getData().items.find((i) => i.id === 'i4')!, partnerChecks: [true, true, true] }); put('topics', { ...getData().topics.find((t) => t.id === 'o')!, bossKnowsAt: 1 }); expect(readyMails(getData())).toHaveLength(2);
  });
  it('disappear when their reason is undone', () => {
    const old = getData().items.find((i) => i.id === 'i1')!; put('items', { ...old, ...doneChanges(old) }); queueMail('i1', 'closed'); expect(waitingMails(getData())).toHaveLength(1); put('items', old); expect(waitingMails(getData())).toHaveLength(0);
  });
  it('stay in the list when passing them on fails', async () => {
    queueMail('i1', 'assigned'); const send = vi.spyOn(helper, 'sendBrief').mockRejectedValueOnce(new Error('off')).mockResolvedValueOnce(undefined);
    await expect(sendNow()).rejects.toThrow('off'); expect(readyMails(getData())).toHaveLength(1); expect(await sendNow()).toBe(1); expect(readyMails(getData())).toHaveLength(0); expect(await sendNow()).toBe(0); expect(send).toHaveBeenCalledTimes(2);
  });
  it('tell the routine to use the payload and never to send', () => { expect(ROUTINE_PROMPT).toContain('routine-fire-payload block'); expect(ROUTINE_PROMPT).toContain('Never send a mail'); });
});
