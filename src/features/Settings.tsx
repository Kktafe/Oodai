import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { HELPER, VERSION } from '../app-info';
import { autoBackup, backUpNow, canPickFolder, canUndoRestore, NeedsPassword, pickFolder, readBackup, restore, savedFolder, savedLock, undoRestore, type BackupWay } from '../data/backup';
import { makeLock } from '../data/crypto';
import { setKept } from '../data/db';
import { eraseAll, patch, patchSettings, put, remove, useStore } from '../data/store';
import { safeUrl } from '../domain/brief';
import { isTime, stamp } from '../domain/dates';
import { newAgent } from '../domain/defaults';
import { waitingMails } from '../domain/mail';
import { aspects } from '../domain/metadata';
import type { Agent, Data, ThemeId } from '../domain/types';
import { install, isInstalled, protectStorage, storageSafe, usePwa } from '../pwa';
import { dropSpeech, getSpeech, savedSpeech, SPEECH, type Speech } from '../remote/speech-files';
import { refreshSpeech } from '../speech/dictate';
import { connect, disconnect, helperReady, isConnected, sendTest } from '../remote/helper';
import { Badge, Confirm, Empty, Field, Pick, Screen, Select, Switch, toast } from '../ui/components';
import { leaveSync, useSync } from '../remote/sync';
import { Mails } from './Mails';
import { Sync } from './Sync';
import { Icon, type IconName } from '../ui/icons';
import { go } from '../ui/router';

const why = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
const Page = ({ title, sub, children, foot }: { title: string; sub: string; children: ComponentChildren; foot?: ComponentChildren }) =>
  <Screen title={title} sub={sub} backTo="settings" tab="settings" showSave foot={foot}><div class="stack narrow">{children}</div></Screen>;

export function SettingsPage({ id }: { id: string }) {
  if (id === 'profile') return <Profile />;
  if (id === 'appearance') return <Appearance />;
  if (id === 'speech') return <Dictation />;
  if (id === 'sync') return <Sync />;
  if (id === 'mail') return <Mails />;
  if (id === 'day') return <DaySettings />;
  if (id === 'pleats') return <Pleats />;
  if (id === 'agents') return <Agents />;
  if (id === 'backup') return <Backup />;
  if (id === 'privacy') return <Privacy />;
  return <Home />;
}

function Home() {
  const { data, settings: s } = useStore(), { canInstall } = usePwa(), sync = useSync();
  const on = aspects.filter((a) => s.pleats[a.id]).length, agents = data.agents.filter((a) => a.enabled);
  const rows: [string, IconName, string, string][] = [
    ['profile', 'people', 'Profile', [s.profileName, s.profileRole].filter(Boolean).join(', ') || 'Your name and role'],
    ['appearance', 'support', 'Appearance', `${s.theme === 'kanchi' ? 'Kanchi' : 'Standard'} theme, thumb height`],
    ['day', 'today', 'My day', s.dayOn ? `Pop-up at ${s.morning} and ${s.evening}` : 'Pop-up is off'],
    ['pleats', 'template', 'Pleats', `${on} of ${aspects.length} on`],
    ['agents', 'agent', 'Agents', agents.map((a) => a.name || 'No name').join(', ') || 'None on'],
    ['speech', 'mic', 'Dictation', 'Speak instead of typing, in English or Tamil'],
    ['mail', 'prompt', 'Mail drafts', s.mailOn ? `${waitingMails(data).length} waiting` : 'Off'],
    ['backup', 'redirect', 'Backup and restore', s.lastBackupAt ? `Last backup ${stamp(s.lastBackupAt)}` : 'No backup yet'],
    ['sync', 'sync', 'Sync devices', !sync.repo ? 'Off. Keep phone and laptop the same' : sync.need ? 'Needs your attention' : sync.at ? `Last synced ${stamp(sync.at)}` : 'Not synced yet'],
    ['privacy', 'commit', 'Storage and privacy', 'Protect or erase what is on this phone'],
  ];
  return (
    <Screen title="Settings" sub={`Version ${VERSION}`} tab="settings" backTo="today">
      {canInstall && <button class="btn" type="button" onClick={() => void install()}><Icon name="plus" />Install on this phone</button>}
      <section class="narrow">{rows.map(([to, icon, name, note]) => <a key={to} class="row" href={`#/settings/${to}`}><Icon name={icon} /><span class="grow"><strong>{name}</strong><small>{note}</small></span></a>)}</section>
    </Screen>
  );
}

