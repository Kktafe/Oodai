import { patch, put, remove, useStore } from '../data/store';
import { newItem, newTemplate, newTopic } from '../domain/defaults';
import { aspects } from '../domain/metadata';
import type { AspectId, Template } from '../domain/types';
import { Badge, Empty, Field, missing, Screen, Select, toast } from '../ui/components';
import { Icon } from '../ui/icons';
import { back, go } from '../ui/router';

export function Templates() {
  const { data } = useStore();
  return (
    <Screen title="Templates" sub="Steps that worked, ready to reuse" tone="template" tab="templates" backTo="topics" foot={<div class="bar"><button class="btn" type="button" onClick={() => go(`plan/${put('templates', newTemplate({ steps: [{ aspect: 'commit', title: '' }] })).id}`)}>New template</button></div>}>
      <div class="stack cards">{data.templates.map((t) => <a key={t.id} class="card" href={`#/plan/${t.id}`}><strong>{t.name || 'No name'}</strong>
        <small>{t.steps.length} {t.steps.length === 1 ? 'step' : 'steps'}, {t.uses ? `used ${t.uses} ${t.uses === 1 ? 'time' : 'times'}${t.uses > 1 ? ', proven' : ''}` : 'not used yet'}</small>
        <span class="steps" style={{ marginTop: '8px' }}>{t.steps.slice(0, 8).map((s, n) => <Badge key={n} a={s.aspect} size={34} />)}</span></a>)}</div>
      {!data.templates.length && <Empty>Close a topic and keep its steps, or write a new template.</Empty>}
    </Screen>
  );
}
export function TemplatePage({ id }: { id: string }) {
  const { data } = useStore(), t = data.templates.find((x) => x.id === id);
  if (!t) return missing('templates');
  const set = (p: Partial<Template>) => patch('templates', id, p), step = (n: number, p: Partial<Template['steps'][number]>) => set({ steps: t.steps.map((s, k) => (k === n ? { ...s, ...p } : s)) });
  const start = () => {
    const topic = put('topics', newTopic({ title: t.name })), at = Date.now();
    t.steps.forEach((s, n) => put('items', newItem({ ...s, topicId: topic.id, createdAt: at + n })));
    set({ uses: t.uses + 1 });
    go(`edit/${topic.id}`);
  };
  return (
    <Screen title={t.name || 'New template'} sub={`${t.steps.length} steps`} tone="template" backTo="templates" showSave foot={<div class="bar"><button class="btn ghost" type="button" onClick={() => set({ steps: [...t.steps, { aspect: 'commit', title: '' }] })}>Add step</button><button class="btn" type="button" onClick={start}>Start a topic</button></div>}>
      <div class="stack narrow">
        <Field id="tp-name" label="Name" value={t.name} onInput={(name) => set({ name })} />
        <Field id="tp-when" label="When to use it" area value={t.when} onInput={(when) => set({ when })} />
        <ol class="stack plain">{t.steps.map((s, n) => <li key={n} class="card stack"><Field id={`s-${n}`} label={`Step ${n + 1}`} area value={s.title} onInput={(title) => step(n, { title })} />
          <div class="bar"><div class="grow"><Select id={`a-${n}`} label="Kind" value={s.aspect} onChange={(v) => step(n, { aspect: v as AspectId | '' })} options={[['', 'Task'], ...aspects.map((a): [string, string] => [a.id, a.name])]} /></div>
            <button class="iconbtn" style={{ alignSelf: 'end' }} type="button" aria-label={`Remove step ${n + 1}`} onClick={() => { const old = t.steps; set({ steps: old.filter((_, k) => k !== n) }); toast('Step removed', 'Undo', () => set({ steps: old })); }}><Icon name="bin" /></button></div></li>)}</ol>
        <button class="link bad" type="button" onClick={() => { remove('templates', id); toast('Deleted', 'Undo', () => put('templates', t)); back('templates'); }}><Icon name="bin" />Delete template</button>
      </div>
    </Screen>
  );
}
