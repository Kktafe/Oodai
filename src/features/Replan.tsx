import { useState } from 'preact/hooks';
import { patch, put, useStore } from '../data/store';
import { isDay, label, longDay } from '../domain/dates';
import { affectedBy, applyFix, FIX_NAME, KIND_NAME, kindOf, moveNote, type Affected, type Fix } from '../domain/day';
import type { Item } from '../domain/types';
import { copy, Empty, ItemRow, missing, Pick, Screen, toast } from '../ui/components';
import { go } from '../ui/router';

export function Replan({ id: day }: { id: string }) {
  const { data } = useStore(), [picked, setPicked] = useState<Record<string, Fix>>({}), [notes, setNotes] = useState<{ item: Item; text: string }[]>([]), [handed, setHanded] = useState<Item[]>([]);
  if (!isDay(day)) return missing('day');
  const list = affectedBy(data, day), fixOf = (a: Affected) => picked[a.item.id] ?? a.suggest;
  const where = (a: Affected) => { const c = applyFix(data, a, fixOf(a), day), to = c.due || c.promptAt; return to ? `to ${label(to)}` : ''; };
  const apply = () => {
    const before = list.map((a) => a.item), say: { item: Item; text: string }[] = [], give: Item[] = [];
    for (const a of list) {
      const fix = fixOf(a), c = applyFix(data, a, fix, day);
      if (fix === 'hand') give.push(a.item);
      if (fix === 'move' && c.due) say.push({ item: a.item, text: moveNote(a.item, data.people.find((p) => p.id === a.item.personId), day, c.due) });
      if (Object.keys(c).length) patch('items', a.item.id, c);
    }
    setNotes(say); setHanded(give);
    toast('Plan updated', 'Undo', () => { for (const i of before) put('items', i); setNotes([]); setHanded([]); });
    if (!say.length && !give.length) go(`day/${day}`, true);
  };
  const done = notes.length > 0 || handed.length > 0;
  return (
    <Screen title={done ? 'Tell the people affected' : 'Replan around your leave'} sub={`${longDay(day)}, ${KIND_NAME[kindOf(data.days, day)].toLowerCase()}`} backTo={`day/${day}`} foot={<div class="bar">
      {done ? <button class="btn" type="button" onClick={() => go(`day/${day}`, true)}>Back to my day</button> : <><button class="btn ghost" type="button" onClick={() => go(`day/${day}`, true)}>Not now</button><button class="btn" type="button" disabled={!list.length} onClick={apply}>Apply</button></>}</div>}>
      {done ? <div class="stack narrow">
        {notes.map(({ item, text }) => <article key={item.id} class="card stack"><p>{text}</p><button class="btn ghost" type="button" onClick={() => void copy(text).then((ok) => { if (ok) toast('Copied'); })}>Copy message</button></article>)}
        {handed.length > 0 && <section><h2>Choose who takes these</h2>{handed.map((i) => <ItemRow key={i.id} item={data.items.find((x) => x.id === i.id) ?? i} people={data.people} />)}</section>}
      </div> : <div class="stack narrow">
        <p class="lab">Nothing changes until you tap Apply. This covers what is in Oodai, not your office calendar.</p>
        {list.map((a) => <article key={a.item.id} class="card stack"><ItemRow item={a.item} people={data.people} /><p class="lab">{a.why}{where(a) && `. ${FIX_NAME[fixOf(a)]} ${where(a)}`}</p>
          <Pick cols={2} label={`What to do with ${a.item.title || 'this'}`} value={fixOf(a)} onPick={(f) => setPicked({ ...picked, [a.item.id]: f })} options={a.fixes.map((f) => [f, FIX_NAME[f]])} /></article>)}
        {!list.length && <Empty>Nothing in Oodai is affected by this day.</Empty>}
      </div>}
    </Screen>
  );
}
