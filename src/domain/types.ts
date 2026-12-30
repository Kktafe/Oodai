export const ASPECTS = ['commit', 'meet', 'deploy', 'support', 'redirect', 'prompt', 'template'] as const;
export type AspectId = (typeof ASPECTS)[number];
export const PERSONAS = ['boss', 'pmo', 'peer', 'colleague', 'virtual', 'partner', 'mentor'] as const;
export type PersonaId = (typeof PERSONAS)[number];
export const ORIGINS = ['own', 'assigned', 'regular', 'personal'] as const;
export type Origin = (typeof ORIGINS)[number];
export type ThemeId = 'kanchi' | 'standard';

/** Every stored record has an id and the time it was last changed. */
export interface Rec { id: string; updatedAt: number }

export interface Topic extends Rec {
  title: string; origin: Origin; due: string; closing: string;
  /** The person who gave the work. `assignedBy` holds a name typed before 1.1 that matches nobody in People. */
  assignedById: string; assignedBy: string;
  /** Time the boss was told, or null. */
  bossKnowsAt: number | null;
  /** People to credit. `credit` holds names typed before 1.1. */
  creditIds: string[]; credit: string; closedAt: number | null; createdAt: number;
}
export interface Item extends Rec {
  title: string; topicId: string;
  /** Empty means a plain task if it is in a topic, and otherwise captured but not sorted yet. */
  aspect: AspectId | '';
  personId: string; due: string; confidence: number; direction: 'i-owe' | 'they-owe';
  /** Index into the aspect's status steps. */
  step: number;
  fields: Record<string, string>;
  agentId: string; agentResult: string;
  promptAt: string; tone: number; prompts: number;
  /** Budget, contract and boss agreed, for work given to a partner. */
  partnerChecks: boolean[];
  doneAt: number | null; createdAt: number;
}
export interface Person extends Rec { name: string; persona: PersonaId; email: string; note: string; timeZone: string }
export interface Agent extends Rec { name: string; purpose: string; url: string; enabled: boolean }
/** An empty aspect is a plain task. */
export interface TemplateStep { aspect: AspectId | ''; title: string }
export interface Template extends Rec { name: string; when: string; steps: TemplateStep[]; uses: number }
export interface MentorNote extends Rec { text: string; checks: boolean[]; sharedAt: number | null; learned: string; createdAt: number }
export const MAIL_KINDS = ['assigned', 'progress', 'closed'] as const;
export type MailKind = (typeof MAIL_KINDS)[number];
/** A mail to be drafted. It holds no text: that is made from the item when it is sent. */
export interface Mail extends Rec { itemId: string; kind: MailKind; createdAt: number; sentAt: number | null }
/** How a day is spent. Empty means the usual: work on Monday to Friday, off at the weekend. */
export const DAY_KINDS = ['', 'work', 'am', 'pm', 'leave', 'holiday'] as const;
export type DayKind = (typeof DAY_KINDS)[number];
export interface Block { hour: number; kind: 'item' | 'topic'; ref: string }
/** The plan of one day. Its id is the date. */
export interface DayPlan extends Rec {
  kind: DayKind; blocks: Block[];
  /** When the morning plan and the evening close were finished. */
  plannedAt: number | null; closedAt: number | null;
}
export interface Settings extends Rec {
  theme: ThemeId; pleats: Record<AspectId, boolean>; profileName: string; profileRole: string;
  /** Extra space in px under the bottom controls, to suit the thumb. */
  lift: number;
  autoBackup: boolean; lastBackupAt: number | null;
  review: { week: string; done: number[] };
  dayOn: boolean; morning: string; evening: string; hourFrom: number; hourTo: number;
  /** The My day pop-up stays away until this time. */
  snoozeUntil: number;
  speechLang: 'en' | 'ta';
  tips: boolean; mailOn: boolean;
  /** Half-typed tasks, by topic. */
  taskDrafts: Record<string, string>;
  captureDraft: string; captureTopicId: string;
}
export interface Tables {
  topics: Topic; items: Item; people: Person; agents: Agent; templates: Template; notes: MentorNote; days: DayPlan; mails: Mail; settings: Settings;
}
export type TableName = keyof Tables;
export const TABLES: TableName[] = ['topics', 'items', 'people', 'agents', 'templates', 'notes', 'days', 'mails', 'settings'];
export type Data = { [K in TableName]: Tables[K][] };
