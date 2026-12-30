import { patchSettings, useStore } from '../data/store';
import { today, weekOf } from '../domain/dates';
import { isOpen, isSorted, needsBoss, promisesKept, todayList, workItems, workTopics } from '../domain/rules';
import { Screen, Tip } from '../ui/components';
import { Icon } from '../ui/icons';

export function Review() {
  const { data, settings } = useStore(), items = workItems(data.items, data.topics), topics = workTopics(data.topics), week = weekOf(today()), done = settings.review.week === week ? settings.review.done : [];
  const l = todayList(data.items, data.topics), open = items.filter(isOpen), owe = open.filter((i) => isSorted(i) && i.direction === 'i-owe'), they = open.filter((i) => isSorted(i) && i.direction === 'they-owe');
  const boss = topics.filter(needsBoss), late = owe.filter((i) => i.due && i.due < today()).length, k = promisesKept(items);
  const ready = topics.filter((t) => { const its = items.filter((i) => i.topicId === t.id); return !t.closedAt && its.length > 0 && !its.some(isOpen); });
  const steps: [string, string, string][] = [
    ['Sort what you captured', l.unsorted.length ? `${l.unsorted.length} left to sort` : 'Nothing left', 'today'],
    ['Check what others owe me', `${they.length} open`, 'today'],
    ['Check what I owe', `${owe.length} open${late ? `, ${late} late` : ''}`, 'today'],
    ['Does my boss know?', boss.length ? `Tell them about: ${boss.map((t) => t.title || 'Untitled').join(', ')}` : 'Nothing is waiting', 'topics'],
    ['Who earned credit?', 'Name them to someone this week', 'people'],
    ['One useful thing for the mentor', 'A lesson or a question', 'mentor'],
    ['Close what is finished', ready.length ? `Ready to close: ${ready.map((t) => t.title || 'Untitled').join(', ')}` : 'Then keep the steps that worked', 'topics'],
  ];
  const tick = (n: number) => patchSettings({ review: { week, done: done.includes(n) ? done.filter((x) => x !== n) : [...done, n] } });
  return (
    <Screen title="Weekly review" sub={`${done.length} of ${steps.length} done this week`} tab="review" backTo="today">
      <Tip what="close" />
      <section class="narrow">{k.total ? <><strong class="figure">{k.kept} of {k.total}</strong>promises kept on time this month
        {k.total <= 40 && <div class="tally" aria-hidden="true">{Array.from({ length: k.total }, (_, n) => <span key={n} class={n < k.kept ? 'kept' : ''} />)}</div>}</> : <p class="lab">Your count of kept promises starts when you finish a Commit with a due date.</p>}</section>
      <ol class="plain narrow">{steps.map(([t, m, to], n) => <li key={t} style={{ display: 'flex', alignItems: 'center' }}><button class="check grow" type="button" aria-pressed={done.includes(n)} onClick={() => tick(n)}><span class="box"><Icon name="check" size={18} /></span><span><strong>{t}</strong><small>{m}</small></span></button><a class="link" style={{ minWidth: '56px', justifyContent: 'center' }} href={`#/${to}`} aria-label={`Open ${to} for: ${t}`}>Open</a></li>)}</ol>
    </Screen>
  );
}
