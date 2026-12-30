import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { label } from '../domain/dates';
import { aspectOf, aspects, personas } from '../domain/metadata';
import { newPerson } from '../domain/defaults';
import { SPEECH } from '../remote/speech-files';
import { stopDictation, useDictation } from '../speech/dictate';
import { tipFor, type TipFor } from '../domain/tips';
import { byPersona, nextDay, type Progress } from '../domain/rules';
import type { AspectId, Item, Person, Settings } from '../domain/types';
import { patch, put, useStore } from '../data/store';
import { Icon, type IconName } from './icons';
import { back, go } from './router';

type Tone = AspectId | 'main' | 'mentor';

/** Temple-tooth edge, from the korvai border. The Standard theme hides it. */
export const Edge = ({ tone }: { tone: Tone }) => (
  <svg class="edge" data-tone={tone} aria-hidden="true" width="100%" height="20">
    <defs><pattern id={`edge-${tone}`} width="14" height="20" patternUnits="userSpaceOnUse">
      <path class="tooth" d="M0 0h14L7 11z" /><path class="thread" d="M0 16.5h14" />
    </pattern></defs>
    <rect width="100%" height="20" fill={`url(#edge-${tone})`} />
  </svg>
);

const TABS: [string, IconName, string][] = [['topics', 'topics', 'Topics'], ['people', 'people', 'People'], ['mentor', 'mentor', 'Mentor'], ['today', 'today', 'Today']];
export const Nav = ({ page }: { page: string }) => (
  <nav class="nav" aria-label="Main">
    {TABS.map(([to, icon, name]) => (
      <a key={to} href={`#/${to}`} aria-current={page === to ? 'page' : undefined}><Icon name={icon} size={23} /><span>{name}</span></a>
    ))}
    <a class="nav-wide" href="#/day" aria-current={page === 'day' ? 'page' : undefined}><Icon name="support" size={23} /><span>My day</span></a>
    <a class="nav-wide" href="#/templates" aria-current={page === 'templates' ? 'page' : undefined}><Icon name="template" size={23} /><span>Templates</span></a>
    <a class="nav-wide" href="#/review" aria-current={page === 'review' ? 'page' : undefined}><Icon name="check" size={23} /><span>Weekly review</span></a>
    <a class="nav-wide" href="#/settings" aria-current={page === 'settings' ? 'page' : undefined}><Icon name="gear" size={23} /><span>Settings</span></a>
    <a class="plus" href="#/capture" aria-label="Capture something"><Icon name="plus" size={30} /></a>
  </nav>
);

export function SaveNote() {
  const { save } = useStore();
  return <span class={`save ${save}`} role="status">{save === 'failed' ? 'Not saved yet, trying again' : save === 'saving' ? 'Saving' : 'Saved'}</span>;
}

export function Screen({ title, sub, tone = 'main', backTo, tab, foot, children, gear, showSave }: {
  title: string; sub?: ComponentChildren; tone?: Tone; backTo?: string; tab?: string; foot?: ComponentChildren; children: ComponentChildren; gear?: boolean; showSave?: boolean;
}) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { document.title = `${title} · Oodai`; }, [title]);
  return (
    <div class="screen" data-tone={tone}>
      <header class="head">
        {backTo && <button class="iconbtn" type="button" aria-label="Back" onClick={() => back(backTo)}><Icon name="back" size={24} /></button>}
        <div class="grow"><h1 ref={h}>{title}</h1>{sub && <p>{sub}</p>}</div>
        {showSave && <SaveNote />}
        {gear && <a class="iconbtn" href="#/settings" aria-label="Settings"><Icon name="gear" size={24} /></a>}
      </header>
      <Edge tone={tone} />
      <main class="body" tabIndex={-1}>{children}</main>
      {foot && <div class="foot" ref={(el) => { document.documentElement.style.setProperty('--foot', `${el?.offsetHeight ?? 0}px`); }}>{foot}</div>}
      <Nav page={tab ?? ''} />
    </div>
  );
}

export const Badge = ({ a, size = 42 }: { a: AspectId | ''; size?: number }) => (
  <span class="badge" data-tone={a || 'main'} style={{ width: `${size}px`, height: `${size}px` }}><Icon name={a || 'topics'} size={size / 2} /></span>
);

