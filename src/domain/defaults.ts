import { ASPECTS, type Agent, type AspectId, type Data, type DayPlan, type Mail, type Item, type MentorNote, type Person, type Settings, type Template, type Topic } from './types';

export const newId = (): string => crypto.randomUUID();
const base = () => ({ id: newId(), updatedAt: Date.now() });

export const newTopic = (p: Partial<Topic> = {}): Topic =>
  ({ ...base(), title: '', origin: 'assigned', assignedById: '', assignedBy: '', due: '', closing: '', bossKnowsAt: null, creditIds: [], credit: '', closedAt: null, createdAt: Date.now(), ...p });
const THEY: AspectId[] = ['deploy', 'redirect', 'prompt'];
export const directionFor = (a: AspectId | ''): Item['direction'] => (a && THEY.includes(a) ? 'they-owe' : 'i-owe');
export const newItem = (p: Partial<Item> = {}): Item => ({
  ...base(), title: '', topicId: '', aspect: '', personId: '', due: '', confidence: 80, direction: directionFor(p.aspect ?? ''), step: 0, fields: {},
  agentId: '', agentResult: '', promptAt: '', tone: 1, prompts: 0, partnerChecks: [false, false, false], doneAt: null, createdAt: Date.now(), ...p,
});
export const newPerson = (p: Partial<Person> = {}): Person => ({ ...base(), name: '', persona: 'colleague', email: '', note: '', timeZone: '', ...p });
export const newAgent = (p: Partial<Agent> = {}): Agent => ({ ...base(), name: '', purpose: '', url: '', enabled: true, ...p });
export const newTemplate = (p: Partial<Template> = {}): Template => ({ ...base(), name: '', when: '', steps: [], uses: 0, ...p });
export const newNote = (p: Partial<MentorNote> = {}): MentorNote =>
  ({ ...base(), text: '', checks: [false, false, false, false], sharedAt: null, learned: '', createdAt: Date.now(), ...p });
export const newMail = (p: Partial<Mail> = {}): Mail => ({ ...base(), itemId: '', kind: 'progress', createdAt: Date.now(), sentAt: null, ...p });
export const newDay = (id: string, p: Partial<DayPlan> = {}): DayPlan => ({ id, updatedAt: Date.now(), kind: '', blocks: [], plannedAt: null, closedAt: null, ...p });
export const defaultSettings = (): Settings => ({
  id: 'me', updatedAt: 0, theme: 'kanchi', pleats: Object.fromEntries(ASPECTS.map((a) => [a, true])) as Record<AspectId, boolean>,
  profileName: '', profileRole: '', lift: 0, autoBackup: false, lastBackupAt: null, review: { week: '', done: [] },
  dayOn: true, morning: '08:10', evening: '17:40', hourFrom: 8, hourTo: 20, snoozeUntil: 0, speechLang: 'en', tips: true, mailOn: false,
  taskDrafts: {}, captureDraft: '', captureTopicId: '',
});
/** What a new phone starts with. Fixed ids keep a restore from doubling them. */
export function starter(): Data {
  const agent = (n: number, name: string): Agent => ({ id: `agent-${n}`, updatedAt: 0, name, purpose: '', url: '', enabled: true });
  const t = (id: string, name: string, when: string, steps: [AspectId, string][]): Template =>
    ({ id, updatedAt: 0, name, when, uses: 0, steps: steps.map(([aspect, title]) => ({ aspect, title })) });
  return {
    topics: [], items: [], people: [], notes: [], days: [], mails: [], settings: [defaultSettings()],
    agents: [agent(1, 'Alpha'), agent(2, 'K'), agent(3, 'Quick'), agent(4, 'Vagai')],
    templates: [
      t('tpl-handover', 'Hand work to a peer', 'Work fits a peer better than you', [
        ['redirect', 'Ask the peer and explain why them'], ['meet', 'Walk through the context pack'],
        ['commit', 'Tell the requester who owns it now'], ['prompt', 'One follow-up after three working days']]),
      t('tpl-decision', 'Architecture decision', 'A choice that is hard to undo', [
        ['commit', 'Write the options with one recommendation'], ['support', 'Hear concerns one to one first'],
        ['meet', 'Decide: which option, who owns it, by when'], ['commit', 'Publish the decision record'],
        ['prompt', 'Check the decision still holds after a month']]),
      t('tpl-integration', 'New partner integration', 'A new system or partner joins', [
        ['meet', 'Agree what closed means with the PMO'], ['commit', 'Send the interface contract'],
        ['deploy', 'Build the connection in a test environment'], ['deploy', 'Load and failure test'],
        ['meet', 'Go or no-go review'], ['deploy', 'Rehearse the rollback'],
        ['prompt', 'Weekly status line until live'], ['template', 'Keep the steps that worked']]),
    ],
  };
}
