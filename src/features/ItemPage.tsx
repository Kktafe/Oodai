import { patch, put, remove, useStore } from '../data/store';
import { download } from '../data/backup';
import { agentBrief, safeUrl } from '../domain/brief';
import { today } from '../domain/dates';
import { directionFor } from '../domain/defaults';
import { calendarFile } from '../domain/ics';
import { aspectOf, personas } from '../domain/metadata';
import { isPersonal, needsPartnerChecks, PARTNER_CHECKS } from '../domain/rules';
import type { AspectId, Item, PersonaId } from '../domain/types';
import { canMail } from '../domain/mail';
import { queueMail } from '../remote/mail';
import { AspectBar, copy, Field, missing, PersonPick, Pick, Screen, Select, Tip, toast } from '../ui/components';
import { Icon } from '../ui/icons';
import { back, go } from '../ui/router';
import { finish, reopen } from './finish';

/** Which persona an item speaks to: the chosen person, or the most usual one for its pleat. */
const USUAL: Record<AspectId, PersonaId> = { commit: 'boss', meet: 'peer', deploy: 'colleague', support: 'pmo', redirect: 'peer', prompt: 'peer', template: 'colleague' };

export function ItemPage({ id }: { id: string }) {
  const { data, settings } = useStore(), i = data.items.find((x) => x.id === id);
  if (!i) return missing('today');
  const set = (p: Partial<Item>) => patch('items', id, p);
  const meta = i.aspect ? aspectOf(i.aspect) : undefined, person = data.people.find((p) => p.id === i.personId), persona = person?.persona ?? (i.aspect ? USUAL[i.aspect] : 'boss');
  const topic = data.topics.find((t) => t.id === i.topicId), agent = data.agents.find((a) => a.id === i.agentId);
  const agents = data.agents.filter((a) => a.enabled || a.id === i.agentId), url = agent ? safeUrl(agent.url) : '';
  const pick = (aspect: AspectId) => { if (aspect !== i.aspect) set({ aspect, step: 0, direction: directionFor(aspect) }); };
  const done = () => { finish(i); back('today'); };
  // The last status says it is finished, so it counts as finished. An earlier one on finished work opens it again.
  const status = (n: number) => { if (meta && n === meta.flow.length - 1) { if (!i.doneAt) finish(i); } else set({ step: n, doneAt: null }); };
  const del = () => { remove('items', id); toast('Deleted', 'Undo', () => put('items', i), 'remove'); back('today'); };
  const calendar = () => { download(new File([calendarFile(i.id, i.title || 'Planner item', i.due, meta ? `${meta.name}${topic ? `, ${topic.title}` : ''}` : '')], 'planner-reminder.ics', { type: 'text/calendar' })); toast('Calendar file saved. Open it to add the reminder.'); };
  const handOver = async () => {
    if (!agent || !(await copy(agentBrief(i, topic, agent)))) return;
    if (i.step === 0) set({ step: 1 });
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
    toast(url ? 'Brief copied. Paste it into the project.' : 'Brief copied. Add this agent’s link in Settings to open it from here.');
  };
  return (
    <Screen title={meta?.name ?? (topic ? 'Task' : 'Sort this')} sub={meta?.what ?? (topic ? 'Pick a pleat only if it needs more detail' : 'Pick the pleat it belongs to')} tone={i.aspect || 'main'} backTo={i.topicId ? `topic/${i.topicId}` : 'today'} showSave foot={<>
      <AspectBar value={i.aspect} settings={settings} keep={i.aspect} onPick={pick} />
      <div class="bar">
        {i.doneAt ? <button class="btn ghost" type="button" onClick={() => reopen(i)}>Open again</button> : <>
          <a class="btn ghost" href={`#/nudge/${id}`}>Follow up</a><button class="btn" type="button" onClick={done}>Mark done</button></>}
      </div></>}>
      <div class="stack narrow">
        {i.aspect && <Tip what={i.aspect} />}
        <Field id="i-title" label="What is it?" area value={i.title} onInput={(title) => set({ title })} />
        <Select id="i-topic" label="Topic" value={topic ? i.topicId : ''} onChange={(topicId) => set({ topicId })} options={[['', 'No topic'], ...data.topics.filter((t) => !t.closedAt || t.id === i.topicId).map((t): [string, string] => [t.id, t.title || 'Untitled'])]} />
        <div class="two">
          <PersonPick id="i-who" label={meta?.who ?? 'Who'} value={i.personId} onChange={(personId) => { if (personId !== i.personId) { set({ personId, partnerChecks: [false, false, false] }); if (personId) queueMail(id, 'assigned'); } }} />
          <Field id="i-due" label={meta?.due ?? 'Due date'} type="date" value={i.due} onInput={(due) => set({ due })} />
        </div>
        {needsPartnerChecks(i, person) && <section class="card trim"><h2>Before {person?.name || 'the partner'} starts</h2>
          {PARTNER_CHECKS.map((c, n) => <button key={c} class="check" type="button" aria-pressed={i.partnerChecks[n] ?? false} onClick={() => set({ partnerChecks: i.partnerChecks.map((v, k) => (k === n ? !v : v)) })}><span class="box"><Icon name="check" size={18} /></span><span>{c}</span></button>)}
          <small>Anything left open stays on your Today list.</small></section>}
        {meta && <>
          <div class="field"><span class="lab">Status</span><div class="steps" role="group" aria-label="Status">{meta.flow.map((s, n) => <button key={s} type="button" aria-pressed={n === i.step} onClick={() => status(n)}>{s}</button>)}</div></div>
          <div class="field"><span class="lab">Who owes whom</span><Pick label="Direction" value={i.direction} onPick={(direction) => set({ direction })} options={[['i-owe', 'I owe'], ['they-owe', 'They owe me']]} /></div>
          {i.aspect === 'commit' && <div class="field"><label for="i-sure">How sure am I: {i.confidence}%</label><input id="i-sure" type="range" min="10" max="100" step="10" value={i.confidence} onInput={(e) => set({ confidence: Number(e.currentTarget.value) })} /></div>}
          {meta.fields.map((f) => <Field key={f.key} id={f.key.replace('.', '-')} label={f.label} area value={i.fields[f.key] ?? ''} onInput={(v) => set({ fields: { ...i.fields, [f.key]: v } })} />)}
        </>}
        {i.aspect === 'deploy' && !isPersonal(topic) && <section class="card trim stack"><h2>Hand to an agent</h2>
          <Select id="i-agent" label="Agent" value={agent ? i.agentId : ''} onChange={(agentId) => set({ agentId })} options={[['', 'No agent'], ...agents.map((a): [string, string] => [a.id, a.name || 'No name'])]} />
          {agent && <><small>This copies a brief and opens the project. You paste and send it, so nothing leaves the phone before that. People’s names are left out.</small>
            <button class="btn" type="button" onClick={() => void handOver()}><Icon name="agent" />{url ? `Copy brief and open ${agent.name || 'agent'}` : 'Copy brief'}</button>
            {!url && <a class="link" href="#/settings/agents">Add this agent’s link</a>}
            <Field id="i-result" label="Result from the agent" hint="Paste it here, check it yourself, then set the status to Checked." area value={i.agentResult} onInput={(agentResult) => set({ agentResult })} /></>}
        </section>}
        {meta && <details class="card coach" open><summary>Coach: {meta.coach}<Icon name="down" /></summary>
          <dl><dt>Aim</dt><dd>{meta.goal}</dd><dt>Example for {personas[persona].name}</dt><dd>{meta.say[persona]}</dd>
            {meta.models.map(([k, v]) => <><dt>{k}</dt><dd>{v}</dd></>)}<dt>Avoid</dt><dd>{meta.trap}</dd><dt>Done when</dt><dd>{meta.done}</dd></dl></details>}
        {settings.mailOn && canMail(data, i) && <button class="btn ghost" type="button" onClick={() => { if (queueMail(id, i.doneAt ? 'closed' : 'progress')) toast('Mail draft is waiting', 'See it', () => go('settings/mail')); }}>Draft a mail</button>}
        <div class="bar">{i.due >= today() && i.due && <button class="link" type="button" onClick={calendar}><Icon name="meet" />Add to calendar</button>}<button class="link bad" type="button" onClick={del}><Icon name="bin" />Delete</button></div>
      </div>
    </Screen>
  );
}
