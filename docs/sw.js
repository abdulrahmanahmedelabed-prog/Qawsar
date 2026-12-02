// قوسر — offline cache. Bump VERSION whenever any cached file changes.
const VERSION = 'qawsar-v5';
const FILES = [
  './', './index.html', './icon.svg',
  './play/', './play/index.html', './play/style.css', './play/game.js', './play/physics.js', './play/animals.js', './play/audio.js', './play/lessons.js', './play/ar.js', './play/profile.js', './play/certificate.js', './play/challenge.js', './play/arenas.js',
  './play/icon.svg', './play/manifest.webmanifest',
  './play/vendor/three.module.min.js',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// cache-first: the whole app works with no network after the first visit
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok && new URL(e.request.url).origin === location.origin) {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
      }
      return res;
    }))
  );
});
