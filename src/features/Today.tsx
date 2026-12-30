import { useState } from 'preact/hooks';
import { useStore } from '../data/store';
import { longDay, today } from '../domain/dates';
import { needsBoss, partnerGaps, todayList, workTopics } from '../domain/rules';
import { focusNow, planOf } from '../domain/day';
import type { Item } from '../domain/types';
import { Empty, ItemRow, Screen } from '../ui/components';
import { Icon } from '../ui/icons';

export function Today() {
  const { data, settings } = useStore();
  const list = todayList(data.items, data.topics), open = workTopics(data.topics).filter((t) => t.closedAt === null), boss = data.topics.filter(needsBoss);
  const gaps = [...list.unsorted, ...list.now, ...list.waiting, ...list.later].map((i) => ({ i, p: data.people.find((x) => x.id === i.personId) })).map(({ i, p }) => ({ i, p, g: partnerGaps(i, p) })).filter((x) => x.g.length);
  const part = (name: string, items: Item[], max = 50) => items.length > 0 && <section><h2>{name}</h2>{items.slice(0, max).map((i) => <ItemRow key={i.id} item={i} people={data.people} />)}</section>;
  const day = planOf(data.days, today()), hour = new Date().getHours(), focus = focusNow(data, today(), hour), [peek, setPeek] = useState(false), rest = day.closedAt !== null && !peek;
  const nothing = !list.now.length && !list.waiting.length && !list.later.length && !list.unsorted.length && !list.personal.length;
  const hello = settings.profileName.trim() ? `Hello ${settings.profileName.trim()}. ` : '';
  return (
    <Screen title={longDay(today())} sub={`${hello}${open.length} ${open.length === 1 ? 'topic' : 'topics'} open`} tab="today" gear>
      {rest ? <section class="stack"><p class="note good"><strong>Your day is closed.</strong> Work is out of sight until morning. The evening is yours.</p><button class="link" type="button" onClick={() => setPeek(true)}>Show work anyway</button></section>
        : <a class="card trim" href="#/day"><small>{focus ? `Now, ${String(hour).padStart(2, '0')}:00${focus.personal ? ', personal' : ''}` : 'My day'}</small><strong>{focus ? focus.title : day.plannedAt || day.blocks.length ? 'This hour is free' : 'Plan your day'}</strong></a>}
      {!rest && <>
      {boss.map((t) => <a key={t.id} class="note bad" href={`#/topic/${t.id}`}>Tell your boss about “{t.title || 'Untitled'}” before you share it wider</a>)}
      {gaps.map(({ i, p, g }) => <a key={i.id} class="note bad" href={`#/item/${i.id}`}>“{i.title || 'Untitled'}” is with {p?.name || 'a partner'}, but not settled: {g.join(', ')}</a>)}
      {nothing && <section><h2>A clear day</h2><Empty>Tap + to capture the first thing on your mind, or start a topic from a template.</Empty></section>}
      {part('Sort these', list.unsorted)}
      {part('Do these first', list.now)}
      {part('Waiting for others', list.waiting)}
      {part('Coming up', list.later, 8)}
      </>}
      {part('Personal', list.personal)}
      <section>
        <a class="row" href="#/review"><Icon name="check" /><strong class="grow">Weekly review</strong></a>
        <a class="row" href="#/templates"><Icon name="template" /><strong class="grow">Templates</strong></a>
        <a class="row" href="#/settings"><Icon name="gear" /><strong class="grow">Settings</strong></a>
      </section>
    </Screen>
  );
}
