import raw from './metadata.json';
import type { AspectId, PersonaId } from './types';

export interface AspectMeta {
  id: AspectId; name: string; what: string; coach: string; trust: string; goal: string; who: string; due: string;
  fields: { key: string; label: string }[]; flow: string[]; reminder: string; models: string[][]; trap: string; done: string;
  say: Record<PersonaId, string>;
}
export interface PersonaMeta { name: string; cares: string; stance: string; format: string; do: string; dont: string; cadence: string }

export const aspects = raw.aspects as unknown as AspectMeta[];
export const personas = raw.personas as Record<PersonaId, PersonaMeta>;
export const aspectOf = (id: AspectId): AspectMeta => aspects.find((a) => a.id === id)!;