function Profile() {
  const { settings: s } = useStore();
  return <Page title="Profile" sub="Kept on this phone and in your backups">
    <Field id="pr-name" label="Your name" value={s.profileName} onInput={(profileName) => patchSettings({ profileName })} />
    <Field id="pr-role" label="Your role" value={s.profileRole} onInput={(profileRole) => patchSettings({ profileRole })} /></Page>;
}
function Appearance() {
  const { settings: s } = useStore();
  return <Page title="Appearance" sub="Changes apply at once">
    <div class="field"><span class="lab">Theme</span><Pick<ThemeId> label="Theme" value={s.theme} onPick={(theme) => patchSettings({ theme })} options={[['kanchi', 'Kanchi silk'], ['standard', 'Standard']]} /></div>
    <p class="lab">{s.theme === 'kanchi' ? 'Kasavu cream with Kanchipuram silk colours and a temple border.' : 'Black and white, with no decoration.'}</p>
    <div class="field"><label for="lift">Raise the bottom controls: {s.lift} px</label><input id="lift" type="range" min="0" max="80" step="4" value={s.lift} onInput={(e) => patchSettings({ lift: Number(e.currentTarget.value) })} /><small>Move it until + sits under your thumb without stretching.</small></div></Page>;
}
function Dictation() {
  const [have, setHave] = useState<Speech[] | null>(null), [busy, setBusy] = useState<{ l: Speech; part: number } | null>(null), [error, setError] = useState('');
  const look = () => savedSpeech().then(setHave, () => setHave([]));
  useEffect(() => { void look(); }, []);
  const get = (l: Speech) => { setError(''); setBusy({ l, part: 0 }); getSpeech(l, (part) => setBusy({ l, part })).then(refreshSpeech).then(() => { patchSettings({ speechLang: l }); toast(`${SPEECH[l].name} is ready`); }, (e: unknown) => setError(why(e))).finally(() => { setBusy(null); void look(); }); };
  const drop = (l: Speech) => void dropSpeech(l).then(look).then(refreshSpeech);
  return <Page title="Dictation" sub="Speak instead of typing">
    <p class="note">Your voice is turned into text on this device. No sound or text is sent anywhere, and no recording is kept. It works offline after the download.</p>
    {(['en', 'ta'] as const).map((l) => <article key={l} class="card stack"><h2>{SPEECH[l].name}</h2>
      {l === 'ta' && <p class="lab">Tamil is less exact than English. In its makers’ tests about 1 word in 4 was wrong, often by one letter, so read it through.</p>}
      {busy?.l === l ? <><progress max={1} value={busy.part} aria-label={`Downloading ${SPEECH[l].name}`} /><p class="lab" role="status">{Math.round(busy.part * 100)}%. Keep this page open.</p></>
        : have?.includes(l) ? <button class="btn ghost" type="button" disabled={!!busy} onClick={() => drop(l)}>Remove from this device</button>
        : <button class="btn" type="button" disabled={!!busy || !have} onClick={() => get(l)}>Download, about {SPEECH[l].size} MB</button>}</article>)}
    {error && <p class="note bad" role="alert">{error}</p>}
    <p class="lab">Then tap the microphone above a text box, and tap again to stop. With both languages, the small button beside it switches. Use Wi-Fi for the download.</p>
    <a class="link" href="https://github.com/dkaraush/tinyasr" target="_blank" rel="noopener noreferrer">Speech recognition by tinyasr, Apache License 2.0</a></Page>;
}
/** Shown only when the owner has set up a helper. */
function Alerts() {
  const [on, setOn] = useState(isConnected), [code, setCode] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const run = (f: () => Promise<void>, said: string) => { setBusy(true); setError(''); f().then(() => toast(said), (e: unknown) => setError(e instanceof Error ? e.message : 'That did not work.')).finally(() => { setBusy(false); setOn(isConnected()); }); };
  return <section class="stack"><h2>Alerts when Oodai is closed</h2>
    {!helperReady() ? <p class="lab">{HELPER ? 'This browser cannot receive alerts. Open Oodai in Chrome, or install it.' : 'These need your own free helper, which is not set up yet. Until then the pop-up appears while Oodai is open.'}</p>
      : on ? <><p class="note good">This device is connected. For alerts, your helper knows the two times, and whether today is planned or closed. Nothing about topics, people or notes.</p>
        <div class="bar"><button class="btn ghost" type="button" disabled={busy} onClick={() => run(disconnect, 'Alerts are off')}>Turn off</button><button class="btn" type="button" disabled={busy} onClick={() => run(sendTest, 'Test sent')}>Send a test</button></div></>
      : <><Field id="helper-code" label="Helper code" type="password" value={code} onInput={setCode} hint="The code you chose when setting up the helper." />
        <button class="btn" type="button" disabled={busy || !code.trim()} onClick={() => run(async () => { await connect(code); setCode(''); }, 'Alerts are on')}>Turn on alerts</button></>}
    {error && <p class="note bad" role="alert">{error}</p>}</section>;
}
function DaySettings() {
  const { settings: s } = useStore(), hours = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, n): [string, string] => [String(a + n), `${String(a + n).padStart(2, '0')}:00`]);
  const clock = (id: string, name: string, value: string, set: (v: string) => void) => <div class="field"><label for={id}>{name}</label><input id={id} type="time" value={value} onChange={(e) => { if (isTime(e.currentTarget.value)) set(e.currentTarget.value); }} /></div>;
  return <Page title="My day" sub="Plan in the morning, close in the evening">
    <Switch id="day-on" label="Show the My day pop-up" note="Appears every day, until you plan, close or put it off." on={s.dayOn} onChange={(dayOn) => patchSettings({ dayOn })} />
    <div class="two">{clock('day-am', 'Morning', s.morning, (morning) => patchSettings({ morning }))}{clock('day-pm', 'Evening', s.evening, (evening) => patchSettings({ evening }))}</div>
    <div class="two"><Select id="day-from" label="First hour shown" value={String(s.hourFrom)} onChange={(v) => patchSettings({ hourFrom: Number(v) })} options={hours(5, 12)} /><Select id="day-to" label="Last hour ends" value={String(s.hourTo)} onChange={(v) => patchSettings({ hourTo: Number(v) })} options={hours(13, 23)} /></div>
    <Alerts />
    <Switch id="tips-on" label="Show a small line of wisdom" note="From Thirukkural, Aathichudi and well-known books, where you plan and edit." on={s.tips} onChange={(tips) => patchSettings({ tips })} /></Page>;
}
function Pleats() {
  const { data, settings: s } = useStore(), on = aspects.filter((a) => s.pleats[a.id]).length;
  return <Page title="Pleats" sub="Choose which ones the app offers">
    <p class="lab">Turning a pleat off removes it from the fan and the bottom row. Items already filed there stay in their topics. One pleat always stays on.</p>
    <section>{aspects.map((a) => { const n = data.items.filter((i) => i.aspect === a.id).length; return <Switch key={a.id} id={`pleat-${a.id}`} label={<><Badge a={a.id} size={36} /><span>{a.name}<small>{a.what}{n ? `. ${n} filed.` : ''}</small></span></>} on={s.pleats[a.id]} disabled={on === 1 && s.pleats[a.id]} onChange={(v) => patchSettings({ pleats: { ...s.pleats, [a.id]: v } })} />; })}</section></Page>;
}

