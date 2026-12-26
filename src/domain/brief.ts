import { aspectOf } from './metadata';
import type { Agent, Item, Topic } from './types';

/** Only secure web links are allowed for agents. */
export function safeUrl(s: string): string {
  try { const u = new URL(s.trim()); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; } catch { return ''; }
}

/** The brief that is copied for an agent. People's names and private notes are left out on purpose. */
export function agentBrief(item: Item, topic: Topic | undefined, agent: Agent): string {
  const meta = item.aspect ? aspectOf(item.aspect) : undefined;
  const filled = meta?.fields.map((f) => [f.label, item.fields[f.key]?.trim()] as const).filter(([, v]) => v) ?? [];
  return [
    `# Brief for ${agent.name || 'agent'}: ${item.title || 'Untitled'}`,
    agent.purpose && `Your role: ${agent.purpose}`,
    topic?.title && `Topic: ${topic.title}`,
    topic?.closing && `The topic is closed when: ${topic.closing}`,
    item.due && `Due: ${item.due}`,
    ...filled.map(([k, v]) => `${k}: ${v}`),
    'Before you start: repeat the desired result in your own words and ask about anything unclear. Do not guess.',
    'When you finish: give the result, the assumptions you made, what you could not verify, and the next step.',
  ].filter(Boolean).join('\n');
}
