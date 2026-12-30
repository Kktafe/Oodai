import { convertV4MiniflareOptions, Miniflare, Response as Reply } from 'miniflare';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { b64 } from '../src/push';

/** Runs the finished bundle in Cloudflare's own engine. Only the push service is a stand-in. */
const ORIGIN = 'https://owner.github.io', CODE = 'a-long-sample-code', sent: { url: string; auth: string | null; size: number; text: string }[] = [];
let mf: Miniflare | undefined, url: URL, status = 201;
const FIRE = 'https://api.anthropic.com/v1/claude_code/routines/trig_sample/fire';
const options = (code: string, routine = FIRE) => convertV4MiniflareOptions({
    modules: true, scriptPath: 'dist/index.js', compatibilityDate: '2026-09-01', bindings: { APP_ORIGIN: ORIGIN, HELPER_CODE: code, ROUTINE_URL: routine, ROUTINE_TOKEN: 'sample-token' },
    durableObjects: { CLOCK: { className: 'ReminderClock', useSQLite: true } }, ratelimits: { TRIES: { namespace_id: '1001', simple: { limit: 30, period: 60 } } },
    outboundService: async (r) => { const b = await r.arrayBuffer(); sent.push({ url: r.url, auth: r.headers.get('Authorization'), size: b.byteLength, text: new TextDecoder().decode(b) }); return new Reply(null, { status }); },
  });
beforeAll(async () => {
  mf = new Miniflare(options(CODE));
  url = await mf.ready;
}, 30_000);
afterAll(() => mf?.dispose());
beforeEach(() => { sent.length = 0; status = 201; });
let ip = 0;
const call = async (path: string, data: unknown = {}, key = '', more: Record<string, string> = {}) => {
  const r = await fetch(new URL(path, url), { method: 'POST', body: JSON.stringify(data), headers: { Origin: ORIGIN, 'CF-Connecting-IP': `10.0.0.${ip}`, ...(key ? { Authorization: `Bearer ${key}` } : {}), ...more } });
  const t = await r.text(); return { status: r.status, data: (t ? JSON.parse(t) : null) as never };
};
const pair = async () => { ip++; const p = (await call('/pair', { code: CODE })).data as { id: string; key: string; push: string }; return `${p.id}.${p.key}`; };
const address = async (n: string) => { const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair; return { endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, p256dh: b64(await crypto.subtle.exportKey('raw', k.publicKey) as ArrayBuffer), auth: b64(crypto.getRandomValues(new Uint8Array(16))) }; };
// The morning alert is due at any hour with these times, so a test never has to wait for a clock.
const day = (p: object = {}) => ({ times: { on: true, morning: '00:00', evening: '23:59', zone: 'Asia/Kolkata' }, until: 0, planned: '', closed: '', ...p });
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format();
const waitFor = async (n: number) => { for (let i = 0; i < 40 && sent.length < n; i++) await new Promise((r) => setTimeout(r, 50)); };

