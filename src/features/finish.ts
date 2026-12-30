import { getData, patch, put } from '../data/store';
import { doneChanges, progressOf, reopenChanges } from '../domain/rules';
import type { Item } from '../domain/types';
import { queueMail } from '../remote/mail';
import { toast } from '../ui/components';

/** The one way to finish anything, from any screen, so that the topic, the mail draft and Undo always follow. */
export function finish(i: Item): void {
  patch('items', i.id, doneChanges(i));
  queueMail(i.id, 'closed');
  const d = getData(), t = d.topics.find((x) => x.id === i.topicId), p = t && progressOf(t.id, d.items);
  const name = t && (t.title.length > 34 ? `${t.title.slice(0, 33).trimEnd()}…` : t.title || 'Untitled topic');
  toast(p ? (p.percent === 100 ? `Done. Everything in “${name}” is complete` : `Done. “${name}” is now ${p.percent}% complete`) : 'Done', 'Undo', () => put('items', i), 'done');
}
export const reopen = (i: Item): void => patch('items', i.id, reopenChanges(i));
