import { getData, patch, put, remove, useStore } from '../data/store';
import { stamp } from '../domain/dates';
import { newNote } from '../domain/defaults';
import { MENTOR_CHECKS, mentorMessage, mentorReady } from '../domain/rules';
import { copy, Field, Screen, toast } from '../ui/components';
import { Icon } from '../ui/icons';

export function Mentor() {
  const { data } = useStore(), all = [...data.notes].sort((a, b) => b.createdAt - a.createdAt);
  const n = all.find((x) => x.sharedAt === null), past = all.filter((x) => x.sharedAt !== null);
  // The first keystroke creates the note, so it is saved from the start.
  // It asks the store, not the screen, because fast typing can outrun the drawing.
  const write = (text: string) => { const n = getData().notes.find((x) => x.sharedAt === null); if (n) patch('notes', n.id, { text }); else put('notes', newNote({ text })); };
  const tick = (k: number) => { if (n) patch('notes', n.id, { checks: n.checks.map((c, i) => (i === k ? !c : c)) }); else { const f = newNote(); put('notes', { ...f, checks: f.checks.map((_, i) => i === k) }); } };
  const ready = !!n && mentorReady(n);
  const share = async () => { if (n && ready && (await copy(n.text))) { patch('notes', n.id, { sharedAt: Date.now() }); toast('Copied. Tell your boss what you learned after.', 'Undo', () => patch('notes', n.id, { sharedAt: null })); } };
  return (
    <Screen title="Mentor" sub="Learning goes up. Status goes through my boss." tone="mentor" tab="mentor" gear foot={<div class="bar"><button class="btn" type="button" disabled={!ready} onClick={() => void share()}>Copy for mentor</button></div>}>
      <div class="stack narrow">
        <Field id="m-text" label="One lesson, one question, one line of credit" area value={n?.text ?? ''} onInput={write} />
        <section><h2>Four checks before it is shared</h2>{MENTOR_CHECKS.map((c, k) => <button key={c} class="check" type="button" aria-pressed={n?.checks[k] ?? false} onClick={() => tick(k)}><span class="box"><Icon name="check" size={18} /></span><span>{c}</span></button>)}</section>
        <p class={`note ${ready ? 'good' : 'bad'}`} role="status">{mentorMessage(n ?? newNote())}</p>
        {past.length > 0 && <section class="stack"><h2>Earlier conversations</h2>{past.map((x) => (
          <article class="card stack" key={x.id}><small>Shared {stamp(x.sharedAt!)}</small><p style={{ whiteSpace: 'pre-wrap' }}>{x.text}</p>
            <Field id={`learned-${x.id}`} label="What I learned, to share with my boss" area value={x.learned} onInput={(learned) => patch('notes', x.id, { learned })} />
            <button class="link bad" type="button" onClick={() => { remove('notes', x.id); toast('Deleted', 'Undo', () => put('notes', x)); }}><Icon name="bin" />Delete</button></article>))}</section>}
      </div>
    </Screen>
  );
}
