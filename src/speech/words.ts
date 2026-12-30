export interface Word { text: string; join?: boolean }
export type SpeechEvent = { type: 'commit' | 'replace'; words: Word[] } | { type: 'partial'; open: Word[]; tail: Word[] } | { type: 'eou' };
export interface Heard { fixed: Word[]; open: Word[] }
export const nothing = (): Heard => ({ fixed: [], open: [] });
export function hear(h: Heard, events: SpeechEvent[]): Heard {
  let { fixed, open } = h;
  for (const e of events) {
    if (e.type === 'commit') { fixed = [...fixed, ...e.words]; open = []; } else if (e.type === 'replace') { fixed = e.words; open = []; } else if (e.type === 'partial') open = [...e.open, ...e.tail];
  }
  return { fixed, open };
}
/**
 * Texts written to a field but not yet seen drawn there, oldest first. A slow screen may skip some or show an old one late.
 * Returns what is still to come, or null when the field holds something dictation did not write.
 */
export function drawn(written: string[], shown: string): string[] | null { const n = written.indexOf(shown); return n < 0 ? null : written.slice(n + 1); }
/** What was in the field before, then what was heard. */
export function written(before: string, h: Heard): string {
  const said = [...h.fixed, ...h.open].reduce((s, w) => s + (w.join || !s ? '' : ' ') + w.text, '').trim();
  return !said ? before : !before || /\s$/.test(before) ? before + said : `${before} ${said}`;
}
