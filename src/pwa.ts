import { useEffect, useState } from 'preact/hooks';
import { flush } from './data/store';

/** Installing, updating and storage protection. */
interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
let offer: InstallEvent | null = null, waiting: ServiceWorker | null = null;
const listeners = new Set<() => void>(), tell = () => listeners.forEach((f) => f());

export function startPwa(): void {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as InstallEvent; tell(); });
  addEventListener('appinstalled', () => { offer = null; tell(); });
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const hadOne = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadOne && !reloading) { reloading = true; void flush().then(() => location.reload()); } });
  void navigator.serviceWorker.register('./sw.js').then((reg) => {
    const found = () => { if (reg.waiting && navigator.serviceWorker.controller) { waiting = reg.waiting; tell(); } };
    found();
    reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', found));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => undefined); });
  }).catch(() => undefined);
}
export const isInstalled = (): boolean => matchMedia('(display-mode: standalone)').matches;
export const install = async (): Promise<void> => { const e = offer; if (!e) return; await e.prompt(); await e.userChoice; offer = null; tell(); };
export const applyUpdate = async (): Promise<void> => { await flush(); waiting?.postMessage('activate'); };
export function usePwa(): { canInstall: boolean; update: boolean } {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set((n) => n + 1); listeners.add(f); f(); return () => { listeners.delete(f); }; }, []);
  return { canInstall: offer !== null, update: waiting !== null };
}
export const storageSafe = async (): Promise<boolean> => (await navigator.storage?.persisted?.()) ?? false;
export const protectStorage = async (): Promise<boolean> => (await navigator.storage?.persist?.()) ?? false;