/** Keeps what is typed even while the link is not valid yet; only a safe link is stored on the agent. */
function AgentCard({ a }: { a: Agent }) {
  const [url, setUrl] = useState(a.url), set = (p: Partial<Agent>) => patch('agents', a.id, p), ok = safeUrl(url);
  return (
    <article class="card stack">
      <Switch id={`on-${a.id}`} label={a.name || 'No name'} note={a.url ? 'Ready to open' : 'Add its project link'} on={a.enabled} onChange={(enabled) => set({ enabled })} />
      <Field id={`n-${a.id}`} label="Name" value={a.name} onInput={(name) => set({ name })} />
      <Field id={`p-${a.id}`} label="Purpose" hint="Added to every brief, for example: reviews API contracts." area value={a.purpose} onInput={(purpose) => set({ purpose })} />
      <Field id={`u-${a.id}`} label="Claude Project link" type="url" inputMode="url" placeholder="https://claude.ai/project/…" value={url} onInput={(v) => { setUrl(v); set({ url: safeUrl(v) }); }} hint={url && !ok ? 'Not saved yet: it must be a full link that starts with https://' : 'Open the project in a browser and copy its address.'} />
      <div class="bar">{a.url && <a class="link" href={a.url} target="_blank" rel="noopener noreferrer">Test link</a>}
        <button class="link bad" type="button" onClick={() => { remove('agents', a.id); toast('Agent removed', 'Undo', () => put('agents', a)); }}><Icon name="bin" />Remove</button></div>
    </article>
  );
}
function Agents() {
  const { data } = useStore();
  return <Page title="Agents" sub="Your Claude Projects" foot={<div class="bar"><button class="btn" type="button" onClick={() => put('agents', newAgent({ name: `Agent ${data.agents.length + 1}` }))}>Add an agent</button></div>}>
    <p class="note">The app cannot run an agent by itself, because it has no server and no sign-in. In a Deploy item it copies a complete brief and opens the project. You paste it and press send.</p>
    {data.agents.map((a) => <AgentCard key={a.id} a={a} />)}
    {!data.agents.length && <Empty>No agents yet.</Empty>}</Page>;
}