it('lets in only the app, with the right code', async () => {
  ip++;
  expect((await call('/pair', { code: 'wrong' })).status).toBe(401); expect((await call('/pair', { code: '' })).status).toBe(401); expect((await call('/pair', { code: CODE }, '', { Origin: 'https://evil.example' })).status).toBe(403);
  expect((await call('/day', day())).status).toBe(401); expect((await call('/day', day(), 'abcdefghijkl.abcdefghijklmnopqrstuvwxyz')).status).toBe(401); expect((await call('/day', day(), '__proto__.abcdefghijklmnopqrstuvwxyz')).status).toBe(401);
  expect((await fetch(new URL('/pair', url), { headers: { Origin: ORIGIN } })).status).toBe(405);
});
it('stops endless guessing', async () => { ip++; const all = await Promise.all(Array.from({ length: 40 }, () => call('/pair', { code: 'guess' }))); expect(all.some((r) => r.status === 429)).toBe(true); });
it('rings through the alarm, then stays quiet once the day is planned', async () => {
  const k = await pair(); expect((await call('/address', await address('a'), k)).status).toBe(204);
  await call('/day', day(), k); await waitFor(1);
  expect(sent).toHaveLength(1); expect(sent[0]!.url).toBe('https://fcm.googleapis.com/fcm/send/a'); expect(sent[0]!.auth).toMatch(/^vapid t=/); expect(sent[0]!.size).toBeGreaterThan(100);
  expect((await call('/day', day({ planned: today() }), k)).data).toMatchObject({ planned: today() });
  expect((await call('/day', day(), k)).data).toMatchObject({ planned: today() }); // an older device cannot undo it
  await call('/unpair', {}, k); expect((await call('/day', day(), k)).status).toBe(401);
});
it('snoozes from the notification and refuses other lengths', async () => {
  const k = await pair(); await call('/day', day(), k); const { until } = (await call('/snooze', { minutes: 20 }, k)).data as { until: number };
  expect(until - Date.now()).toBeGreaterThan(19 * 60_000); expect((await call('/snooze', { minutes: 9999 }, k)).status).toBe(400);
  expect((await call('/day', day(), k)).data).toMatchObject({ until }); await call('/unpair', {}, k);
});
it('forgets an address the push service has dropped', async () => {
  const k = await pair(); await call('/address', await address('gone'), k); status = 410;
  expect((await call('/test', {}, k)).data).toEqual({ sent: false }); status = 201; expect((await call('/test', {}, k)).data).toEqual({ sent: false }); expect(sent).toHaveLength(1); await call('/unpair', {}, k);
});
it('refuses damaged or hostile data', async () => {
  const k = await pair(), a = await address('x');
  for (const [p, d] of [['/address', { ...a, endpoint: 'https://10.0.0.1/' }], ['/address', { ...a, p256dh: 'AA' }], ['/day', day({ times: { on: true, morning: '25:00', evening: '17:40', zone: 'Asia/Kolkata' } })], ['/day', day({ times: { on: true, morning: '08:00', evening: '17:40', zone: 'Mars/Base' } })], ['/day', []], ['/day', 'x'.repeat(9000)]] as const) expect((await call(p, d, k)).status, p).toBe(400);
  expect((await call('/day', day({ planned: '9999-12-31' }), k)).data).toMatchObject({ planned: '' }); expect((await call('/nothing', {}, k)).status).toBe(404); await call('/unpair', {}, k);
});
it('disconnects every device when the code is changed', async () => {
  const k = await pair(); expect((await call('/day', day(), k)).status).toBe(200);
  await mf!.setOptions(options('another-long-code')); url = await mf!.ready;
  expect((await call('/day', day(), k)).status).toBe(401); await mf!.setOptions(options(CODE)); url = await mf!.ready; expect((await call('/day', day(), k)).status).toBe(200);
});
it('passes a mail brief to the owner\'s routine and nowhere else', async () => {
  const k = await pair(); expect((await call('/mail', { text: 'brief' })).status).toBe(401); expect((await call('/mail', { text: '' }, k)).status).toBe(400);
  expect((await call('/mail', { text: 'brief' }, k)).status).toBe(204); expect(sent).toHaveLength(1); expect(sent[0]).toMatchObject({ url: FIRE, auth: 'Bearer sample-token', text: '{"text":"brief"}' });
  for (const [from, to] of [[401, 424], [400, 424], [429, 429], [503, 502]] as const) { status = from; expect((await call('/mail', { text: 'brief' }, k)).status).toBe(to); }
  sent.length = 0;
  for (const bad of ['none', 'https://evil.example/v1/claude_code/routines/x/fire', 'https://api.anthropic.com.evil.example/v1/claude_code/routines/x/fire']) { await mf!.setOptions(options(CODE, bad)); url = await mf!.ready; expect((await call('/mail', { text: 'brief' }, k)).status).toBe(409); }
  expect(sent).toHaveLength(0);
});
