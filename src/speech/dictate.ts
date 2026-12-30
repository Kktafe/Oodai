import { useEffect, useRef, useState } from 'preact/hooks';
import { getSettings, patchSettings } from '../data/store';
import { readSpeech, savedSpeech, type Speech } from '../remote/speech-files';
import { drawn, hear, nothing, written, type SpeechEvent } from './words';
import type { FromWorker, ToWorker } from './worker';

/** One microphone for the whole app. Sound goes to the engine on this device and is then forgotten. */
export type Phase = 'off' | 'starting' | 'on' | 'finishing';
interface Take { id: number; field: string; before: string; heard: ReturnType<typeof nothing>; write: (text: string) => void }
let saved: Speech[] = [], phase: Phase = 'off', take: Take | null = null, takes = 0, worker: Worker | null = null, loaded: Speech | null = null, ready: Promise<void> | null = null;
let mic: { stream: MediaStream; sound: AudioContext } | null = null, idle: ReturnType<typeof setTimeout> | undefined, problem: (text: string) => void = () => undefined;
const watchers = new Set<() => void>(), tell = () => watchers.forEach((f) => f());
const set = (p: Phase) => { phase = p; tell(); };

export const language = (): Speech | null => { const l = getSettings().speechLang; return saved.includes(l) ? l : (saved[0] ?? null); };
export async function refreshSpeech(): Promise<void> { saved = 'AudioWorkletNode' in window && 'DecompressionStream' in window ? await savedSpeech().catch(() => []) : []; tell(); }
export const onSpeechProblem = (f: (text: string) => void): void => { problem = f; };

function quit(): void { worker?.terminate(); worker = null; loaded = null; ready = null; }
function closeMic(): void { mic?.stream.getTracks().forEach((t) => t.stop()); void mic?.sound.close(); mic = null; }
/** Frees about 200 MB of memory when dictation has not been used for two minutes. */
function rest(): void { take = null; set('off'); clearTimeout(idle); idle = setTimeout(quit, 120_000); }
function fail(text: string): void { closeMic(); quit(); take = null; set('off'); problem(text); }
const send = (m: ToWorker, move: Transferable[] = []) => worker?.postMessage(m, move);

function engine(l: Speech): Promise<void> {
  if (worker && loaded === l && ready) return ready;
  quit(); loaded = l;
  const w = (worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }));
  return (ready = new Promise<void>((ok, no) => {
    w.onerror = () => { no(new Error('The speech engine did not start.')); if (take) fail('The speech engine stopped. Try again.'); };
    w.onmessage = ({ data: m }: MessageEvent<FromWorker>) => {
      if (m.is === 'ready') ok();
      else if (m.is === 'error') { no(new Error(m.text)); if (take) fail('The speech engine stopped. Try again.'); }
      else if (!take || m.take !== take.id) return;
      else if (m.is === 'heard') { take.heard = hear(take.heard, JSON.parse(m.events || '[]') as SpeechEvent[]); take.write(written(take.before, take.heard)); }
      else rest();
    };
    readSpeech(l).then((f) => send({ do: 'load', lang: l, ...f }, [f.fast, f.plain, f.model, f.voice]), no);
  }));
}
async function openMic(): Promise<NonNullable<typeof mic>> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
  const sound = new AudioContext();
  await sound.audioWorklet.addModule('./speech/mic.js');
  const node = new AudioWorkletNode(sound, 'mic', { numberOfOutputs: 0 });
  node.port.onmessage = (e: MessageEvent<Float32Array<ArrayBuffer>>) => { if (phase === 'on') send({ do: 'sound', sound: e.data }, [e.data.buffer]); };
  sound.createMediaStreamSource(stream).connect(node);
  if (sound.state === 'suspended') await sound.resume();
  return { stream, sound };
}
export async function dictate(field: string, before: string, write: (text: string) => void): Promise<void> {
  const l = language();
  if (!l || phase !== 'off') return;
  clearTimeout(idle);
  const mine: Take = (take = { id: ++takes, field, before, heard: nothing(), write });
  set('starting');
  try {
    const [m] = await Promise.all([openMic().then((m) => { if (take !== mine) { m.stream.getTracks().forEach((t) => t.stop()); void m.sound.close(); } else mic = m; return m; }), engine(l)]);
    if (take !== mine || mic !== m) return;
    send({ do: 'start', take: mine.id }); set('on');
  } catch (e) {
    if (take !== mine) return;
    fail(e instanceof DOMException && e.name === 'NotAllowedError' ? 'The microphone is blocked. Allow it for Oodai in the phone’s settings.' : e instanceof DOMException && e.name === 'NotFoundError' ? 'No microphone was found.' : e instanceof Error ? e.message : 'Dictation did not start.');
  }
}
/** Ends the recording; the last words still arrive. */
export function stopDictation(): void {
  if (phase === 'starting') { closeMic(); rest(); return; }
  if (phase !== 'on') return;
  closeMic(); send({ do: 'stop' }); set('finishing');
}
/** Ends at once and writes nothing more, for a field that was closed or changed. */
export function dropDictation(field: string): void {
  if (take?.field !== field) return;
  closeMic(); if (phase !== 'starting') send({ do: 'stop' }); rest();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) stopDictation(); });

export function useDictation(field: string, value: string, write: (text: string) => void) {
  const [, draw] = useState(0), waiting = useRef<string[]>([]), latest = useRef(write);
  latest.current = write;
  useEffect(() => { const f = () => draw((n) => n + 1); watchers.add(f); f(); return () => { watchers.delete(f); dropDictation(field); }; }, [field]);
  const mine = take?.field === field;
  // Filed, cleared or restored meanwhile: what is heard no longer belongs here.
  useEffect(() => { if (!mine) return; const left = drawn(waiting.current, value); if (left) waiting.current = left; else dropDictation(field); }, [value]);
  const start = () => { waiting.current = []; let now = value; void dictate(field, value, (t) => { if (t === now) return; now = t; waiting.current.push(t); latest.current(t); }); };
  const lang = language(), swap = saved.length > 1 && lang ? () => patchSettings({ speechLang: lang === 'en' ? 'ta' : 'en' }) : null;
  return { lang, phase: mine ? phase : ('off' as Phase), busy: !mine && phase !== 'off', start, swap };
}