function Backup() {
  const { settings: s } = useStore(), sync = useSync();
  const [folder, setFolder] = useState(''), [locked, setLocked] = useState(false), [pw, setPw] = useState(''), [again, setAgain] = useState(''), [busy, setBusy] = useState(false);
  const [file, setFile] = useState<{ text: string; ask: boolean } | null>(null), [filePw, setFilePw] = useState(''), [ready, setReady] = useState<{ data: Data; savedAt: string } | null>(null), [undo, setUndo] = useState(false), [err, setErr] = useState('');
  useEffect(() => { void savedFolder().then((f) => setFolder(f?.name ?? '')); void savedLock().then((l) => setLocked(!!l)); void canUndoRestore().then(setUndo); }, []);
  const run = async (f: () => Promise<void>) => { setBusy(true); setErr(''); try { await f(); } catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) setErr(why(e)); } finally { setBusy(false); } };
  const save = (way: BackupWay) => run(async () => { const how = await backUpNow(way); if (how) toast(how === 'folder' ? `Saved in ${folder}` : how === 'share' ? 'Backup shared' : 'Saved in Downloads'); });
  const choose = () => run(async () => { setFolder(await pickFolder()); patchSettings({ autoBackup: true, lastBackupAt: null }); if (await autoBackup()) toast('Folder set, first backup saved'); });
  const open = (text: string, password = '') => run(async () => {
    try { setReady(await readBackup(text, password)); setFile(null); setFilePw(''); } catch (e) { if (e instanceof NeedsPassword) setFile({ text, ask: true }); else throw e; }
  });
  const setPassword = () => run(async () => { await setKept('lock', await makeLock(pw)); setLocked(true); setPw(''); setAgain(''); toast('Password set for new backups'); });
  const count = (d: Data) => `${d.topics.length} topics, ${d.items.length} items, ${d.people.length} people and ${d.agents.length} agents`;
  return <Page title="Backup and restore" sub={s.lastBackupAt ? `Last backup ${stamp(s.lastBackupAt)}` : 'No backup yet'}>
    {err && <p class="note bad" role="alert">{err}</p>}
    <section class="stack"><h2>Save a backup</h2><p class="lab">One file with everything: topics, people, templates, agents, profile, theme and settings.</p>
      {canPickFolder() ? <>
        <button class="btn" type="button" disabled={busy} onClick={() => void (folder ? save('folder') : choose())}>{folder ? `Back up to ${folder}` : 'Choose a backup folder'}</button>
        {folder && <><button class="link" type="button" disabled={busy} onClick={() => void choose()}>Change folder</button>
          <Switch id="auto" label="Back up once a day" note="Runs when you open the app, if Android still allows the folder." on={s.autoBackup} onChange={(autoBackup) => patchSettings({ autoBackup })} /></>}
      </> : <p class="note">This browser cannot remember a folder. Use Share and pick Files or Drive to choose the place each time.</p>}
      <div class="bar"><button class="btn ghost" type="button" disabled={busy} onClick={() => void save('share')}>Share file</button><button class="btn ghost" type="button" disabled={busy} onClick={() => void save('download')}>To Downloads</button></div>
    </section>
    <section class="stack"><h2>Backup password</h2>
      {locked ? <><p class="note good">New backups are locked with your password. If you forget it, those files cannot be opened.</p><button class="link" type="button" onClick={() => void run(async () => { await setKept('lock', undefined); setLocked(false); })}>Remove password</button></> : <>
        <p class="lab">Without a password, anyone who has the file can read it.</p>
        <Field id="pw" label="Password, at least 10 characters" type="password" autoComplete="new-password" value={pw} onInput={setPw} /><Field id="pw2" label="Same password again" type="password" autoComplete="new-password" value={again} onInput={setAgain} />
        <button class="btn ghost" type="button" disabled={busy || pw.length < 10 || pw !== again} onClick={() => void setPassword()}>Set password</button></>}
    </section>
    <section class="stack"><h2>Restore</h2>
      <div class="field"><label for="restore">Choose a backup file</label><input id="restore" type="file" accept=".json,.txt,application/json,text/plain" onChange={(e) => { const el = e.currentTarget, f = el.files?.[0]; setFile(null); if (f) void run(async () => { if (f.size > 50_000_000) throw new Error('This backup file is too large.'); await open(await f.text()); }); el.value = ''; }} /></div>
      {file?.ask && <><Field id="fpw" label="Password of this backup" type="password" autoComplete="off" value={filePw} onInput={setFilePw} /><button class="btn" type="button" disabled={busy || !filePw} onClick={() => void open(file.text, filePw)}>Unlock</button></>}
      {undo && <button class="link" type="button" onClick={() => void run(async () => { await undoRestore(); setUndo(false); toast('Your earlier data is back'); })}>Undo the last restore</button>}
    </section>
    {ready && <Confirm title="Replace what is on this phone?" text={`The file has ${count(ready.data)}${ready.savedAt && !Number.isNaN(Date.parse(ready.savedAt)) ? `, saved ${stamp(Date.parse(ready.savedAt))}` : ''}. You can undo this afterwards.${sync.repo ? ' Your synced devices follow.' : ''}`} yes="Restore" onNo={() => setReady(null)}
      onYes={() => { const d = ready.data; setReady(null); void run(async () => { await restore(d); setUndo(true); toast('Backup restored'); }); }} />}
  </Page>;
}

