import { useState } from 'preact/hooks';
import { patch, put, useStore } from '../data/store';
import { label } from '../domain/dates';
import { followUp } from '../domain/messages';
import { personas } from '../domain/metadata';
import { afterPrompt, TONES } from '../domain/rules';
import { PERSONAS, type PersonaId } from '../domain/types';
import { copy, missing, Pick, Screen, toast } from '../ui/components';

export function Nudge({ id }: { id: string }) {
  const { data } = useStore(), i = data.items.find((x) => x.id === id), person = data.people.find((p) => p.id === i?.personId);
  const [who, setWho] = useState<PersonaId>(person?.persona ?? 'peer'), [own, setOwn] = useState<string | null>(null);
  if (!i) return missing('today');
  const p = personas[who], ready = followUp(who, i.tone, i, person?.name ?? ''), text = own ?? ready;
  const sent = () => { const old = i; patch('items', id, afterPrompt(i)); setOwn(null); toast('Next follow-up in three working days', 'Undo', () => put('items', old)); };
  const share = async () => {
    if (!('share' in navigator)) { if (await copy(text)) sent(); return; }
    try { await navigator.share({ text }); sent(); } catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) toast('Sharing did not work. Use Copy.'); }
  };
  return (
    <Screen title="Follow up" sub={i.title || 'Untitled'} tone="prompt" backTo={`item/${id}`} foot={<>
      <Pick cols={3} label="Who it is for" value={who} onPick={(v) => { setWho(v); setOwn(null); }} options={PERSONAS.map((k) => [k, personas[k].name])} />
      <div class="bar"><button class="btn ghost" type="button" onClick={() => void copy(text).then((ok) => { if (ok) sent(); })}>Copy</button><button class="btn" type="button" onClick={() => void share()}>Share</button></div></>}>
      <div class="stack narrow">
        <div class="field"><label for="n-text">Message to {person?.name || p.name}</label>
          <textarea id="n-text" class="message" rows={6} style={{ overflow: 'auto' }} value={text} onInput={(e) => setOwn(e.currentTarget.value)} /></div>
        <div class="field"><span class="lab">Tone</span><Pick label="Tone" value={String(i.tone)} onPick={(v) => { patch('items', id, { tone: Number(v) }); setOwn(null); }} options={TONES.map((t, n) => [String(n + 1), t])} /></div>
        {who === 'mentor' && <p class="note bad">Status goes through your boss. For lessons and questions, use the Mentor tab and its four checks.</p>}
        <dl class="coach"><dt>Your stance</dt><dd>{p.stance}</dd><dt>They care about</dt><dd>{p.cares}</dd><dt>Do</dt><dd>{p.do}</dd><dt>Do not</dt><dd>{p.dont}</dd></dl>
        <p class="lab">{i.prompts ? `Followed up ${i.prompts} ${i.prompts === 1 ? 'time' : 'times'}. ` : ''}{i.promptAt && `Next: ${label(i.promptAt)}.`}</p>
        <div class="field"><label for="n-next">Next follow-up</label><input id="n-next" type="date" value={i.promptAt} onInput={(e) => patch('items', id, { promptAt: e.currentTarget.value })} /></div>
      </div>
    </Screen>
  );
}
