importScripts('./materials.js');

// Increment the revision when changing files in the precached app shell.
const prefix = 'midi-paint-' + self.registration.scope;
const cacheName = prefix + 'v12';
const shell = [
  './index.html', './style.css', './manifest.webmanifest', './pwa.js',
  './materials.js', './worlds.js', './forest.js', './chords.js', './note-colors.js', './performance.js', './texture-motion.js',
  './texture-shaders.js', './dimension-shader.js', './world-shader.js',
  './pipes-shader.js', './wormhole-shader.js', './assets/studio-dust.js',
  './tidal/engine.js', './tidal/renderer.js', './tidal/shaders.js', './tidal/tidal.wasm',
  './tidal/cortex.js', './tidal/cortex.jpg',
  './tidal/pulse.js', './tidal/pulse.jpg', './tidal/pulse-portrait.jpg',
  './tidal/still.jpg', './tidal/portrait.jpg',
  './vendor/ogl.js', './vendor/gsap.min.js',
  './assets/icons/midi-paint-180.png', './assets/icons/midi-paint-192.png',
  './assets/icons/midi-paint-512.png',
];
const thumbnails = materials.map(({ id }) => './assets/' + id + '.jpg');

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(shell);
    for (let i = 0; i < thumbnails.length; i += 24) {
      await cache.addAll(thumbnails.slice(i, i + 24));
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;

  const url = new URL(request.url);
  const root = new URL(self.registration.scope);
  if (request.mode === 'navigate' &&
      (url.pathname === root.pathname || url.pathname === root.pathname + 'index.html')) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      return await cache.match('./index.html') ?? fetch(request);
    })());
  } else if (request.mode !== 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && url.pathname.startsWith(root.pathname + 'assets/')) {
        try {
          await cache.put(request, response.clone());
        } catch {
          // A cache write failure should not prevent the asset from loading.
        }
      }
      return response;
    })());
  }
});
