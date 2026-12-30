import { useState } from 'preact/hooks';
import { patch, patchSettings, put, remove, useStore } from '../data/store';
import { label, stamp } from '../domain/dates';
import { newItem, newPerson, newTemplate, newTopic } from '../domain/defaults';
import { aspects } from '../domain/metadata';
import { finish, reopen } from './finish';
import { cloneTopic, creditNames, isOpen, isPersonal, namesOf, needsBoss, nextDay, progressOf, splitNames, stepsOf, taskLines } from '../domain/rules';
import type { AspectId, Data, Origin, Topic } from '../domain/types';
import { dropDictation } from '../speech/dictate';
import { AspectBar, Confirm, Empty, Field, ItemRow, missing, PeoplePick, PersonPick, Pick, ProgressBar, Screen, Sheet, Tip, toast } from '../ui/components';
import { Icon } from '../ui/icons';
import { go } from '../ui/router';

const ORIGIN: Record<Origin, string> = { own: 'My own idea', assigned: 'Assigned to me', regular: 'Regular duty', personal: 'Personal' };

function Card({ t, data }: { t: Topic; data: Data }) {
  const items = data.items.filter((i) => i.topicId === t.id), p = progressOf(t.id, items), tasks = items.filter((i) => !i.aspect).length, open = items.filter(isOpen);
  const next = open.filter((i) => nextDay(i)).sort((a, b) => nextDay(a).localeCompare(nextDay(b)))[0] ?? open[0];
  const count = aspects.map((a) => ({ a, n: items.filter((i) => i.aspect === a.id).length })).filter((x) => x.n);
  return (
    <a class="card" href={`#/topic/${t.id}`}>
      <span class="weave">{count.map(({ a, n }) => <span key={a.id} data-tone={a.id} style={{ flex: n }} />)}{tasks > 0 && <span data-tone="main" style={{ flex: tasks }} />}</span>
      <strong>{t.title || 'Untitled topic'}</strong>
      <small>{[ORIGIN[t.origin], t.closedAt ? `closed ${stamp(t.closedAt)}` : t.due ? `due ${label(t.due)}` : 'no date yet'].join(' · ')}</small>
      {p ? <ProgressBar p={p} /> : <small>No tasks yet</small>}
      <small>{[tasks && `${tasks} ${tasks === 1 ? 'task' : 'tasks'}`, ...count.map(({ a, n }) => `${n} ${a.name.toLowerCase()}`)].filter(Boolean).join(', ')}</small>
      {!t.closedAt && (needsBoss(t) ? <span class="due hot">Tell your boss before you share this wider</span> : next && <span>Next: {next.title || 'Untitled'}</span>)}
    </a>
  );
}

export function Topics() {
  const { data } = useStore(), [show, set] = useState<Origin | 'all' | 'closed'>('all'), [find, setFind] = useState('');
  const q = find.trim().toLowerCase();
  const has = (t: Topic) => !q || t.title.toLowerCase().includes(q) || data.items.some((i) => i.topicId === t.id && i.title.toLowerCase().includes(q));
  const list = data.topics.filter((t) => (show === 'personal' ? isPersonal(t) : !isPersonal(t) && (show === 'closed' ? t.closedAt !== null : t.closedAt === null && (show === 'all' || t.origin === show))) && has(t))
    .sort((a, b) => Number(!!a.closedAt) - Number(!!b.closedAt) || (a.due || '9999').localeCompare(b.due || '9999') || b.createdAt - a.createdAt);
  return (
    <Screen title="Topics" sub="Each stripe is woven from its pleats" tab="topics" gear foot={<>
      <Pick cols={3} label="Show" value={show} onPick={set} options={[['all', 'All work'], ['own', 'Own'], ['assigned', 'Assigned'], ['regular', 'Regular'], ['personal', 'Personal'], ['closed', 'Closed']]} />
      <div class="bar"><a class="btn ghost" href="#/templates">From template</a><button class="btn" type="button" onClick={() => go(`edit/${put('topics', newTopic(show === 'personal' ? { origin: 'personal' } : {})).id}`)}>New topic</button></div></>}>
      {data.topics.length > 3 && <Field id="find" label="Find" type="search" value={find} onInput={setFind} />}
      <div class="stack cards">{list.map((t) => <Card key={t.id} t={t} data={data} />)}</div>
      {!list.length && <Empty>{q ? 'Nothing matches.' : show === 'closed' ? 'No closed topics yet.' : 'No topics here. Start one below.'}</Empty>}
    </Screen>
  );
}

