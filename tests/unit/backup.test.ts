import { describe, expect, it } from 'vitest';
import { fileName, makeBackup, NeedsPassword, readBackup } from '../../src/data/backup';
import { makeLock, unlockText } from '../../src/data/crypto';
import { readData } from '../../src/data/validate';
import { newItem, newTopic, starter } from '../../src/domain/defaults';
import type { Data } from '../../src/domain/types';

const sample = (): Data => {
  const d = starter(), t = newTopic({ title: 'Gateway', due: '2026-12-31' });
  d.topics = [t]; d.items = [newItem({ title: 'Paper', aspect: 'commit', topicId: t.id, fields: { 'commit.if-then-plan': 'When X' } })];
  d.settings = [{ ...d.settings[0]!, theme: 'standard', profileName: 'Asha', pleats: { ...d.settings[0]!.pleats, meet: false } }];
  return d;
};
describe('backup', () => {
  it('returns everything, with theme, profile, pleats and agents', async () => { const d = sample(); expect((await readBackup(await makeBackup(d))).data).toEqual(d); });
  it('locks with a password and hides the text', async () => {
    const d = sample(), text = await makeBackup(d, await makeLock('correct horse', undefined, 1000));
    expect(text).not.toContain('Gateway');
    await expect(readBackup(text)).rejects.toBeInstanceOf(NeedsPassword);
    await expect(readBackup(text, 'wrong')).rejects.toThrow('Wrong password');
    expect((await readBackup(text, 'correct horse')).data).toEqual(d);
  });
  it('never reuses the same scrambling twice', async () => {
    const l = await makeLock('pw', undefined, 1000), a = JSON.parse(await makeBackup(sample(), l)) as { locked: { iv: string } }, b = JSON.parse(await makeBackup(sample(), l)) as { locked: { iv: string } };
    expect(a.locked.iv).not.toBe(b.locked.iv);
  });
  it('refuses a file built to freeze the phone', async () => { await expect(unlockText({ salt: '', iv: '', data: '', rounds: 1e12 }, 'x')).rejects.toThrow('damaged'); });
  it.each([['not json', 'hello'], ['another app', '{"app":"x"}'], ['no data', '{"app":"oodai","version":1}'], ['newer version', '{"app":"oodai","version":2,"data":{}}'], ['wrong shape', '{"app":"oodai","version":1,"data":{"topics":{}}}']])('refuses %s', async (_, text) => { await expect(readBackup(text)).rejects.toThrow(); });
  it('names the file by day', () => { expect(fileName(new Date(2026, 11, 5))).toBe('oodai-backup-2026-12-05.json'); });
});
describe('untrusted data', () => {
  it('drops unknown keys, bad types and unsafe links', () => {
    const d = readData({ topics: [{ id: 'a', title: 5, due: '2026-99-99', evil: 1 }, { id: '../x' }, null], agents: [{ id: 'b', name: 'A', url: 'javascript:alert(1)' }], items: [{ id: 'c', aspect: 'hack', step: 99, fields: { __proto__: 'x', 'commit.ok': 'y', bad: 'z' }, confidence: 'x' }] });
    expect(d.topics).toHaveLength(1); expect(d.topics[0]).toMatchObject({ title: '', due: '' }); expect(d.topics[0]).not.toHaveProperty('evil');
    expect(d.agents[0]!.url).toBe(''); expect(d.items[0]).toMatchObject({ aspect: '', step: 4, fields: { 'commit.ok': 'y' }, confidence: 80 });
    expect(d.settings).toHaveLength(1);
  });
  it('reads a backup from version 1.0', () => {
    const d = readData({ topics: [{ id: 'a', title: 'Old', origin: 'assigned', assignedBy: 'Asha', credit: 'Joseph' }], items: [{ id: 'c', title: 'x' }], people: [{ id: 'p', name: 'Asha', persona: 'boss' }] });
    expect(d.topics[0]).toMatchObject({ assignedBy: 'Asha', credit: 'Joseph', assignedById: '', creditIds: [] }); expect(d.items[0]!.partnerChecks).toEqual([false, false, false]);
  });
  it('never leaves all pleats off', () => {
    const off = Object.fromEntries(['commit', 'meet', 'deploy', 'support', 'redirect', 'prompt', 'template'].map((a) => [a, false]));
    expect(Object.values(readData({ settings: [{ id: 'me', pleats: off }] }).settings[0]!.pleats)).toContain(true);
  });
});
