/* Офлайн-режим: интерфейс кэшируется сразу, библиотеки из vendor/ — при первом использовании.
   При обновлении приложения поменяйте VERSION, чтобы телефоны подтянули новую версию интерфейса. */
const VERSION = 'v31';
const SHELL = `shell-${VERSION}`;
const HEAVY = 'model-v1'; // модель и движок меняются редко — отдельный кэш, не сбрасывается при обновлении интерфейса
const SHELL_FILES = ['./', './index.html', './food-db.js', './sync.js', './social.js', './kitchen.js', './menu.js', './exercise-media.js', './training.js', './inbox.js', './ingredients.js', './recipes-db.js', './vendor/supabase.js', './manifest.webmanifest', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== HEAVY).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/m-img/')) return;   // фото рецептов 1000.menu — обычным кэшем браузера, не в офлайн-кэш
  const heavy = url.pathname.includes('/models/') || url.pathname.includes('/vendor/');
  if (heavy) {
    // кэш в первую очередь: модель не скачивается повторно
    e.respondWith(caches.open(HEAVY).then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) c.put(e.request, res.clone());
      return res;
    }));
  } else {
    // интерфейс: сначала сеть (чтобы получать обновления), без сети — из кэша
    e.respondWith(fetch(e.request).then(res => {
      if (res.ok){ const copy = res.clone(); caches.open(SHELL).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))));
  }
});

/* ---------- уведомления ---------- */
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch (_) { m = {body: e.data && e.data.text()}; }
  e.waitUntil(self.registration.showNotification(m.title || 'Мой план', {
    body: m.body || '',
    tag: m.tag || 'plan',            // одинаковые уведомления заменяют друг друга, а не копятся
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    data: {url: m.url || './'}
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil(clients.matchAll({type: 'window', includeUncontrolled: true}).then(list => {
    for (const c of list) if (c.url.startsWith(self.registration.scope) && 'focus' in c){ c.postMessage({type: 'open', url}); return c.focus(); }
    return clients.openWindow(url);
  }));
});
