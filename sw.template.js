/* Offline support. The build fills in the version and the file list. */
const CACHE = 'oodai-__HASH__';
const FILES = __FILES__;
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('oodai-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', (e) => { if (e.data === 'activate') self.skipWaiting(); });

/* My day alerts from the owner's helper. The message only says which alert it is. */
const SAY = { morning: ['Plan your day', 'Choose what gets your hours before others do.', 'day/plan'], evening: ['Close your day', 'Decide what is left, then go home with a clear head.', 'day/close'], test: ['Alerts work', 'Oodai can reach you when it is closed.', ''] };
const keep = (mode, use) => new Promise((ok, no) => {
  const q = indexedDB.open('oodai');
  q.onupgradeneeded = () => q.transaction.abort(); // never create the planner's database from here
  q.onerror = () => no(q.error);
  q.onsuccess = () => { const tx = q.result.transaction('keep', mode), r = use(tx.objectStore('keep')); tx.oncomplete = () => { q.result.close(); ok(r.result); }; tx.onabort = () => { q.result.close(); no(tx.error); }; };
});
self.addEventListener('push', (e) => e.waitUntil((async () => {
  let what = 'morning'; try { what = e.data.json().what; } catch { /* shown as the morning alert */ }
  const [title, body, open] = SAY[what] ?? SAY.morning;
  await self.registration.showNotification(title, { body, tag: 'my-day', renotify: true, requireInteraction: !!open, icon: 'icons/stream-192.png', badge: 'icons/stream-badge-96.png', data: { open }, actions: open ? [{ action: '5', title: 'Snooze 5 min' }, { action: '20', title: 'Snooze 20 min' }] : [] });
})()));
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const minutes = Number(e.action), { open } = e.notification.data ?? {};
  e.waitUntil((async () => {
    if (minutes) {
      let until = Date.now() + minutes * 60000;
      try {
        const h = await keep('readonly', (s) => s.get('helper'));
        const r = await fetch(`${h.url}/snooze`, { method: 'POST', body: JSON.stringify({ minutes }), headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${h.id}.${h.key}` } });
        if (r.ok) until = (await r.json()).until;
      } catch { /* the helper repeats the alert by itself after 20 minutes */ }
      await keep('readwrite', (s) => s.put(until, 'snoozed')).catch(() => undefined);
      return;
    }
    const [app] = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => c.url.startsWith(self.registration.scope));
    if (!app) { await self.clients.openWindow(open ? `./#/${open}` : './'); return; }
    await app.focus(); if (open) app.postMessage({ open });
  })());
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true, ignoreVary: true });
    return hit ?? fetch(e.request);
  })());
});
