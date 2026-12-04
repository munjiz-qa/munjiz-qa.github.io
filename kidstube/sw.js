// كيدز تيوب: يحفظ واجهة التطبيق للعمل السريع، ويجلب المكتبة من الشبكة أولاً.
const V = 'kidstube-v3';
const CORE = ['./', 'index.html', 'app.js?v=3', 'assets/kidstube.css?v=3', 'assets/mark.svg', 'assets/icon-192.png', 'manifest.webmanifest', 'data/videos.json', 'data/channels.json', 'privacy.html', 'download.html', 'player.html'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('kidstube-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith('/kidstube/')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
