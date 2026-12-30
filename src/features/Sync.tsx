import { useState } from 'preact/hooks';
import { stamp } from '../domain/dates';
import { changePassword, enterPassword, joinSync, leaveSync, newKey, syncNow, undoSync, useSync } from '../remote/sync';
import { Confirm, Field, Screen, toast } from '../ui/components';
import { Icon } from '../ui/icons';

const SHORT = 14, KEYS = 'https://github.com/settings/personal-access-tokens/new';
const why = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
type Ask = 'off' | 'undo' | 'copy' | 'here' | '';

export function Sync() {
  const s = useSync();
  const [repo, setRepo] = useState(''), [key, setKey] = useState(''), [pw, setPw] = useState(''), [again, setAgain] = useState(''), [first, setFirst] = useState(true), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [ask, setAsk] = useState<Ask>(''), [open, setOpen] = useState<'key' | 'password' | ''>('');
  const run = async (f: () => Promise<void>, done: string) => { setBusy(true); setErr(''); try { await f(); setKey(''); setPw(''); setAgain(''); setOpen(''); toast(done); } catch (e) { setErr(why(e)); } finally { setBusy(false); } };
  const wait = busy || s.busy, bad = err || s.error, isNew = pw.length >= SHORT && pw === again;
  const twice = <><Field id="sy-pw" label={`Sync password, at least ${SHORT} characters`} type="password" autoComplete="new-password" value={pw} onInput={setPw} /><Field id="sy-pw2" label="Same password again" type="password" autoComplete="new-password" value={again} onInput={setAgain} />
    <p class="note">Keep it in a password manager. Nobody can recover it, and without it the copy on GitHub cannot be opened.</p></>;
  const keyField = <Field id="sy-key" label="Access key" type="password" autoComplete="off" value={key} onInput={setKey} hint="Starts with github_pat_. It stays on this device." />;
  return <Screen title="Sync devices" sub={!s.repo ? 'Off' : s.busy ? 'Syncing…' : s.at ? `Last synced ${stamp(s.at)}` : 'Not synced yet'} backTo="settings" tab="settings" showSave><div class="stack narrow">
    {bad && <p class="note bad" role="alert">{bad}</p>}
    {!s.repo ? <>
      <p>Keeps your phone and laptop the same through a private GitHub repository of yours. Your planner is locked with your password on this device first, so GitHub holds only a file nobody can read.</p>
      <Field id="sy-repo" label="Private repository" value={repo} onInput={setRepo} placeholder="owner/name" inputMode="url" />
      {keyField}
      <a class="link" href={KEYS} target="_blank" rel="noopener noreferrer">Create a key on GitHub</a>
      <p class="lab">Choose <strong>Only select repositories</strong> and this repository. Under permissions add <strong>Contents: Read and write</strong>. Make one key for each device, valid for 90 days.</p>
      <div class="field"><span class="lab">This is</span><div class="bar" role="group" aria-label="This is"><button type="button" class={`btn ${first ? '' : 'ghost'}`} aria-pressed={first} onClick={() => setFirst(true)}>My first device</button><button type="button" class={`btn ${first ? 'ghost' : ''}`} aria-pressed={!first} onClick={() => setFirst(false)}>Another device</button></div></div>
      {first ? twice : <Field id="sy-pw" label="Your sync password" type="password" autoComplete="current-password" value={pw} onInput={setPw} />}
      <p class="lab">If the repository already holds a copy, it is combined with what is here. Nothing you made is deleted. Save a backup first.</p>
      <button class="btn" type="button" disabled={wait || !repo || !key || (first ? !isNew : !pw)} onClick={() => void run(() => joinSync(repo, key, pw), 'Sync is on')}>{busy ? 'Connecting…' : 'Turn on sync'}</button>
    </> : <>
      <p class="note good">On, with <strong>{s.repo}</strong>. Oodai syncs when you open it, about a minute after a change, and when you leave it.</p>
      {s.need === 'choose' ? <section class="stack"><button class="btn" type="button" disabled={wait} onClick={() => setAsk('copy')}>Bring them back here</button><button class="btn ghost" type="button" disabled={wait} onClick={() => setAsk('here')}>Remove them from GitHub too</button></section>
        : <button class="btn" type="button" disabled={wait} onClick={() => void run(() => syncNow(), 'Synced')}>{wait ? 'Syncing…' : 'Sync now'}</button>}
      {s.need === 'password' ? <section class="stack"><h2>Enter the new password</h2><Field id="sy-pw" label="Sync password" type="password" autoComplete="current-password" value={pw} onInput={setPw} /><button class="btn" type="button" disabled={wait || !pw} onClick={() => void run(() => enterPassword(pw), 'Synced')}>Unlock</button></section> : null}
      {s.need === 'key' || open === 'key' ? <section class="stack"><h2>New access key</h2>{keyField}<a class="link" href={KEYS} target="_blank" rel="noopener noreferrer">Create a key on GitHub</a><button class="btn" type="button" disabled={wait || !key} onClick={() => void run(() => newKey(key), 'New key is in use')}>Use this key</button></section> : null}
      {open === 'password' && <section class="stack"><h2>Change the password</h2>{twice}<p class="lab">Your other devices will ask for it. Older versions on GitHub still open with the old password. If that one leaked, start again with a new repository and delete this one.</p><button class="btn" type="button" disabled={wait || !isNew} onClick={() => void run(() => changePassword(pw), 'Password changed')}>Change password</button></section>}
      {s.undo > 0 && <button class="link" type="button" disabled={wait} onClick={() => setAsk('undo')}>Undo what came in at {stamp(s.undo)}</button>}
      {!s.need && !open && <><button class="link" type="button" onClick={() => setOpen('key')}>Replace the access key</button><button class="link" type="button" onClick={() => setOpen('password')}>Change the password</button></>}
      <p class="lab">These stay on each device: theme, thumb height, backup folder, dictation, alerts connection, waiting mail drafts and an unfinished capture. If the same entry was changed on two devices, the later change wins.</p>
      <p class="lab">Lost a device? Delete its key on GitHub first, then change the password here.</p>
      <button class="link bad" type="button" onClick={() => setAsk('off')}><Icon name="bin" />Turn off sync here</button>
    </>}
    {ask && <Confirm onNo={() => setAsk('')} {...{
      off: { title: 'Turn off sync here?', text: 'The key and password are removed from this device. Your planner stays here, and the locked copy stays on GitHub.', yes: 'Turn off', onYes: () => { setAsk(''); void run(leaveSync, 'Sync is off here'); } },
      undo: { title: 'Undo what came in?', text: `Everything goes back to how it was here at ${stamp(s.undo)}, so later changes go too. Your other devices follow at their next sync.`, yes: 'Undo', onYes: () => { setAsk(''); void run(undoSync, 'Undone'); } },
      copy: { title: 'Bring them back?', text: 'Entries on GitHub that are missing here are added again. Nothing is deleted.', yes: 'Bring back', onYes: () => { setAsk(''); void run(() => syncNow('copy'), 'Synced'); } },
      here: { title: 'Remove them everywhere?', text: 'Entries missing on this device are removed from GitHub and from your other devices.', yes: 'Remove', onYes: () => { setAsk(''); void run(() => syncNow('here'), 'Synced'); } },
    }[ask]} />}
  </div></Screen>;
}
