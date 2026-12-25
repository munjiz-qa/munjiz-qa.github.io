// انتقل التطبيق إلى /kidstube/؛ يزيل هذا الملف التخزين القديم.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('nujaima-')).map(x => caches.delete(x)))).then(() => self.registration.unregister())));
