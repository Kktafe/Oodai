import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { getData, patch, patchSettings, put, remove, useStore } from '../data/store';
import { isDay, label, longDay, today } from '../domain/dates';
import { newDay } from '../domain/defaults';
import { affectedBy, doneOn, fillDay, focusOf, freeHours, hoursOf, KIND_NAME, kindOf, leftOver, moveTo, onLeave, planOf, setBlock, unplaced, workdayAfter } from '../domain/day';
import { aspectOf } from '../domain/metadata';
import { doneChanges, isOpen, isPersonal, workItems } from '../domain/rules';
import type { Block, Data, DayKind, DayPlan, Item } from '../domain/types';
import { queueMail } from '../remote/mail';
import { Badge, Confirm, Empty, ItemRow, Pick, Screen, Select, Tip, toast } from '../ui/components';
import { Icon } from '../ui/icons';
import { go } from '../ui/router';

/** Creates the day's plan on its first change. Reads the store, not the screen, so quick taps never overwrite each other. */
export function setDay(day: string, p: Partial<DayPlan>): void {
  const cur = getData().days.find((d) => d.id === day);
  if (cur) patch('days', day, p); else put('days', newDay(day, p));
}
const clockLabel = (h: number) => `${String(h).padStart(2, '0')}:00`;
const keyOf = (b: Pick<Block, 'kind' | 'ref'>) => `${b.kind}:${b.ref}`;