export function TopicPage({ id }: { id: string }) {
  const { data, settings } = useStore(), [pick, set] = useState<AspectId | ''>(''), [ask, setAsk] = useState(false), [after, setAfter] = useState(false);
  const t = data.topics.find((x) => x.id === id);
  if (!t) return missing('topics');
  const items = data.items.filter((i) => i.topicId === id).sort((a, b) => Number(!isOpen(a)) - Number(!isOpen(b)) || (nextDay(a) || '9999').localeCompare(nextDay(b) || '9999'));
  const shown = pick ? items.filter((i) => i.aspect === pick) : items, open = items.filter(isOpen).length;
  const groups = [{ id: '' as const, name: 'Tasks' }, ...aspects.map((a) => ({ id: a.id, name: a.name }))], p = progressOf(id, items), kind = pick ? aspects.find((a) => a.id === pick)!.name.toLowerCase() : 'task';
  const draft = settings.taskDrafts[id] ?? '', write = (text: string) => { const rest = Object.entries(settings.taskDrafts).filter(([k]) => k !== id); patchSettings({ taskDrafts: Object.fromEntries(text ? [...rest, [id, text]] : rest) }); };
  const add = () => {
    const lines = taskLines(draft), at = Date.now();
    if (!lines.length) { toast('Type what has to be done first.'); document.getElementById('t-add')?.focus(); return; }
    dropDictation('t-add');
    const made = lines.map((title, n) => put('items', newItem({ title, topicId: id, aspect: pick, createdAt: at + n })));
    write('');
    toast(made.length === 1 ? 'Added' : `${made.length} added`, made.length === 1 ? 'Open' : 'Undo', () => { if (made.length === 1) go(`item/${made[0]!.id}`); else for (const i of made) remove('items', i.id); });
  };
  const told = () => { const old = t.bossKnowsAt; patch('topics', id, { bossKnowsAt: old ? null : Date.now() }); if (old) toast('Marked as not told', 'Undo', () => patch('topics', id, { bossKnowsAt: old })); };
  const close = () => { setAsk(false); patch('topics', id, { closedAt: Date.now() }); setAfter(true); };
  const keep = () => {
    const tpl = put('templates', newTemplate({ name: t.title, when: t.closing, steps: stepsOf(items) }));
    go(`plan/${tpl.id}`);
  };
  const clone = () => {
    const c = cloneTopic(t, items);
    put('topics', c.topic); for (const i of c.items) put('items', i);
    go(`edit/${c.topic.id}`);
    toast('Copied, without dates', 'Undo', () => { for (const i of c.items) remove('items', i.id); remove('topics', c.topic.id); go(`topic/${id}`, true); });
  };
  const by = namesOf([t.assignedById], data.people)[0] ?? t.assignedBy.trim();
  return (
    <Screen title={t.title || 'Untitled topic'} sub={[t.origin === 'assigned' && by ? `Assigned by ${by}` : ORIGIN[t.origin], t.due && `due ${label(t.due)}`].filter(Boolean).join(', ')} backTo="topics" foot={<>
      <AspectBar value={pick} settings={settings} onPick={(a) => set(a === pick ? '' : a)} />
      {!t.closedAt && <div class="adder" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); add(); } }}>
        <div class="grow"><Field id="t-add" label={`Add a ${kind}`} area enterKeyHint="done" value={draft} onInput={write} /></div><button class="btn" type="button" aria-label={`Add ${kind}`} onClick={add}><Icon name="plus" />Add</button></div>}</>}>
      {p && <section class="card trim"><ProgressBar p={p} big />{p.percent === 100 && !t.closedAt && <><small>{t.closing ? `Everything is done. Is this true now: “${t.closing}”` : 'Everything is done. Add what is missing, or close it.'}</small><button class="btn" type="button" onClick={close}>Close this topic</button></>}</section>}
      <a class="card trim" href={`#/edit/${id}`}><small>Closed means</small><span>{t.closing || 'Not written yet. Tap to say what closed looks like.'}</span></a>
      {!isPersonal(t) && <div class="two">
        <button class={`note ${t.bossKnowsAt ? 'good' : needsBoss(t) ? 'bad' : ''}`} style={{ border: '0', textAlign: 'left' }} type="button" aria-pressed={t.bossKnowsAt !== null} onClick={told}><strong>{t.bossKnowsAt ? 'Boss knows' : 'Boss not told yet'}</strong><br />{t.bossKnowsAt ? stamp(t.bossKnowsAt) : 'Tap once told'}</button>
        <a class="note" style={{ textDecoration: 'none' }} href={`#/edit/${id}`}><strong>Credit to</strong><br />{creditNames(t, data.people) || 'Who helped?'}</a>
      </div>}
      <section><h2>{pick ? `${aspects.find((a) => a.id === pick)!.name} only` : 'Everything on this topic'}</h2>
        {shown.length ? <div class="board">{groups.map((g) => ({ g, rows: shown.filter((i) => i.aspect === g.id) })).filter((x) => x.rows.length).map(({ g, rows }) => (
          <div class="col" key={g.id} data-tone={g.id || 'main'}><h3>{g.id && <Icon name={g.id} size={20} />}<span class="grow">{g.name}</span><small>{rows.filter((i) => !isOpen(i)).length} of {rows.length}</small></h3>{rows.map((i) => <ItemRow key={i.id} item={i} people={data.people} onTick={() => (i.doneAt ? reopen(i) : finish(i))} />)}</div>))}</div>
          : <Empty>{pick ? 'None of these yet. Add one below.' : 'Write down everything this topic needs, one task at a time, or paste a list. Each one you finish moves the topic forward.'}</Empty>}
      </section>
      {t.closedAt ? <section class="stack"><p class="note good">Closed {stamp(t.closedAt)}</p><button class="btn" type="button" onClick={keep}>Save as template</button><button class="btn ghost" type="button" onClick={() => patch('topics', id, { closedAt: null })}>Open again</button></section>
        : p?.percent !== 100 && <button class="link" type="button" onClick={() => (open ? setAsk(true) : close())}>Close this topic</button>}
      <button class="link" type="button" onClick={clone}><Icon name="template" />Make a copy</button>
      {after && <Sheet title="Topic closed" onClose={() => setAfter(false)}><p>Keep the steps that worked, so the next one starts faster.</p>
        <button class="btn" type="button" onClick={keep}>Save as template</button><button class="btn ghost" type="button" onClick={clone}>Make a copy</button>
        <div class="bar"><button class="btn ghost" type="button" onClick={() => { setAfter(false); patch('topics', id, { closedAt: null }); }}>Undo</button><button class="btn ghost" type="button" onClick={() => setAfter(false)}>Finish</button></div></Sheet>}
      {ask && <Confirm title="Close this topic?" text={`${open} ${open === 1 ? 'item is' : 'items are'} still open. They stay in the topic but leave your Today list.`} yes="Close topic" onYes={close} onNo={() => setAsk(false)} />}
    </Screen>
  );
}