function Privacy() {
  const [safe, setSafe] = useState<boolean | null>(null), [ask, setAsk] = useState(false);
  useEffect(() => { void storageSafe().then(setSafe); }, []);
  return <Page title="Storage and privacy" sub={isInstalled() ? 'Installed on this phone' : 'Running in the browser'}>
    <p class={`note ${safe ? 'good' : ''}`}>{safe ? 'Protected: Android will not clear your planner to free space.' : 'Not protected yet: Android may clear it if the phone runs out of space.'}</p>
    {safe === false && <button class="btn" type="button" onClick={() => void protectStorage().then((ok) => { setSafe(ok); if (!ok) toast('Not allowed yet. Install the app, then try again.'); })}>Protect my data</button>}
    <p>{HELPER ? 'Your topics, people and notes stay on this device, unless you turn on sync. There is no account and no tracking. If you turn on alerts, your own helper is told your reminder times, your time zone and which days are planned or closed, and nothing else. If you turn on mail drafts, the facts shown there go through your helper to your Claude account. The browser blocks every other site but GitHub, for sync.' : 'The app sends nothing, unless you turn on sync. It has no account, no tracking and no server, and the browser blocks every site but GitHub, for sync.'} Synced data is locked with your password before it leaves. Other text leaves the phone only when you copy, share, back up or open an agent.</p>
    <p>Clearing Chrome’s site data or uninstalling may delete everything here. Your backup file, or your synced copy, is the only other one.</p>
    <button class="link bad" type="button" onClick={() => setAsk(true)}><Icon name="bin" />Erase everything</button>
    {ask && <Confirm title="Erase everything?" text="All topics, people, agents, settings and the restore copy go from this phone, and sync is turned off here. Backup files and the locked copy on GitHub stay where they are." yes="Erase" onNo={() => setAsk(false)} onYes={() => { setAsk(false); void leaveSync().then(disconnect).then(() => dropSpeech().then(refreshSpeech).catch(() => undefined)).then(eraseAll).then(() => { toast('Everything was erased'); go('today', true); }); }} />}
  </Page>;
}
