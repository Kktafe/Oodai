import { today } from './dates';
import raw from './tips.json';
import type { AspectId } from './types';

export interface Tip { text: string; from: string; ta?: boolean }
export type TipFor = AspectId | 'plan' | 'close' | 'topic' | 'remove' | 'done';
export const tips = raw as Record<TipFor, Tip[]>;
/** One line per place and day, so it does not flicker while you type. */
export function tipFor(what: TipFor, day = today()): Tip {
  const list = tips[what], n = Math.floor(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8)) / 864e5);
  return list[n % list.length]!;
}