/** Names typed in an earlier version that match nobody yet. They are kept until the user turns each into a person. */
const Typed = ({ text, onLink }: { text: string; onLink: (id: string, rest: string) => void }) => {
  const names = splitNames(text);
  return <div class="note">Typed earlier. Tap a name to add it to People.
    <div class="steps">{names.map((n) => <button key={n} type="button" onClick={() => onLink(put('people', newPerson({ name: n })).id, names.filter((x) => x !== n).join(', '))}>{n}</button>)}</div></div>;
};

export function TopicEdit({ id }: { id: string }) {
  const { data } = useStore(), [ask, setAsk] = useState(false), t = data.topics.find((x) => x.id === id);
  if (!t) return missing('topics');
  const set = (p: Partial<Topic>) => patch('topics', id, p), n = data.items.filter((i) => i.topicId === id).length;
  const del = () => { for (const i of data.items) if (i.topicId === id) remove('items', i.id); remove('topics', id); go('topics', true); };
  return (
    <Screen title="Topic details" sub="Only the title matters now" backTo={`topic/${id}`} showSave foot={<div class="bar"><button class="btn" type="button" onClick={() => go(`topic/${id}`, true)}>Open topic</button></div>}>
      <div class="stack narrow">
        <Tip what="topic" />
        <Field id="t-title" label="Title" area value={t.title} onInput={(title) => set({ title })} />
        <div class="field"><span class="lab">Where it came from</span><Pick cols={2} label="Origin" value={t.origin} onPick={(origin) => set({ origin })} options={[['own', 'My idea'], ['assigned', 'Assigned'], ['regular', 'Regular duty'], ['personal', 'Personal']]} /></div>
        {t.origin === 'personal' && <p class="note">Kept out of work lists, counts, boss reminders and agent briefs. It is still in your backup file.</p>}
        {t.origin === 'assigned' && <><PersonPick id="t-by" label="Assigned by" value={t.assignedById} onChange={(assignedById) => set({ assignedById, assignedBy: '' })} />{t.assignedBy && !t.assignedById && <Typed text={t.assignedBy} onLink={(x, assignedBy) => set({ assignedById: x, assignedBy })} />}</>}
        {t.origin === 'own' && <p class="note">Your own idea: tell your boss early. The app reminds you until you mark it.</p>}
        <Field id="t-due" label="Due date" type="date" value={t.due} onInput={(due) => set({ due })} />
        <Field id="t-closing" label="Closed means" hint="Say what everyone will see when it is finished." area value={t.closing} onInput={(closing) => set({ closing })} />
        {!isPersonal(t) && <><PeoplePick id="t-credit" label="Credit to" ids={t.creditIds} onChange={(creditIds) => set({ creditIds })} />{t.credit && <Typed text={t.credit} onLink={(x, credit) => set({ creditIds: [...t.creditIds, x], credit })} />}</>}
        <button class="link bad" type="button" onClick={() => setAsk(true)}><Icon name="bin" />Delete topic</button>
      </div>
      {ask && <Confirm title="Delete this topic?" text={n ? `Its ${n} ${n === 1 ? 'item goes' : 'items go'} too. This cannot be undone.` : 'This cannot be undone.'} yes="Delete" onYes={del} onNo={() => setAsk(false)} />}
    </Screen>
  );
}
