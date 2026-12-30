import { useEffect, useState } from 'preact/hooks';
import { patchSettings, useStore } from '../data/store';
import { addDays, momentOf, today } from '../domain/dates';
import { nextTime, promptDue, type Moment } from '../domain/day';
import { Sheet, toast } from '../ui/components';
import { go } from '../ui/router';

const MIN = 60_000;
const typing = () => { const e = document.activeElement; return e instanceof HTMLTextAreaElement || (e instanceof HTMLInputElement && !['checkbox', 'range'].includes(e.type)); };

/** Comes back until the day is planned or closed, or until it is put off. It never interrupts typing. */
export function DayPrompt({ page }: { page: string }) {
  const { data, settings: s } = useStore(), [show, setShow] = useState<Moment | null>(null), [time, setTime] = useState('');
  const busy = ['day', 'replan', 'capture'].includes(page);
  useEffect(() => {
    const look = () => setShow((old) => { const due = busy ? null : promptDue(data, s); return due && !old && (typing() || document.querySelector('dialog[open]')) ? null : due; });
    look();
    const t = setInterval(look, 10_000);
    document.addEventListener('visibilitychange', look);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', look); };
  }, [data, s, busy]);
  if (!show) return null;
  const until = (at: number, text: string) => { setShow(null); setTime(''); patchSettings({ snoozeUntil: at }); toast(text); };
  const open = () => { setShow(null); patchSettings({ snoozeUntil: Date.now() + 5 * MIN }); go(show === 'evening' ? 'day/close' : 'day/plan'); };
  return (
    <Sheet title={show === 'morning' ? 'Plan your day' : 'Close your day'} onClose={() => until(Date.now() + 5 * MIN, 'Back in 5 minutes')}>
      <p>{show === 'morning' ? 'Choose what gets your hours before others do.' : 'Decide what is left, then go home with a clear head.'}</p>
      <button class="btn" type="button" onClick={open}>{show === 'morning' ? 'Plan my day' : 'Close my day'}</button>
      <div class="bar"><button class="btn ghost" type="button" onClick={() => until(Date.now() + 5 * MIN, 'Back in 5 minutes')}>5 min</button><button class="btn ghost" type="button" onClick={() => until(Date.now() + 20 * MIN, 'Back in 20 minutes')}>20 min</button><button class="btn ghost" type="button" onClick={() => until(momentOf(addDays(today(), 1), s.morning), 'See you tomorrow')}>Tomorrow</button></div>
      <div class="bar end"><div class="field grow"><label for="remind-at">Remind me at</label><input id="remind-at" type="time" value={time} onInput={(e) => setTime(e.currentTarget.value)} /></div>
        <button class="btn ghost" type="button" disabled={!time} onClick={() => until(nextTime(time), `Back at ${time}`)}>Set</button></div>
    </Sheet>
  );
}
