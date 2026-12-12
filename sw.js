const C = 'tuitly-pro-v29-11';
const PRECACHE = ['./', 'index.html', 'app.js', 'js/utils.js', 'js/bn.js', 'js/bd-locations.js', 'js/schedule-utils.js', 'js/v18-features.js', 'js/i18n.js', 'js/v19-features.js', 'js/v20-pro.js', 'js/notifications.js', 'js/chat-pro.js', 'js/ui-pro.js', 'js/chat-head.js', 'js/native-bridge.js', 'privacy.html', 'config.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(PRECACHE)));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== C).map(k => caches.delete(k))))
      .then(() => clients.claim())
  );
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(r => { if (r.ok) { const x = r.clone(); caches.open(C).then(c => c.put(e.request, x)); } return r; })
      .catch(async () => (await caches.match(e.request)) || (e.request.mode === 'navigate' ? await caches.match('index.html') : undefined) || (await caches.match(e.request, { ignoreSearch: true })) || Response.error())
  );
});
self.addEventListener('push', e => {
  let d = { title: 'Tuitly', body: 'You have a new update', url: './', tag: 'tuitly-general' };
  try { if (e.data) d = { ...d, ...e.data.json() }; } catch (_) { if (e.data) d.body = e.data.text(); }
  e.waitUntil(self.registration.showNotification(d.title, {
    body: d.body,
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: d.tag || 'tuitly-general',
    renotify: true,
    vibrate: [140, 70, 140],
    actions: [{ action: 'open', title: 'Open' }],
    data: { url: d.url || './' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = e.notification.data?.url || './';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async list => {
    for (const c of list) {
      if ('focus' in c) {
        if ('navigate' in c && target && target !== './') {
          try { await c.navigate(target); } catch (_) {}
        }
        return c.focus();
      }
    }
    return clients.openWindow(target);
  }));
});
