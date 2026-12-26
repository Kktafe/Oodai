import { useStore } from '../data/store';
import { longDay, today } from '../domain/dates';
import { needsBoss, todayList } from '../domain/rules';
import type { Item } from '../domain/types';
import { Empty, ItemRow, Screen } from '../ui/components';
import { Icon } from '../ui/icons';

export function Today() {
  const { data, settings } = useStore();
  const list = todayList(data.items, data.topics), open = data.topics.filter((t) => t.closedAt === null), boss = data.topics.filter(needsBoss);
  const part = (name: string, items: Item[], max = 50) => items.length > 0 && <section><h2>{name}</h2>{items.slice(0, max).map((i) => <ItemRow key={i.id} item={i} people={data.people} />)}</section>;
  const nothing = !list.now.length && !list.waiting.length && !list.later.length && !list.unsorted.length;
  const hello = settings.profileName.trim() ? `Hello ${settings.profileName.trim()}. ` : '';
  return (
    <Screen title={longDay(today())} sub={`${hello}${open.length} ${open.length === 1 ? 'topic' : 'topics'} open`} tab="today" gear>
      {boss.map((t) => <a key={t.id} class="note bad" href={`#/topic/${t.id}`}>Tell your boss about “{t.title || 'Untitled'}” before you share it wider</a>)}
      {nothing && <section><h2>A clear day</h2><Empty>Tap + to capture the first thing on your mind, or start a topic from a template.</Empty></section>}
      {part('Sort these', list.unsorted)}
      {part('Do these first', list.now)}
      {part('Waiting for others', list.waiting)}
      {part('Coming up', list.later, 8)}
      <section>
        <a class="row" href="#/review"><Icon name="check" /><strong class="grow">Weekly review</strong></a>
        <a class="row" href="#/templates"><Icon name="template" /><strong class="grow">Templates</strong></a>
        <a class="row" href="#/settings"><Icon name="gear" /><strong class="grow">Settings</strong></a>
      </section>
    </Screen>
  );
}
