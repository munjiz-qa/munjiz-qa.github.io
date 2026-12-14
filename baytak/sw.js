// عامل الخدمة لـ«بيتك وعزبتك»: يفتح التطبيق بسرعة ودون إنترنت، ولا يخزّن أي بيانات من الخادم.
const CACHE = 'baytak-v2.0.0';
const SHELL = ['./', 'index.html', 'config.js', 'assets/app.css', 'assets/app.js', 'assets/icons.js', 'assets/demo.js', 'assets/hero.svg', 'fonts/readex-pro-arabic-wght-normal.woff2', 'fonts/readex-pro-latin-wght-normal.woff2', 'icons/icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('baytak-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // الشبكة أولاً لضمان أحدث نسخة، والمخزن عند انقطاع الإنترنت
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '#/';
  e.waitUntil(clients.matchAll({ type: 'window' }).then(ws => { for (const w of ws) { if (w.url.includes('/baytak/')) { w.focus(); return w.navigate ? w.navigate('./' + url) : null; } } return clients.openWindow('./' + url); }));
});
