import type { PushAddress } from '../../shared/api';

/** Web Push without a library: RFC 8291 (locking the message) and RFC 8292 (proving who sends it). */
type Bytes = Uint8Array<ArrayBuffer>;
const P256 = { name: 'ECDH', namedCurve: 'P-256' } as const, SIGN = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const text = (s: string): Bytes => new Uint8Array(new TextEncoder().encode(s));
const join = (...l: Uint8Array[]): Bytes => { const out = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of l) { out.set(x, at); at += x.length; } return out; };
export const b64 = (b: ArrayBuffer | Uint8Array): string => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = (s: string): Bytes => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Only the push services of real browsers, so the helper can never be pointed at another address. */
export function isPushHost(url: string): boolean {
  try { const u = new URL(url); return u.protocol === 'https:' && !u.port && !u.username && /^(fcm\.googleapis\.com|web\.push\.apple\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*notify\.windows\.com)$/.test(u.hostname); } catch { return false; }
}
async function derive(secret: Bytes, salt: Bytes, info: Bytes, size: number): Promise<Bytes> {
  const k = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, size * 8));
}
export async function lock(message: string, to: Pick<PushAddress, 'p256dh' | 'auth'>, own?: CryptoKeyPair, salt: Bytes = crypto.getRandomValues(new Uint8Array(16))): Promise<Bytes> {
  const pair = own ?? (await crypto.subtle.generateKey(P256, true, ['deriveBits']) as CryptoKeyPair);
  const theirs = unb64(to.p256dh), mine = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer);
  const theirKey = await crypto.subtle.importKey('raw', theirs, P256, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: theirKey } as unknown as SubtleCryptoDeriveKeyAlgorithm, pair.privateKey, 256));
  const secret = await derive(shared, unb64(to.auth), join(text('WebPush: info\0'), theirs, mine), 32);
  const cek = await derive(secret, salt, text('Content-Encoding: aes128gcm\0'), 16), nonce = await derive(secret, salt, text('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, join(text(message), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, 65]), mine, body);
}
export interface Sender { public: string; private: JsonWebKey }
export async function newSender(): Promise<Sender> {
  const p = await crypto.subtle.generateKey(SIGN, true, ['sign', 'verify']) as CryptoKeyPair;
  return { public: b64(await crypto.subtle.exportKey('raw', p.publicKey) as ArrayBuffer), private: await crypto.subtle.exportKey('jwk', p.privateKey) as JsonWebKey };
}
export async function sign(sender: Sender, endpoint: string, contact: string, now: number): Promise<string> {
  const key = await crypto.subtle.importKey('jwk', sender.private, SIGN, false, ['sign']);
  const part = (o: object) => b64(text(JSON.stringify(o))), head = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: contact })}`;
  return `vapid t=${head}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(head)))}, k=${sender.public}`;
}
/** True when delivered, false when the address no longer exists. Other failures throw. */
export async function send(to: PushAddress, message: string, sender: Sender, contact: string, now = Date.now()): Promise<boolean> {
  const r = await fetch(to.endpoint, { method: 'POST', redirect: 'manual', body: await lock(message, to), headers: { Authorization: await sign(sender, to.endpoint, contact, now), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '1200', Urgency: 'high', Topic: 'my-day' } });
  await r.body?.cancel();
  if (r.status === 404 || r.status === 410) return false;
  if (!r.ok) throw new Error(`Push service answered ${r.status}`);
  return true;
}
