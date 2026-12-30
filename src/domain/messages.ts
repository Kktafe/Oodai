import { label } from './dates';
import type { Item, PersonaId } from './types';

/** Follow-up wording by persona, for tone steps 1 to 4. {t} title, {n} name, {d} due date. */
const lines: Record<PersonaId, [string, string, string, string]> = {
  boss: [
    'Hi {n}, a quick heads-up on {t}. It is on track and I need nothing from you today.',
    'Hi {n}, for {t} I need one decision from you{d}. My recommendation is ready when you are.',
    'Hi {n}, {t} can go two ways. Option A keeps the date, option B lowers the risk. I suggest A. Which do you prefer?',
    'Hi {n}, {t} is now at risk and I wanted you to hear it from me first. Can we take 10 minutes today to agree the next step?',
  ],
  pmo: [
    'Hi {n}, here is my line for {t}, ready to paste into your report.',
    'Hi {n}, could you confirm the plan entry for {t}{d}? One dependency still needs your input.',
    'Hi {n}, on {t} I can hold the date with less scope, or keep the scope and move the date. Which is easier to defend in your report?',
    'Hi {n}, {t} is blocked and should go in the risk log. I am telling my boss today, and wanted you to know first.',
  ],
  peer: [
    'Hi {n}, I am moving ahead on {t}. Anything I can do to make your part easier?',
    'Hi {n}, I am planning my week around {t}. Is your part still good{d}, or shall I plan around it?',
    'Hi {n}, on {t} we could split it, move it, or I could ask someone else to help. What suits you?',
    'Hi {n}, {t} is now holding up the date. I need to raise it with both our managers tomorrow, and I would rather we solve it together today. Can we talk?',
  ],
  colleague: [
    'Hi {n}, how is {t} going, and what would make it easier?',
    'Hi {n}, our check-in for {t} is here{d}. What is done, what is next, and what is in the way?',
    'Hi {n}, on {t} I can pair with you for an hour, trim the scope, or move the date. What would help most?',
    'Hi {n}, {t} has to land and I want you to succeed with it. Let us sit together today and agree a new plan before I update the others.',
  ],
  virtual: [
    'Hi {n}, a gentle reminder on {t}. The brief is in the topic page. Is anything unclear?',
    'Hi {n}, checkpoint for {t}{d}. Please add one line in your working hours: done, next, blocked.',
    'Hi {n}, on {t} would a short call, a smaller scope or a later time suit your day better?',
    'Hi {n}, I have not seen an update on {t}. I will need to tell the topic owner tomorrow. Please reply today, even if the answer is that you are blocked.',
  ],
  partner: [
    'Hi {n}, a quick check on {t}. Is anything missing from our side?',
    'Hi {n}, for {t} please send a short update{d}: what is done, what is open, and any risk to cost or date.',
    'Hi {n}, on {t} I see two ways forward within the agreed scope: deliver in two parts, or move the date. Which can your team commit to?',
    'Hi {n}, {t} is now behind what we agreed. My boss and I would like to go through the plan and the contract terms with you today.',
  ],
  mentor: [
    'Hello {n}, I tried your advice in {t}. Here is what changed, and one question it left me with.',
    'Hello {n}, may I have 20 minutes this month? I have one question that came out of {t}.',
    'Hello {n}, thinking about {t}, I see two ways to handle it. How would you weigh them?',
    'Hello {n}, I know your time is short. If this month does not work, I will bring my question on {t} next time.',
  ],
};

export function followUp(persona: PersonaId, tone: number, item: Pick<Item, 'title' | 'due'>, name: string): string {
  const line = lines[persona][Math.min(4, Math.max(1, tone)) - 1]!;
  const due = item.due ? label(item.due) : '';
  const when = !due || due.endsWith('late') ? '' : /^(Today|Tomorrow)$/.test(due) ? ` ${due.toLowerCase()}` : ` by ${due}`;
  const out = line.replaceAll('{t}', () => item.title.trim() || 'this topic').replaceAll('{d}', () => when);
  return name.trim() ? out.replaceAll('{n}', () => name.trim()) : out.replaceAll(' {n}', '');
}
