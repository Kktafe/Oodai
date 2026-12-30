import { useState } from 'preact/hooks';
import { patchSettings, put, remove, useStore } from '../data/store';
import { stamp } from '../domain/dates';
import { byHand, holdFor, KIND_LABEL, mailBrief, mailFacts, readyMails, ROUTINE_PROMPT, waitingMails } from '../domain/mail';
import { isConnected } from '../remote/helper';
import { mailProblem, markSent, sendNow } from '../remote/mail';
import { copy, Empty, Screen, Switch, toast } from '../ui/components';

export function Mails() {
  const { data, settings: s } = useStore(), [busy, setBusy] = useState(false), [error, setError] = useState(mailProblem);
  const waiting = waitingMails(data), ready = readyMails(data), sent = data.mails.filter((m) => m.sentAt !== null).sort((a, b) => b.sentAt! - a.sentAt!), auto = isConnected();
  const send = () => { setBusy(true); setError(''); sendNow(ready).then((n) => toast(n ? `${n} passed to Claude. Look in your Gmail drafts.` : 'Already on its way'), (e: unknown) => setError(e instanceof Error ? e.message : 'That did not work.')).finally(() => setBusy(false)); };
  const hand = async () => { if (!(await copy(byHand(mailBrief(data, s, ready))))) return; markSent(ready); window.open('https://claude.ai/new', '_blank', 'noopener,noreferrer'); toast('Copied. Paste it into Claude.', 'Undo', () => { for (const m of ready) put('mails', m); }); };
  const title = (id: string) => data.items.find((i) => i.id === id)?.title || 'Deleted item';
  return (
    <Screen title="Mail drafts" sub="Claude writes, you check and send" backTo="settings" tab="settings" showSave foot={ready.length > 0 && s.mailOn && <div class="bar">
      <button class={`btn ${auto ? 'ghost' : ''}`} type="button" onClick={() => void hand()}>Copy and open Claude</button>{auto && <button class="btn" type="button" disabled={busy} onClick={send}>{busy ? 'Sending' : 'Send now'}</button>}</div>}>
      <div class="stack narrow">
        <Switch id="mail-on" label="Prepare mail drafts" note="When you give work to somebody or finish it. For progress, tap Draft a mail on the item." on={s.mailOn} onChange={(mailOn) => patchSettings({ mailOn })} />
        <p class="note">What each card shows goes to your Claude account, with the person’s name and mail address. Never personal topics, your mentor, or notes about people. Check that your company allows this for work mail.</p>
        {s.mailOn && !auto && <p class="lab">Your helper is not connected, so drafts wait here until you copy them.</p>}
        {s.mailOn && !auto && <a class="link" href="#/settings/day">Connect it in My day</a>}
        {error && <p class="note bad" role="alert">{error}</p>}
        {s.mailOn && <section class="stack"><h2>Waiting</h2>
          {auto && ready.length > 0 && <p class="lab">These go by themselves about five minutes after your last change, while Oodai is open.</p>}
          {waiting.map((m) => { const f = mailFacts(data, m), hold = holdFor(data, m); return <article key={m.id} class="card stack"><strong>{f.work}</strong><small>{f.reason} · {f.name || 'No name'}{f.to ? `, ${f.to}` : ', no mail address'}</small>
            {hold && <p class="note bad">{hold}</p>}
            <details><summary>What Claude is told</summary><pre class="facts">{JSON.stringify(f, null, 1)}</pre></details>
            <div class="bar"><a class="link" href={`#/item/${m.itemId}`}>Open item</a><button class="link bad" type="button" onClick={() => { remove('mails', m.id); toast('Removed', 'Undo', () => put('mails', m)); }}>Remove</button></div></article>; })}
          {!waiting.length && <Empty>Nothing is waiting.</Empty>}</section>}
        {sent.length > 0 && <section><h2>Passed to Claude</h2>{sent.slice(0, 20).map((m) => <a key={m.id} class="row" href={`#/item/${m.itemId}`}><span class="grow"><strong>{title(m.itemId)}</strong><small>{KIND_LABEL[m.kind]}, {stamp(m.sentAt!)}</small></span></a>)}</section>}
        <details class="card"><summary>Set-up text for the Claude routine</summary><p class="lab">Save this once as the routine’s prompt.</p><pre class="facts">{ROUTINE_PROMPT}</pre><button class="btn ghost" type="button" onClick={() => void copy(ROUTINE_PROMPT).then((ok) => { if (ok) toast('Copied'); })}>Copy set-up text</button></details>
      </div>
    </Screen>
  );
}
