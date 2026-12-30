import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { useStore } from './data/store';
import { DayPage } from './features/Day';
import { DayPrompt } from './features/DayPrompt';
import { Replan } from './features/Replan';
import { Capture } from './features/Capture';
import { ItemPage } from './features/ItemPage';
import { Mentor } from './features/Mentor';
import { Nudge } from './features/Nudge';
import { People, PersonPage } from './features/People';
import { Review } from './features/Review';
import { SettingsPage } from './features/Settings';
import { TemplatePage, Templates } from './features/Templates';
import { Today } from './features/Today';
import { TopicEdit, TopicPage, Topics } from './features/Topics';
import { applyUpdate, usePwa } from './pwa';
import { Toasts } from './ui/components';
import { useRoute } from './ui/router';
import type { Settings } from './domain/types';

export function applyTheme(s: Settings): void {
  const root = document.documentElement;
  root.dataset.theme = s.theme;
  root.style.setProperty('--lift', `${s.lift}px`);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', s.theme === 'kanchi' ? '#8E1B2E' : '#000000');
}
const pages: Record<string, (id: string) => JSX.Element> = {
  today: () => <Today />, capture: () => <Capture />, topics: () => <Topics />, topic: (id) => <TopicPage id={id} />, edit: (id) => <TopicEdit id={id} />,
  item: (id) => <ItemPage id={id} />, nudge: (id) => <Nudge id={id} />, mentor: () => <Mentor />, people: () => <People />, person: (id) => <PersonPage id={id} />,
  day: (id) => <DayPage id={id} />, replan: (id) => <Replan id={id} />,
  templates: () => <Templates />, plan: (id) => <TemplatePage id={id} />, review: () => <Review />, settings: (id) => <SettingsPage id={id} />,
};
export function App() {
  const { settings } = useStore(), { page, id } = useRoute(), { update } = usePwa();
  useEffect(() => applyTheme(settings), [settings.theme, settings.lift]);
  return <>
    <div key={`${page}/${id}`} style={{ height: '100%' }}>{(pages[page] ?? pages.today!)(id)}</div>
    <DayPrompt page={page} />
    <Toasts />
    {update && <div class="toasts"><p class="toast"><span>A new version is ready</span><button type="button" onClick={() => void applyUpdate()}>Update</button></p></div>}
  </>;
}
