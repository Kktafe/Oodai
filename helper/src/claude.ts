import type { Env } from './index';

/** Starts the owner's Claude routine with the text. Nothing is stored or logged. Returns the status for the app. */
export async function passToClaude(env: Pick<Env, 'ROUTINE_URL' | 'ROUTINE_TOKEN'>, text: string): Promise<number> {
  const { ROUTINE_URL: url = '', ROUTINE_TOKEN: token = '' } = env;
  // Only this one address, so the token can never be sent anywhere else.
  if (!token || !/^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/[\w-]+\/fire$/.test(url)) return 409;
  let r: Response;
  try { r = await fetch(url, { method: 'POST', redirect: 'manual', body: JSON.stringify({ text }), headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'anthropic-version': '2023-06-01', 'anthropic-beta': 'experimental-cc-routine-2026-04-01' } }); }
  catch { return 502; }
  await r.body?.cancel();
  if (r.ok) return 204;
  if (r.status === 429) return 429;
  return r.status >= 400 && r.status < 500 ? 424 : 502;
}
