/** Fetches the speech files from Oodai's own site, once, and keeps them on the device. */
export type Speech = 'en' | 'ta';
export const SPEECH: Record<Speech, { name: string; size: number }> = { en: { name: 'English', size: 36 }, ta: { name: 'Tamil', size: 43 } };
/** Fingerprints, so a broken or changed file is never used. */
const FILES = {
  'engine.wasm': 'feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7', 'engine-fast.wasm': '02f5b68c069a71596817992adfdfeb1657e979b39fdb9463c48ecbef7acf1e1d',
  'voice.bin': '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13', 'en.bin': '7f2dcfcf16abd076769291aff538afa48ae08697c1ec69b90c7b9896f28b2e20', 'ta.bin': '650a602c38c3472f0edc7aed79419fa059dc1b8887dc2e49e2333503add04853',
} as const;
type Name = keyof typeof FILES;
const CACHE = 'speech-1', SHARED: Name[] = ['engine.wasm', 'engine-fast.wasm', 'voice.bin'];
const address = (n: Name) => new URL(`./speech/${n}?v=${FILES[n].slice(0, 8)}`, document.baseURI).href;
const needed = (l: Speech): Name[] => [...SHARED, `${l}.bin`];

export async function savedSpeech(): Promise<Speech[]> {
  if (!('caches' in window) || !(await caches.has(CACHE))) return [];
  const c = await caches.open(CACHE), has = async (n: Name) => !!(await c.match(address(n)));
  const out: Speech[] = [];
  for (const l of ['en', 'ta'] as const) if ((await Promise.all(needed(l).map(has))).every(Boolean)) out.push(l);
  return out;
}
export async function getSpeech(l: Speech, progress: (part: number) => void): Promise<void> {
  const c = await caches.open(CACHE), total = SPEECH[l].size * 1e6; let got = 0;
  for (const n of needed(l)) {
    if (await c.match(address(n))) continue;
    const r = await fetch(address(n), { cache: 'no-store' });
    if (!r.ok || !r.body) throw new Error('The download did not start. Check the connection and try again.');
    const parts: Uint8Array<ArrayBuffer>[] = [];
    for (const from = r.body.getReader(); ;) { const { done, value } = await from.read(); if (done) break; parts.push(value); got += value.length; progress(Math.min(0.99, got / total)); }
    const all = await new Blob(parts).arrayBuffer(), print = [...new Uint8Array(await crypto.subtle.digest('SHA-256', all))].map((b) => b.toString(16).padStart(2, '0')).join('');
    if (print !== FILES[n]) throw new Error('The download was damaged. Try again.');
    await c.put(address(n), new Response(all));
  }
}
export async function readSpeech(l: Speech): Promise<{ fast: ArrayBuffer; plain: ArrayBuffer; model: ArrayBuffer; voice: ArrayBuffer }> {
  const c = await caches.open(CACHE), read = async (n: Name) => { const r = await c.match(address(n)); if (!r) throw new Error('The speech files are gone. Download them again in Settings.'); return r.arrayBuffer(); };
  const [fast, plain, model, voice] = await Promise.all([read('engine-fast.wasm'), read('engine.wasm'), read(`${l}.bin`), read('voice.bin')]);
  return { fast, plain, model, voice };
}
export async function dropSpeech(l?: Speech): Promise<void> {
  const left = l ? (await savedSpeech()).filter((x) => x !== l) : [];
  if (!left.length) await caches.delete(CACHE); else if (l) await (await caches.open(CACHE)).delete(address(`${l}.bin`));
}
