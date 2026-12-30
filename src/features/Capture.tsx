import { patchSettings, put, useStore } from '../data/store';
import { newItem } from '../domain/defaults';
import { aspectOf } from '../domain/metadata';
import { isPersonal } from '../domain/rules';
import type { AspectId } from '../domain/types';
import { dropDictation, useDictation } from '../speech/dictate';
import { activeAspects, Mic, SaveNote, Select, toast } from '../ui/components';
import { Fan } from '../ui/Fan';
import { Icon } from '../ui/icons';
import { go } from '../ui/router';
import { useEffect, useRef } from 'preact/hooks';

export function Capture() {
  const { data, settings } = useStore(), text = settings.captureDraft, ref = useRef<HTMLTextAreaElement>(null);
  const write = (captureDraft: string) => patchSettings({ captureDraft }), d = useDictation('capture-text', text, write);
  const topics = data.topics.filter((t) => t.closedAt === null), topicId = topics.some((t) => t.id === settings.captureTopicId) ? settings.captureTopicId : '';
  useEffect(() => { document.title = 'Capture · Oodai'; const e = ref.current; e?.focus(); e?.setSelectionRange(e.value.length, e.value.length); }, []);
  const file = (aspect: AspectId | '') => {
    const title = text.trim();
    if (!title) { toast('Type a few words first.'); ref.current?.focus(); return; }
    dropDictation('capture-text');
    const item = put('items', newItem({ title, aspect, topicId }));
    patchSettings({ captureDraft: '' });
    toast(aspect ? `Filed as ${aspectOf(aspect).name}` : topicId ? 'Added to the topic as a task' : 'Kept to sort later', 'Open', () => go(`item/${item.id}`), aspect || undefined);
  };
  const clear = () => { const old = text; patchSettings({ captureDraft: '' }); toast('Draft cleared', 'Undo', () => patchSettings({ captureDraft: old })); };
  return (
    <main class="capture">
      <div class="top">
        <h1>Type it, then pick a pleat</h1>
        <div class="field"><div class="above"><label for="capture-text">What just came up?</label><Mic of="what just came up" d={d} /></div>
          <textarea id="capture-text" ref={ref} value={text} readOnly={d.phase !== 'off'} onInput={(e) => write(e.currentTarget.value)} /></div>
        <p class="lab"><SaveNote /> as you type. Closing the app keeps this draft.</p>
        {topics.length > 0 && <Select id="capture-topic" label="Topic" value={topicId} onChange={(v) => patchSettings({ captureTopicId: v })} options={[['', 'No topic yet'], ...topics.map((t): [string, string] => [t.id, `${t.title || 'Untitled'}${isPersonal(t) ? ' (personal)' : ''}`])]} />}
        {text.trim() && <div class="bar"><button class="link" type="button" onClick={() => file('')}>{topicId ? 'Add as a plain task' : 'Keep, sort later'}</button><button class="link" type="button" onClick={clear}>Clear</button></div>}
      </div>
      <div class="fanbox">
        <Fan list={activeAspects(settings)} onPick={file} />
        <button class="close" type="button" aria-label="Close and keep draft" onClick={() => go('today', true)}><Icon name="close" size={30} /></button>
      </div>
    </main>
  );
}