export function ItemRow({ item, people, to, onTick }: { item: Item; people: Person[]; to?: string; onTick?: () => void }) {
  const who = people.find((p) => p.id === item.personId)?.name, day = nextDay(item), text = label(day);
  const parts = [item.aspect ? aspectOf(item.aspect).name : item.topicId ? 'Task' : 'Not sorted yet', who, item.aspect && item.doneAt === null ? aspectOf(item.aspect).flow[item.step] : item.doneAt ? 'Done' : ''];
  const cls = `row ${item.doneAt ? 'done' : ''}`, tick = onTick && <button class="tick" type="button" aria-pressed={item.doneAt !== null} aria-label={`Done: ${item.title || 'Untitled'}`} onClick={onTick}><span class="box">{item.doneAt !== null && <Icon name="check" size={18} />}</span></button>;
  const link = (
    <a class={tick ? 'grow open' : cls} href={to ?? `#/item/${item.id}`}>
      {!tick && <Badge a={item.aspect} />}
      <span class="grow"><strong>{item.title || 'Untitled'}</strong><small>{parts.filter(Boolean).join(' · ')}</small></span>
      {!item.doneAt && text && <span class={`due ${text === 'Today' || text.endsWith('late') ? 'hot' : ''}`}>{text}</span>}
    </a>
  );
  return tick ? <div class={cls}>{tick}{link}</div> : link;
}
/** How far a topic is, as a bar and in words. */
export const ProgressBar = ({ p, big }: { p: Progress; big?: boolean }) => <span class={`far ${big ? 'big' : ''}`}><progress max={100} value={p.percent} aria-label={`${p.percent}% complete`} /><span><strong>{p.percent}%</strong> {big ? 'complete, ' : ''}{p.done} of {p.total} done</span></span>;

