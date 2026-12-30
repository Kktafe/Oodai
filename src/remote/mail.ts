import { getData, getSettings, onChange, patch, put, remove } from '../data/store';
import { newMail } from '../domain/defaults';
import { canMail, mailBrief, readyMails, stillTrue } from '../domain/mail';
import type { Mail, MailKind } from '../domain/types';
import { isConnected, sendBrief } from './helper';

/** Mails wait here a little, so that quick corrections and Undo are in time and several go together. */
const WAIT = 5 * 60_000, KEEP = 14 * 864e5;
let busy = false, problem = '', pausedUntil = 0;
export const mailProblem = (): string => problem;

export function queueMail(itemId: string, kind: MailKind): boolean {
  const d = getData(), i = d.items.find((x) => x.id === itemId);
  if (!getSettings().mailOn || !i || !canMail(d, i)) return false;
  const same = d.mails.find((m) => m.itemId === itemId && m.kind === kind && m.sentAt === null);
  if (same) patch('mails', same.id, { createdAt: Date.now() }); else put('mails', newMail({ itemId, kind }));
  return true;
}
export const markSent = (mails: Mail[]): void => { for (const m of mails) patch('mails', m.id, { sentAt: Date.now() }); };
/** Sends what is ready. Throws with a plain reason, and keeps everything in the list. */
export async function sendNow(mails = readyMails(getData())): Promise<number> {
  if (busy || !mails.length) return 0;
  busy = true;
  try { await sendBrief(mailBrief(getData(), getSettings(), mails)); problem = ''; markSent(mails); return mails.length; }
  catch (e) { problem = e instanceof Error ? e.message : 'The mails could not be passed on.'; pausedUntil = Date.now() + 15 * 60_000; throw e; }
  finally { busy = false; }
}
function look(): void {
  const d = getData(), now = Date.now();
  for (const m of d.mails) if (m.sentAt !== null ? m.sentAt < now - KEEP : m.createdAt < now - WAIT && !stillTrue(d, m)) remove('mails', m.id);
  const ready = readyMails(d);
  if (!getSettings().mailOn || !isConnected() || document.hidden || now < pausedUntil || !ready.length || ready.some((m) => m.createdAt > now - WAIT)) return;
  // An item still being edited is left alone until it has been quiet for the same time.
  if (ready.some((m) => (d.items.find((i) => i.id === m.itemId)?.updatedAt ?? 0) > now - WAIT)) return;
  void sendNow(ready).catch(() => undefined);
}
export function startMail(): void {
  setInterval(look, 30_000); document.addEventListener('visibilitychange', look); look();
  let last = isConnected(); onChange(() => { if (last !== isConnected()) { last = isConnected(); pausedUntil = 0; } });
}
