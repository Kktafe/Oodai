/** Runs the speech engine away from the screen, so typing and scrolling stay smooth. It only moves bytes and text. */
interface Engine extends WebAssembly.Exports {
  memory: WebAssembly.Memory; tinyasr_alloc: (n: number) => number; tinyasr_dealloc: (p: number, n: number) => void; tinyasr_clock: () => number;
  tinyasr_load: (a: number, an: number, v: number, vn: number, err: number, en: number) => number; tinyasr_free: (m: number) => void;
  tinyasr_session_new: (m: number, lang: number, clock: number, beam: number, low: number, err: number, en: number) => number;
  tinyasr_session_push: (s: number, pcm: number, n: number) => number; tinyasr_session_finish: (s: number) => number; tinyasr_session_free: (s: number) => void;
}
export type ToWorker = { do: 'load'; lang: string; fast: ArrayBuffer; plain: ArrayBuffer; model: ArrayBuffer; voice: ArrayBuffer } | { do: 'start'; take: number } | { do: 'sound'; sound: Float32Array } | { do: 'stop' };
export type FromWorker = { is: 'ready' } | { is: 'heard'; take: number; events: string } | { is: 'done'; take: number } | { is: 'error'; text: string };
const ERR = 512, say = (m: FromWorker) => postMessage(m);
let x: Engine, model = 0, session = 0, take = 0, language = '';

const bytes = () => new Uint8Array(x.memory.buffer);
const put = (b: Uint8Array): [number, number] => { const p = x.tinyasr_alloc(b.length); bytes().set(b, p); return [p, b.length]; };
const read = (p: number): string => { if (!p) return ''; const m = bytes(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); };
function made(f: (err: number) => number): number {
  const err = x.tinyasr_alloc(ERR); bytes()[err] = 0;
  const p = f(err), why = read(err); x.tinyasr_dealloc(err, ERR);
  if (!p) throw new Error(why || 'The speech engine did not start.');
  return p;
}
async function unzip(b: ArrayBuffer): Promise<Uint8Array> {
  const u = new Uint8Array(b);
  return u[0] === 0x1f && u[1] === 0x8b ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : u;
}
async function load(m: Extract<ToWorker, { do: 'load' }>): Promise<void> {
  const { instance } = await WebAssembly.instantiate(WebAssembly.validate(m.fast) ? m.fast : m.plain, { env: { now: () => performance.now() / 1000 } });
  x = instance.exports as Engine; language = m.lang;
  const a = put(await unzip(m.model)), v = put(await unzip(m.voice));
  model = made((err) => x.tinyasr_load(a[0], a[1], v[0], v[1], err, ERR));
  x.tinyasr_dealloc(...a); x.tinyasr_dealloc(...v);
}
function finish(): void {
  if (!session) return;
  say({ is: 'heard', take, events: read(x.tinyasr_session_finish(session)) });
  x.tinyasr_session_free(session); session = 0;
  say({ is: 'done', take });
}
onmessage = async ({ data: m }: MessageEvent<ToWorker>) => {
  try {
    if (m.do === 'load') { await load(m); say({ is: 'ready' }); }
    else if (m.do === 'start') {
      finish(); take = m.take; const l = put(new TextEncoder().encode(`${language}\0`));
      session = made((err) => x.tinyasr_session_new(model, l[0], x.tinyasr_clock(), 1, 1 /* low power: the same text for less work */, err, ERR)); x.tinyasr_dealloc(...l);
    } else if (m.do === 'sound') {
      if (!session) return;
      const p = x.tinyasr_alloc(m.sound.length * 4); new Float32Array(x.memory.buffer, p, m.sound.length).set(m.sound);
      const events = read(x.tinyasr_session_push(session, p, m.sound.length)); x.tinyasr_dealloc(p, m.sound.length * 4);
      if (events && events !== '[]') say({ is: 'heard', take, events });
    } else finish();
  } catch (e) { say({ is: 'error', text: e instanceof Error ? e.message : 'The speech engine stopped.' }); }
};