/** A microphone beside a text field. Shown once a speech language has been downloaded. */
export function Mic({ of, d }: { of: string; d: ReturnType<typeof useDictation> }) {
  if (!d.lang) return null;
  const on = d.phase === 'on', name = SPEECH[d.lang].name;
  return <span class="mic">{d.swap && d.phase === 'off' && <button type="button" aria-label={`Dictate in ${name}. Change language`} onClick={d.swap}>{d.lang === 'en' ? 'EN' : 'த'}</button>}
    <button type="button" class={on ? 'on' : ''} aria-label={on || d.phase === 'starting' ? 'Stop dictation' : `Dictate ${of}`} disabled={d.busy || d.phase === 'finishing'} onClick={() => (d.phase === 'off' ? d.start() : stopDictation())}><Icon name={on ? 'stop' : 'mic'} size={20} /></button>
    {d.phase !== 'off' && <small role="status">{on ? 'Listening' : d.phase === 'starting' ? 'Getting ready' : 'Last words'}</small>}</span>;
}
/** Text that saves on every keystroke. Grows with its content when `area` is set. */
export function Field({ id, label: name, value, onInput, area, type = 'text', hint, ...rest }: {
  id: string; label: string; value: string; onInput: (v: string) => void; area?: boolean; type?: 'text' | 'email' | 'date' | 'search' | 'url' | 'password'; hint?: string; placeholder?: string; list?: string; autoComplete?: string; maxLength?: number; inputMode?: 'url' | 'text'; enterKeyHint?: 'enter' | 'done' | 'send';
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const e = ref.current; if (e) { e.style.height = 'auto'; e.style.height = `${e.scrollHeight + 4}px`; } }, [value]);
  const d = useDictation(id, value, onInput);
  const set = (e: Event) => onInput((e.currentTarget as HTMLInputElement).value);
  const common = { id, value, onInput: set, autoComplete: 'off', 'aria-describedby': hint ? `${id}-hint` : undefined, ...rest };
  return (
    <div class="field"><div class="above"><label for={id}>{name}</label>{area && <Mic of={name} d={d} />}</div>
      {area ? <textarea ref={ref} rows={1} readOnly={d.phase !== 'off'} {...common} /> : <input {...({ type, ...common } as JSX.IntrinsicElements['input'])} />}
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}
export const Select = ({ id, label: name, value, onChange, options }: { id: string; label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) => (
  <div class="field"><label for={id}>{name}</label>
    <select id={id} value={value} onChange={(e) => onChange(e.currentTarget.value)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
  </div>
);
const NEW = '+new';
/** Choose somebody from People, or type a new name. The first letter creates the person, so nothing needs a save button. */
export function PersonPick({ id, label: name, value, onChange, none = 'Nobody yet', skip = [] }: { id: string; label: string; value: string; onChange: (id: string) => void; none?: string; skip?: string[] }) {
  const { data } = useStore(), [adding, setAdding] = useState(false), made = useRef('');
  const fresh = data.people.find((p) => p.id === made.current), known = data.people.some((p) => p.id === value);
  // A ref, not state: fast typing sends the next letter before the screen is drawn again.
  const type = (v: string) => { if (made.current) patch('people', made.current, { name: v }); else if (v.trim()) { const p = put('people', newPerson({ name: v })); made.current = p.id; onChange(p.id); } };
  const options: [string, string][] = [['', none], ...byPersona(data.people).filter((p) => !skip.includes(p.id)).map((p): [string, string] => [p.id, `${p.name || 'No name'}, ${personas[p.persona].name}`]), [NEW, 'Someone new…']];
  return <div class="stack">
    <Select id={id} label={name} value={adding && !known ? NEW : known ? value : ''} options={options} onChange={(v) => { setAdding(v === NEW); made.current = ''; if (v !== NEW) onChange(v); }} />
    {adding && <><Field id={`${id}-new`} label="New person’s name" value={fresh?.name ?? ''} onInput={type} />{fresh && <a class="link" href={`#/person/${fresh.id}`}>Set their persona</a>}</>}
  </div>;
}
/** Several people, shown as names that can be taken off again. */
export function PeoplePick({ id, label: name, ids, onChange }: { id: string; label: string; ids: string[]; onChange: (ids: string[]) => void }) {
  const { data } = useStore(), chosen = ids.map((x) => data.people.find((p) => p.id === x)).filter((p) => p !== undefined);
  return <div class="field"><span class="lab">{name}</span>
    {chosen.length > 0 && <div class="steps">{chosen.map((p) => <button key={p.id} type="button" aria-label={`Remove ${p.name || 'this person'}`} onClick={() => onChange(ids.filter((x) => x !== p.id))}>{p.name || 'No name'} ✕</button>)}</div>}
    <PersonPick id={id} label={chosen.length ? 'Add another' : 'Add a name'} none="Choose…" value="" skip={ids} onChange={(x) => { if (x) onChange([...ids, x]); }} />
  </div>;
}
export const Switch = ({ id, label: name, note, on, onChange, disabled }: { id: string; label: ComponentChildren; note?: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) => (
  <div class="switch"><label for={id}><span>{name}</span>{note && <small>{note}</small>}</label>
    <input id={id} type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.currentTarget.checked)} /></div>
);
export const Pick = <T extends string>({ label: name, value, options, onPick, cols }: { cols?: number; label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) => (
  <div class="pick" role="group" aria-label={name} style={cols ? { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: '6px' } : undefined}>{options.map(([v, t]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>{t}</button>)}</div>
);

export const activeAspects = (s: Settings) => aspects.filter((a) => s.pleats[a.id]);
/** Bottom row of pleats. Pleats switched off in Settings are not offered. */
export function AspectBar({ value, onPick, settings, keep }: { value: AspectId | ''; onPick: (a: AspectId) => void; settings: Settings; keep?: AspectId | '' }) {
  const list = aspects.filter((a) => settings.pleats[a.id] || a.id === keep);
  return (
    <div class="aspects" role="group" aria-label="Pleat">
      {list.map((a) => <button key={a.id} type="button" data-tone={a.id} aria-pressed={a.id === value} onClick={() => onPick(a.id)}><Icon name={a.id} /><span>{a.name}</span></button>)}
    </div>
  );
}

/** One small line from Tamil classics or a well-known book, in its own words. */
export function Tip({ what }: { what: TipFor }) {
  const { settings } = useStore();
  if (!settings.tips) return null;
  const t = tipFor(what);
  return <small class="tip" lang={t.ta ? 'ta' : undefined}>{t.text} <cite>{t.from}</cite></small>;
}

/** A short message, with an optional action such as Undo. */
interface Toast { text: string; act?: string; run?: () => void; tip?: TipFor }
let showToast: (t: Toast) => void = () => undefined;
export const toast = (text: string, act?: string, run?: () => void, tip?: TipFor): void => showToast({ text, act, run, tip });
export function Toasts() {
  const [t, set] = useState<Toast | null>(null);
  useEffect(() => { showToast = set; return () => { showToast = () => undefined; }; }, []);
  useEffect(() => { if (!t) return; const n = setTimeout(() => set(null), 7000); return () => clearTimeout(n); }, [t]);
  return <div class="toasts" role="status">{t && <p class="toast"><span>{t.text}{t.tip && <Tip what={t.tip} />}</span>{t.act && <button type="button" onClick={() => { t.run?.(); set(null); }}>{t.act}</button>}</p>}</div>;
}

export function Sheet({ title, children, onClose }: { title: string; children: ComponentChildren; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal?.(); }, []);
  return <dialog ref={ref} class="sheet" aria-labelledby="sheet-title" onCancel={(e) => { e.preventDefault(); onClose(); }}><h2 id="sheet-title">{title}</h2>{children}</dialog>;
}
export function Confirm({ title, text, yes, onYes, onNo }: { title: string; text: string; yes: string; onYes: () => void; onNo: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal?.(); }, []);
  return (
    <dialog ref={ref} class="sheet" aria-labelledby="confirm-title" onCancel={(e) => { e.preventDefault(); onNo(); }}>
      <h2 id="confirm-title">{title}</h2><p>{text}</p>
      <div class="bar"><button class="btn ghost" type="button" onClick={onNo}>Cancel</button><button class="btn danger" type="button" onClick={onYes}>{yes}</button></div>
    </dialog>
  );
}
export const Empty = ({ children }: { children: ComponentChildren }) => <p class="empty">{children}</p>;
export async function copy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { toast('Copy was blocked. Press and hold the text to copy it.'); return false; }
}
export const missing = (to: string) => <Screen title="Not found" backTo={to}><Empty>This was deleted, or the link is old.</Empty><button class="btn" type="button" onClick={() => go(to, true)}>Go back</button></Screen>;