/** Everything that can fill an hour, grouped, with what needs attention first. */
function choices(d: Data, day: string): [string, [string, string][]][] {
  const openTopics = d.topics.filter((t) => t.closedAt === null), mine = new Set(d.topics.filter(isPersonal).map((t) => t.id)), closed = new Set(d.topics.filter((t) => t.closedAt !== null).map((t) => t.id));
  const row = (i: Item): [string, string] => [`item:${i.id}`, `${i.aspect ? `${aspectOf(i.aspect).name}: ` : ''}${i.title || 'Untitled'}`];
  const live = d.items.filter((i) => isOpen(i) && !closed.has(i.topicId)), first = unplaced(d, day), seen = new Set(first.map((i) => i.id));
  const topic = (personal: boolean) => openTopics.filter((t) => isPersonal(t) === personal).map((t): [string, string] => [`topic:${t.id}`, `Topic: ${t.title || 'Untitled'}`]);
  return ([
    ['Needs attention', first.map(row)],
    ['Work topics', topic(false)],
    ['Other work', live.filter((i) => !mine.has(i.topicId) && !seen.has(i.id)).map(row)],
    ['Personal', [...topic(true), ...live.filter((i) => mine.has(i.topicId)).map(row)]],
  ] as [string, [string, string][]][]).filter(([, l]) => l.length);
}
function HourPick({ id, name, value, day, onPick }: { id: string; name: string; value: Block | undefined; day: string; onPick: (to: Omit<Block, 'hour'> | null) => void }) {
  const { data } = useStore(), groups = choices(data, day), now = value ? keyOf(value) : '', f = value && focusOf(data, value);
  const known = groups.some(([, l]) => l.some(([v]) => v === now));
  return <select id={id} aria-label={name} value={now} onChange={(e) => { const [kind, ref] = e.currentTarget.value.split(':'); onPick(ref ? { kind: kind as Block['kind'], ref } : null); }}>
    <option value="">Free</option>{value && !known && <option value={now}>{f ? `${f.title} (finished)` : 'Deleted'}</option>}
    {groups.map(([g, l]) => <optgroup key={g} label={g}>{l.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</optgroup>)}
  </select>;
}

export function DayPage({ id }: { id: string }) {
  const now = today(), day = isDay(id) ? id : now, late = new Date().getHours() >= 15;
  const [view, setView] = useState<'plan' | 'close'>(id === 'close' || (!id && late) ? 'close' : 'plan');
  const tabs = day === now && <Pick cols={2} label="Part of the day" value={view} onPick={setView} options={[['plan', 'Plan'], ['close', 'Close the day']]} />;
  return view === 'close' && day === now ? <Close day={day} tabs={tabs} /> : <Plan key={day} day={day} tabs={tabs} />;
}

function Plan({ day, tabs }: { day: string; tabs: ComponentChildren }) {
  const { data, settings: s } = useStore(), p = planOf(data.days, day), kind = kindOf(data.days, day), now = today(), hour = day === now ? new Date().getHours() : 0;
  const waiting = unplaced(data, day), free = freeHours(data, s, day, hour), hours = hoursOf(s, p.blocks);
  const setKind = (k: DayKind) => { setDay(day, { kind: k }); if (affectedBy(getData(), day).length) go(`replan/${day}`); };
  const fill = () => { const old = p.blocks; setDay(day, { blocks: fillDay(getData(), s, day, hour) }); toast('Placed in your free hours', 'Undo', () => setDay(day, { blocks: old })); };
  const start = () => { if (day === now) { setDay(day, { plannedAt: Date.now() }); patchSettings({ snoozeUntil: 0 }); toast('Day planned'); } go('today'); };
  return (
    <Screen title="My day" sub={`${longDay(day)}, ${KIND_NAME[kind].toLowerCase()}`} backTo="today" showSave tab="day" foot={<>{tabs}<div class="bar"><button class="btn" type="button" onClick={start}>{day === now ? 'Start the day' : 'Done'}</button></div></>}>
      <Tip what="plan" />
      <div class="two narrow">
        <div class="field"><label for="d-day">Day</label><input id="d-day" type="date" value={day} onChange={(e) => { if (isDay(e.currentTarget.value)) go(`day/${e.currentTarget.value}`, true); }} /></div>
        <Select id="d-kind" label="This day is" value={kind === 'off' ? '' : kind} onChange={(v) => setKind(v as DayKind)} options={[...(kind === 'off' ? [['', KIND_NAME.off] as [string, string]] : []), ...(['work', 'am', 'pm', 'leave', 'holiday'] as const).map((k): [string, string] => [k, KIND_NAME[k]])]} />
      </div>
      {affectedBy(data, day).length > 0 && <a class="note bad" href={`#/replan/${day}`}>{affectedBy(data, day).length} things are affected by this day away. Replan them</a>}
      {waiting.length > 0 && <div class={`note ${waiting.length > free.length ? 'bad' : ''}`}>{waiting.length} due {waiting.length === 1 ? 'item has' : 'items have'} no hour yet. {free.length} working {free.length === 1 ? 'hour is' : 'hours are'} free.{waiting.length > free.length ? ' That is more than fits: move or hand over something.' : ''}
        {free.length > 0 && <button class="link" type="button" onClick={fill}>Place them for me</button>}</div>}
      <section class="stack narrow"><h2>What gets which hour</h2>
        {hours.map((h) => { const b = p.blocks.find((x) => x.hour === h), f = b && focusOf(data, b), away = onLeave(data.days, day, h); return (
          <div key={h} class={`hour ${day === now && h === hour ? 'now' : ''} ${away ? 'away' : ''}`}><span class="time">{clockLabel(h)}</span>
            <div class="grow"><HourPick id={`h-${h}`} name={`Focus at ${clockLabel(h)}`} value={b} day={day} onPick={(to) => setDay(day, { blocks: setBlock(planOf(getData().days, day).blocks, h, to) })} />
              {(f || away) && <small>{[away && 'Leave', f && (f.personal ? 'Personal' : 'Work'), f?.item?.aspect && aspectOf(f.item.aspect).name, f?.item?.due && label(f.item.due), f?.item?.doneAt && 'done'].filter(Boolean).join(' · ')}</small>}</div>
            {f ? <a class="mark" href={f.item ? `#/item/${f.item.id}` : `#/topic/${f.topic!.id}`} aria-label={`Open ${f.title}`}>{f.personal ? <span class="badge personal"><Icon name="home" size={21} /></span> : <Badge a={f.item?.aspect ?? ''} />}</a> : <span class="mark" />}
          </div>); })}
      </section>
    </Screen>
  );
}

function Close({ day, tabs }: { day: string; tabs: ComponentChildren }) {
  const { data, settings: s } = useStore(), [ask, setAsk] = useState(false), p = planOf(data.days, day), next = workdayAfter(data.days, day);
  const done = doneOn(data.items, day), work = workItems(done, data.topics), left = leftOver(data, day), first = freeHours({ ...data, days: data.days.filter((d) => d.id !== next || d.kind) }, s, next)[0] ?? s.hourFrom, nextPlan = planOf(data.days, next);
  const act = (i: Item, text: string, change: Partial<Item>) => { patch('items', i.id, change); toast(text, 'Undo', () => put('items', i)); };
  const close = () => { setAsk(false); setDay(day, { closedAt: Date.now(), plannedAt: p.plannedAt ?? Date.now() }); patchSettings({ snoozeUntil: 0 }); go('today'); };
  return (
    <Screen title="Close the day" sub={longDay(day)} backTo="today" showSave tab="day" foot={<>{tabs}<div class="bar"><button class="btn" type="button" onClick={() => (left.length ? setAsk(true) : close())}>{left.length ? `Close with ${left.length} undecided` : 'Close the day'}</button></div></>}>
      <Tip what="close" />
      <section class="narrow"><strong class="figure">{done.length}</strong>finished today{done.length > work.length ? `, ${done.length - work.length} of them personal` : ''}
        {done.map((i) => <ItemRow key={i.id} item={i} people={data.people} />)}
        {!done.length && <Empty>Mark something done and it shows here. Moving work on purpose counts as progress too.</Empty>}</section>
      <section class="stack narrow"><h2>{left.length ? 'Decide each one, so nothing follows you home' : 'Nothing is left undecided'}</h2>
        {left.map((i) => <article key={i.id} class="card"><ItemRow item={i} people={data.people} />
          <div class="four"><button type="button" onClick={() => act(i, `Moved to ${label(next)}`, moveTo(i, day, next))}>{label(next)}</button>
            <button type="button" onClick={() => { act(i, 'Now a Redirect. Choose who takes it.', { aspect: 'redirect', step: 0, direction: 'they-owe', ...moveTo(i, day, next) }); go(`item/${i.id}`); }}>Hand over</button>
            <button type="button" onClick={() => { remove('items', i.id); toast('Dropped', 'Undo', () => put('items', i), 'remove'); }}>Drop</button>
            <button type="button" onClick={() => { patch('items', i.id, doneChanges(i)); queueMail(i.id, 'closed'); toast('Done', 'Undo', () => put('items', i), 'done'); }}>Done</button></div></article>)}</section>
      <section class="stack narrow"><h2>{longDay(next)} starts with</h2>
        <div class="hour"><span class="time">{clockLabel(first)}</span><div class="grow"><HourPick id="next-first" name={`First focus on ${longDay(next)}`} day={next} value={nextPlan.blocks.find((b) => b.hour === first)} onPick={(to) => setDay(next, { blocks: setBlock(planOf(getData().days, next).blocks, first, to) })} /></div></div></section>
      {ask && <Confirm title="Close with open decisions?" text={`${left.length} ${left.length === 1 ? 'item stays' : 'items stay'} late and will be waiting in the morning.`} yes="Close anyway" onYes={close} onNo={() => setAsk(false)} />}
    </Screen>
  );
}
