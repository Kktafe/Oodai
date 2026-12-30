import { patch, put, remove, useStore } from '../data/store';
import { newPerson } from '../domain/defaults';
import { personas } from '../domain/metadata';
import { balance, isOpen, workItems } from '../domain/rules';
import { PERSONAS, type AspectId, type Person, type PersonaId } from '../domain/types';
import { Empty, Field, ItemRow, missing, Screen, Select, toast } from '../ui/components';
import { Icon } from '../ui/icons';
import { back, go } from '../ui/router';

const TONE: Record<PersonaId, AspectId | 'mentor'> = { boss: 'commit', pmo: 'meet', peer: 'redirect', colleague: 'deploy', virtual: 'template', partner: 'support', mentor: 'mentor' };
export function timeThere(zone: string, now = new Date()): string {
  if (!zone) return '';
  try { return new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit' }).format(now); } catch { return ''; }
}
const zones = (): string[] => (typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []);

export function People() {
  const { data } = useStore(), work = workItems(data.items, data.topics);
  const part = (name: string, ids: PersonaId[]) => {
    const list = data.people.filter((p) => ids.includes(p.persona)).sort((a, b) => ids.indexOf(a.persona) - ids.indexOf(b.persona) || a.name.localeCompare(b.name));
    return list.length > 0 && <section><h2>{name}</h2>{list.map((p) => { const b = balance(p, work), t = timeThere(p.timeZone); return (
      <a key={p.id} class="row" href={`#/person/${p.id}`}><span class="avatar" data-tone={TONE[p.persona]}>{[...p.name.trim()][0]?.toUpperCase() ?? '?'}</span>
        <span class="grow"><strong>{p.name || 'No name'}</strong><small>{[personas[p.persona].name, t && `${t} there now`].filter(Boolean).join(' · ')}</small></span>
        <span class="due">{[b.iOwe && `I owe ${b.iOwe}`, b.theyOwe && `Owes me ${b.theyOwe}`].filter(Boolean).join(', ')}</span></a>); })}</section>;
  };
  return (
    <Screen title="People" sub="Promises, both ways" tone="meet" tab="people" gear foot={<div class="bar"><button class="btn" type="button" onClick={() => go(`person/${put('people', newPerson()).id}`)}>Add a person</button></div>}>
      {part('Up and across', ['boss', 'pmo', 'mentor', 'peer'])}{part('My team', ['colleague', 'virtual'])}{part('Partners we direct', ['partner'])}
      {!data.people.length && <Empty>Add your boss, PMO, peers and team. Each gets their own coaching and wording.</Empty>}
      <p class="lab">Keep notes factual, as if the person could read them.</p>
    </Screen>
  );
}
export function PersonPage({ id }: { id: string }) {
  const { data } = useStore(), p = data.people.find((x) => x.id === id);
  if (!p) return missing('people');
  const m = personas[p.persona], set = (x: Partial<Person>) => patch('people', id, x), items = workItems(data.items, data.topics).filter((i) => i.personId === id && isOpen(i));
  return (
    <Screen title={p.name || 'New person'} sub={m.name} tone="meet" backTo="people" showSave>
      <div class="stack narrow">
        <Field id="p-name" label="Name" value={p.name} onInput={(name) => set({ name })} />
        <Select id="p-persona" label="Persona" value={p.persona} onChange={(v) => set({ persona: v as PersonaId })} options={PERSONAS.map((k) => [k, personas[k].name])} />
        <Field id="p-email" label="Mail address" type="email" value={p.email} onInput={(email) => set({ email })} hint="Used only for mail drafts." />
        <Field id="p-zone" label="Time zone" list="zones" value={p.timeZone} placeholder="Asia/Kolkata" onInput={(timeZone) => set({ timeZone })} hint={timeThere(p.timeZone) && `${timeThere(p.timeZone)} there now`} />
        <datalist id="zones">{zones().map((z) => <option key={z} value={z} />)}</datalist>
        <Field id="p-note" label="Note" area value={p.note} onInput={(note) => set({ note })} />
        <dl class="card coach"><dt>Your stance</dt><dd>{m.stance}</dd><dt>They care about</dt><dd>{m.cares}</dd><dt>Best format</dt><dd>{m.format}</dd><dt>Do</dt><dd>{m.do}</dd><dt>Do not</dt><dd>{m.dont}</dd><dt>Rhythm</dt><dd>{m.cadence}</dd></dl>
        {items.length > 0 && <section><h2>Open between us</h2>{items.map((i) => <ItemRow key={i.id} item={i} people={data.people} />)}</section>}
        <button class="link bad" type="button" onClick={() => { remove('people', id); toast('Deleted', 'Undo', () => put('people', p)); back('people'); }}><Icon name="bin" />Delete</button>
      </div>
    </Screen>
  );
}
