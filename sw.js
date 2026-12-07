/* Офлайн-режим: интерфейс кэшируется сразу, библиотеки из vendor/ — при первом использовании.
   При обновлении приложения поменяйте VERSION, чтобы телефоны подтянули новую версию интерфейса. */
const VERSION = 'v34';
const SHELL = `shell-${VERSION}`;
const HEAVY = 'model-v1'; // модель и движок меняются редко — отдельный кэш, не сбрасывается при обновлении интерфейса
const DATA = 'data-v1';   // снимок рецептов: показываем сохранённый сразу, свежий подтягиваем в фоне
const SHELL_FILES = ['./', './index.html', './food-db.js', './sync.js', './social.js', './kitchen.js', './menu.js', './exercise-media.js', './training.js', './inbox.js', './ingredients.js', './recipes-db.js', './vendor/supabase.js', './manifest.webmanifest', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  // cache: 'reload' — берём файлы новой версии с сервера, а не из кэша браузера
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== HEAVY && k !== DATA).map(k => caches.delete(k))))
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
  } else if (url.pathname.endsWith('/menu-top.json')) {
    e.respondWith(caches.open(DATA).then(async c => {
      const hit = await c.match(e.request);
      const fresh = fetch(e.request).then(res => { if (res.ok) c.put(e.request, res.clone()); return res; });
      if (hit){ e.waitUntil(fresh.catch(() => {})); return hit; }
      return fresh;
    }));
  } else {
    // интерфейс этой версии уже лежит в кэше — открываем сразу, не дожидаясь сети (в России GitHub бывает медленным).
    // Новая версия приходит с новым sw.js: он заново скачивает все файлы, и приложение перезагружается.
    const nav = e.request.mode === 'navigate';
    if (!nav && url.search) return;   // проверка версии (sw.js?v=…) и прочие запросы с параметрами — напрямую, без кэша
    e.respondWith(caches.open(SHELL).then(async c => {
      const hit = await c.match(nav ? './' : e.request, nav ? {ignoreSearch: true} : undefined);
      if (hit) return hit;
      const net = fetch(e.request).then(res => { if (res.ok && !nav) c.put(e.request, res.clone()); return res; });
      // остальное (иконки, справочники) — из сети, но не дольше 6 секунд, если есть сохранённая копия
      const old = await caches.match(e.request);
      if (!old) return net.catch(() => caches.match('./index.html'));
      return Promise.race([net.catch(() => old), new Promise(r => setTimeout(() => r(old), 6000))]);
    }));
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
