/** Password lock for backups: PBKDF2-SHA-256 then AES-256-GCM, both built into the browser. */
export const ROUNDS = 600_000;
export interface Lock { key: CryptoKey; salt: Uint8Array<ArrayBuffer>; rounds: number }
export interface Locked { salt: string; iv: string; rounds: number; data: string }

const b64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function makeLock(password: string, salt = crypto.getRandomValues(new Uint8Array(16)), rounds = ROUNDS): Promise<Lock> {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { key, salt, rounds };
}
export async function lockText(text: string, lock: Lock): Promise<Locked> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const out = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, lock.key, new TextEncoder().encode(text));
  return { salt: b64(lock.salt), iv: b64(iv), rounds: lock.rounds, data: b64(new Uint8Array(out)) };
}
export async function unlockText(l: Locked, password: string): Promise<string> {
  // The file names its own work factor, so cap it: a hostile file must not freeze the phone.
  if (!Number.isInteger(l.rounds) || l.rounds < 1 || l.rounds > 5_000_000) throw new Error('This backup file is damaged.');
  const { key } = await makeLock(password, unb64(l.salt), l.rounds);
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(l.iv) }, key, unb64(l.data))); }
  catch { throw new Error('Wrong password, or the file was changed.'); }
}
