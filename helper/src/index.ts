import { same } from './auth';
import { passToClaude } from './claude';
import { readAddress, readField, readState } from './read';
import type { ReminderClock } from './reminder-clock';

export { ReminderClock } from './reminder-clock';
export interface Env {
  CLOCK: DurableObjectNamespace<ReminderClock>;
  TRIES: { limit: (o: { key: string }) => Promise<{ success: boolean }> };
  /** The only site that may talk to this helper. */
  APP_ORIGIN: string;
  /** Typed once on each device to connect it. */
  HELPER_CODE: string;
  /** The owner's Claude routine for mail drafts. Optional. */
  ROUTINE_URL?: string;
  ROUTINE_TOKEN?: string;
}
const MAX_BODY = 8192, MAX_MAIL = 65_536;

async function body(r: Request, max: number): Promise<unknown> {
  if (Number(r.headers.get('Content-Length') ?? 0) > max) return undefined;
  const t = await r.text();
  if (t.length > max) return undefined;
  try { return JSON.parse(t) as unknown; } catch { return undefined; }
}
export default {
  async fetch(r, env): Promise<Response> {
    const origin = env.APP_ORIGIN.toLowerCase(), path = new URL(r.url).pathname;
    const say = (status: number, data?: unknown) => new Response(data === undefined ? null : JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } });
    if (path === '/health') return say(200, { ok: true, ready: (env.HELPER_CODE ?? '').length >= 12 });
    if (r.headers.get('Origin') !== origin) return say(403);
    if (r.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' } });
    if (r.method !== 'POST') return say(405);
    if (!(await env.TRIES.limit({ key: `${path === '/pair' ? 'pair' : 'use'}:${r.headers.get('CF-Connecting-IP') ?? ''}` })).success) return say(429);
    const clock = env.CLOCK.get(env.CLOCK.idFromName('me')), v = await body(r, path === '/mail' ? MAX_MAIL : MAX_BODY);
    if (v === undefined) return say(400);
    if (path === '/pair') {
      const code = readField(v, 'code');
      // Without a proper code nobody can connect, also not by sending an empty one.
      if ((env.HELPER_CODE ?? '').length < 12 || typeof code !== 'string' || !(await same(code, env.HELPER_CODE))) return say(401);
      return say(200, await clock.pair());
    }
    const [, id = '', key = ''] = /^Bearer ([\w-]{8,40})\.([\w-]{20,80})$/.exec(r.headers.get('Authorization') ?? '') ?? [];
    if (!id || !(await clock.knows(id, key))) return say(401);
    switch (path) {
      case '/address': { const a = readAddress(v); if (!a) return say(400); await clock.setAddress(id, a); return say(204); }
      case '/day': { const s = readState(v, Date.now()); return s ? say(200, await clock.setDay(s)) : say(400); }
      case '/snooze': { const m = readField(v, 'minutes'); return m === 5 || m === 20 ? say(200, { until: await clock.snooze(m) }) : say(400); }
      case '/mail': { const t = readField(v, 'text'); return typeof t === 'string' && t ? say(await passToClaude(env, t)) : say(400); }
      case '/test': return say(200, { sent: await clock.test(id) });
      case '/unpair': await clock.unpair(id); return say(204);
      default: return say(404);
    }
  },
} satisfies ExportedHandler<Env>;
