import { b64 } from './push';

export const digest = async (s: string): Promise<string> => b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
export const secret = (bytes: number): string => b64(crypto.getRandomValues(new Uint8Array(bytes)));
/** Compares fingerprints, so the time taken says nothing about the secret. */
export async function same(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  let diff = 0;
  for (let n = 0; n < x.length; n++) diff |= x.charCodeAt(n) ^ y.charCodeAt(n);
  return diff === 0;
}
