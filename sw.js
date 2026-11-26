// Offline-first service worker. Bump VERSION to ship an update.
const VERSION = 'life360-v4';
const SHELL = ['./', 'app.css', 'app.js', 'apple-touch-icon.png', 'core-actions.js', 'core-data.js', 'core-engine.js', 'core-i18n.js', 'core-parser.js', 'core-store.js', 'core-strings.js', 'core-sync.js', 'core-util.js', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'index.html', 'manifest.json', 'ui-appearance.js', 'ui-calendar.js', 'ui-charts.js', 'ui-ctx.js', 'ui-dom.js', 'ui-life.js', 'ui-money.js', 'ui-quickadd.js', 'ui-settings.js', 'ui-sheets.js', 'ui-syncui.js', 'ui-today.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  // stale-while-revalidate: instant offline start, silently refreshed in the background
  e.respondWith(caches.open(VERSION).then(async c => { const hit = await c.match(r, { ignoreSearch: true }); const net = fetch(r, { cache: 'no-cache' }).then(res => { if (res.ok) c.put(r, res.clone()); return res; }).catch(() => hit); return hit || net; }));
});
