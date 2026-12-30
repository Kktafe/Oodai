import type { Change } from './db';
import { TABLES, type Data, type Settings, type TableName } from '../domain/types';

/**
 * Combines this device with the copy the other devices left, record by record. `Base` remembers how things stood when this device last synced,
 * so it can tell "deleted here" from "new there" and "changed here" from "changed there" without trusting two clocks more than needed.
 */
/** Mails wait on the device that queued them, so that two devices never draft the same one. Settings travel as `prefs`. */
export const SYNCED = TABLES.filter((t): t is Exclude<TableName, 'settings' | 'mails'> => t !== 'settings' && t !== 'mails');
/** Settings about you travel. Those about one device stay: theme, thumb height, backup folder, dictation, alerts, mail drafts, the unfinished capture. */
export const SHARED = ['profileName', 'profileRole', 'pleats', 'review', 'dayOn', 'morning', 'evening', 'hourFrom', 'hourTo', 'tips'] as const;
export type Prefs = Pick<Settings, (typeof SHARED)[number]>;
type Synced = (typeof SYNCED)[number];
export type Rows = Pick<Data, Synced>;
export interface Copy { rows: Rows; prefs: Prefs }
export interface Base { rows: Record<Synced, Record<string, number>>; prefs: Prefs }
type Row = { id: string; updatedAt: number };

export const prefsOf = (s: Settings): Prefs => Object.fromEntries(SHARED.map((k) => [k, s[k]])) as unknown as Prefs;
export const copyOf = (d: Data): Copy => ({ rows: Object.fromEntries(SYNCED.map((t) => [t, d[t]])) as unknown as Rows, prefs: prefsOf(d.settings[0]!) });
export const baseOf = (c: Copy): Base => ({ rows: Object.fromEntries(SYNCED.map((t) => [t, Object.fromEntries(c.rows[t].map((r) => [r.id, r.updatedAt]))])) as Base['rows'], prefs: c.prefs });
/** Compares by content of its own keys, whatever their order. */
const same = (a: unknown, b: unknown): boolean => a === b || (typeof a === 'object' && typeof b === 'object' && !!a && !!b && Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => same(v, (b as Record<string, unknown>)[k])));
export const sameCopy = (a: Copy, b: Copy): boolean => same(baseOf(a), baseOf(b));

export interface Merged {
  /** What both sides should hold. */
  next: Copy;
  /** What has to change on this device. */
  changes: Change[];
  prefs: Partial<Prefs>;
  /** How many of the copy's records this device would remove, because they are gone here. */
  gone: number;
}
export function merge(local: Data, base: Base | null, copy: Copy): Merged {
  const changes: Change[] = [], rows = {} as Record<Synced, Row[]>;
  let gone = 0;
  for (const t of SYNCED) {
    const theirs = new Map((copy.rows[t] as Row[]).map((r) => [r.id, r])), out: Row[] = [];
    for (const l of local[t] as Row[]) {
      const r = theirs.get(l.id), was = base?.rows[t][l.id];
      theirs.delete(l.id);
      let keep: Row | null;
      if (r) keep = r.updatedAt === l.updatedAt || r.updatedAt === was ? l : l.updatedAt === was ? r : r.updatedAt > l.updatedAt ? r : l;
      // Not in the copy: new here, or deleted there. An untouched starter agent or template (time 0) on a joining device is not new.
      else keep = was === undefined ? (!base && l.updatedAt === 0 ? null : l) : l.updatedAt === was ? null : l;
      if (keep) out.push(keep);
      if (keep !== l) changes.push({ table: t, id: l.id, rec: keep });
    }
    for (const r of theirs.values()) {
      // Deleted here, and nobody changed it since: it stays deleted.
      if (base?.rows[t][r.id] === r.updatedAt) { gone++; continue; }
      out.push(r); changes.push({ table: t, id: r.id, rec: r });
    }
    rows[t] = out;
  }
  // A topic deleted on one device while the other added to it: the item is kept, without a topic.
  const topics = new Set(rows.topics.map((r) => r.id));
  rows.items = (rows.items as Rows['items']).map((i) => {
    if (!i.topicId || topics.has(i.topicId)) return i;
    const loose = { ...i, topicId: '' }, at = changes.findIndex((c) => c.table === 'items' && c.id === i.id);
    if (at < 0) changes.push({ table: 'items', id: i.id, rec: loose }); else changes[at] = { table: 'items', id: i.id, rec: loose };
    return loose;
  });
  const mine = prefsOf(local.settings[0]!), prefs: Record<string, unknown> = {}, all: Record<string, unknown> = { ...mine };
  for (const k of SHARED) if (!same(copy.prefs[k], mine[k]) && (!base || same(mine[k], base.prefs[k]))) { prefs[k] = copy.prefs[k]; all[k] = copy.prefs[k]; }
  return { next: { rows: rows as unknown as Rows, prefs: all as unknown as Prefs }, changes, prefs, gone };
}
