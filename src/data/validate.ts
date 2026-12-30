import { isDay, isTime } from '../domain/dates';
import { defaultSettings } from '../domain/defaults';
import { safeUrl } from '../domain/brief';
import { ASPECTS, DAY_KINDS, MAIL_KINDS, ORIGINS, PERSONAS, TABLES, type AspectId, type Data, type TableName, type Tables } from '../domain/types';

/** A backup file is untrusted. Each field is copied by name and type; everything else is dropped. */
type Raw = Record<string, unknown>;
const MAX_TEXT = 20_000, MAX_ROWS = 20_000;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max = MAX_TEXT) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown, lo: number, hi: number, dflt: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt);
const time = (v: unknown) => num(v, 0, 8.64e15, 0);
const timeOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? time(v) : null);
const day = (v: unknown) => (typeof v === 'string' && isDay(v) ? v : '');
const one = <T extends string>(v: unknown, all: readonly T[], dflt: T): T => (all.includes(v as T) ? (v as T) : dflt);
const bool = (v: unknown, dflt = false) => (typeof v === 'boolean' ? v : dflt);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const idOk = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,64}$/.test(v);
const id = (v: unknown) => (idOk(v) ? v : '');
const clock = (v: unknown, dflt: string) => (typeof v === 'string' && isTime(v) ? v : dflt);
const FIELD = /^[a-z]+\.[a-z-]{1,60}$/;

const readers: { [K in TableName]: (r: Raw) => Omit<Tables[K], 'id' | 'updatedAt'> } = {
  topics: (r) => ({
    title: str(r.title), origin: one(r.origin, ORIGINS, 'assigned'), assignedById: id(r.assignedById), assignedBy: str(r.assignedBy), due: day(r.due), closing: str(r.closing),
    bossKnowsAt: timeOrNull(r.bossKnowsAt), creditIds: [...new Set(arr(r.creditIds).filter(idOk))].slice(0, 50), credit: str(r.credit), closedAt: timeOrNull(r.closedAt), createdAt: time(r.createdAt),
  }),
  items: (r) => ({
    title: str(r.title), topicId: id(r.topicId), aspect: one<AspectId | ''>(r.aspect, ASPECTS, ''), personId: id(r.personId), due: day(r.due),
    confidence: num(r.confidence, 0, 100, 80), direction: one(r.direction, ['i-owe', 'they-owe'] as const, 'i-owe'), step: Math.trunc(num(r.step, 0, 4, 0)),
    fields: isObj(r.fields) ? Object.fromEntries(Object.entries(r.fields).filter(([k, v]) => FIELD.test(k) && typeof v === 'string').map(([k, v]) => [k, str(v)])) : {},
    agentId: id(r.agentId), agentResult: str(r.agentResult), promptAt: day(r.promptAt), partnerChecks: [0, 1, 2].map((n) => arr(r.partnerChecks)[n] === true), tone: Math.trunc(num(r.tone, 1, 4, 1)),
    prompts: Math.trunc(num(r.prompts, 0, 1e6, 0)), doneAt: timeOrNull(r.doneAt), createdAt: time(r.createdAt),
  }),
  people: (r) => ({ name: str(r.name), persona: one(r.persona, PERSONAS, 'colleague'), email: str(r.email, 254), note: str(r.note), timeZone: str(r.timeZone, 64) }),
  agents: (r) => ({ name: str(r.name), purpose: str(r.purpose), url: safeUrl(str(r.url, 2000)), enabled: bool(r.enabled, true) }),
  templates: (r) => ({
    name: str(r.name), when: str(r.when), uses: Math.trunc(num(r.uses, 0, 1e6, 0)),
    steps: arr(r.steps).slice(0, 100).filter(isObj).map((s) => ({ aspect: s.aspect === '' ? ('' as const) : one(s.aspect, ASPECTS, 'commit'), title: str(s.title) })),
  }),
  notes: (r) => ({
    text: str(r.text), checks: [0, 1, 2, 3].map((i) => arr(r.checks)[i] === true), sharedAt: timeOrNull(r.sharedAt), learned: str(r.learned), createdAt: time(r.createdAt),
  }),
  days: (r) => {
    const blocks = arr(r.blocks).filter(isObj).filter((b) => idOk(b.ref)).map((b) => ({ hour: Math.trunc(num(b.hour, 0, 23, 0)), kind: one(b.kind, ['item', 'topic'] as const, 'item'), ref: id(b.ref) }));
    return { kind: one(r.kind, DAY_KINDS, ''), blocks: [...new Map(blocks.map((b) => [b.hour, b])).values()], plannedAt: timeOrNull(r.plannedAt), closedAt: timeOrNull(r.closedAt) };
  },
  mails: (r) => ({ itemId: id(r.itemId), kind: one(r.kind, MAIL_KINDS, 'progress'), createdAt: time(r.createdAt), sentAt: timeOrNull(r.sentAt) }),
  settings: (r) => {
    const d = defaultSettings(), p = isObj(r.pleats) ? r.pleats : {}, w = isObj(r.review) ? r.review : {};
    const pleats = Object.fromEntries(ASPECTS.map((a) => [a, bool(p[a], true)])) as Record<AspectId, boolean>;
    return {
      theme: one(r.theme, ['kanchi', 'standard'] as const, 'kanchi'), pleats: ASPECTS.some((a) => pleats[a]) ? pleats : d.pleats,
      profileName: str(r.profileName, 200), profileRole: str(r.profileRole, 200), lift: num(r.lift, 0, 80, 0), autoBackup: bool(r.autoBackup),
      lastBackupAt: timeOrNull(r.lastBackupAt), dayOn: bool(r.dayOn, true), morning: clock(r.morning, d.morning), evening: clock(r.evening, d.evening), hourFrom: Math.trunc(num(r.hourFrom, 0, 12, 8)), hourTo: Math.trunc(num(r.hourTo, 13, 23, 20)), snoozeUntil: time(r.snoozeUntil), speechLang: one(r.speechLang, ['en', 'ta'] as const, 'en'), tips: bool(r.tips, true), mailOn: bool(r.mailOn, false),
      taskDrafts: isObj(r.taskDrafts) ? Object.fromEntries(Object.entries(r.taskDrafts).filter(([k, v]) => idOk(k) && typeof v === 'string' && v).slice(0, 200).map(([k, v]) => [k, str(v)])) : {},
      captureDraft: str(r.captureDraft), captureTopicId: id(r.captureTopicId),
      review: { week: day(w.week), done: arr(w.done).filter((n): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 7).slice(0, 7) },
    };
  },
};

export function readRecord<K extends TableName>(table: K, v: unknown): Tables[K] | null {
  if (!isObj(v) || !idOk(v.id)) return null;
  return { ...readers[table](v), id: table === 'settings' ? 'me' : v.id, updatedAt: time(v.updatedAt) } as unknown as Tables[K];
}

export function readData(v: unknown): Data {
  if (!isObj(v)) throw new Error('This file does not hold planner data.');
  const out = {} as Record<TableName, unknown[]>;
  for (const t of TABLES) {
    if (v[t] !== undefined && !Array.isArray(v[t])) throw new Error('This backup file is damaged.');
    const rows = arr(v[t]);
    if (rows.length > MAX_ROWS) throw new Error('This backup file is too large.');
    out[t] = [...new Map(rows.map((r) => readRecord(t, r)).filter((r) => r !== null).map((r) => [r.id, r])).values()];
  }
  if (!out.settings.length) out.settings = [defaultSettings()];
  return out as unknown as Data;
}
