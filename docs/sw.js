// قوسر — offline cache.
// Network first: when online you always get the newest version (and the cache
// is refreshed); when offline the cached copy is used. Bump VERSION when the
// file list changes.
const VERSION = 'qawsar-v69';
const FILES = [
  './', './index.html', './en/', './en/index.html', './icon.svg', './play/i18n/bows-en.js',
  './play/', './play/index.html', './play/style.css', './play/game.js', './play/physics.js',
  './play/animals.js', './play/update.js', './play/duel.js', './play/audio.js', './play/lessons.js', './play/ar.js', './play/profile.js',
  './play/certificate.js', './play/challenge.js', './play/arenas.js', './play/venues.js', './play/effects.js', './play/arworld.js', './play/archer.js', './play/trainer.js', './play/trainerui.js', './play/sensors.js', './play/daily.js', './play/i18n/i18n.js', './play/speech.js', './play/sounds/tasmiya-man.mp3', './play/sounds/tasmiya-woman.mp3', './play/sounds/tasmiya-elder.mp3', './play/sounds/tasmiya-oldwoman.mp3', './play/sounds/tasmiya-boy.mp3', './play/sounds/tasmiya-girl.mp3', './play/lab.js', './play/labui.js', './play/scorebook.js', './play/scorebookui.js', './play/i18n/en-tools.js', './play/i18n/en.js', './play/i18n/en-ui.js', './play/i18n/en-lessons.js', './guide/', './en/guide/', './build/', './en/build/',
  './play/icon.svg', './play/icon-180.png', './play/icon-192.png', './play/manifest.webmanifest', './play/vendor/three.module.min.js',
];
self.addEventListener('install', (e) => {
  // cache: 'reload' skips the HTTP cache so a fresh copy is stored
  e.waitUntil(caches.open(VERSION)
    .then((c) => Promise.all(FILES.map((f) => fetch(new Request(f, { cache: 'reload' })).then((r) => r.ok && c.put(f, r)).catch(() => {}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./play/index.html')))
  );
});
