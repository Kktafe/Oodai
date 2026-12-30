// Runs the finished helper for browser tests. Messages to push services are kept in memory and shown at port 8788.
import { createServer } from 'node:http';
import { convertV4MiniflareOptions, Miniflare, Response } from 'miniflare';
const sent = [];
new Miniflare(convertV4MiniflareOptions({
  port: 8787, modules: true, scriptPath: new URL('../dist/index.js', import.meta.url).pathname, compatibilityDate: '2026-09-01', bindings: { APP_ORIGIN: 'http://localhost:4174', HELPER_CODE: 'a-long-sample-code' },
  durableObjects: { CLOCK: { className: 'ReminderClock', useSQLite: true } }, ratelimits: { TRIES: { namespace_id: '1001', simple: { limit: 1000, period: 60 } } },
  outboundService: async (r) => { sent.push({ url: r.url }); return new Response(null, { status: 201 }); },
}));
createServer((_, res) => res.end(JSON.stringify(sent))).listen(8788);
