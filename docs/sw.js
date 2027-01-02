/* Gijón al día · service worker mínimo para poder instalarla como app.
   Regla de la casa: los datos jamás se sirven de caché. Solo se guarda
   la cáscara (iconos y manifiesto); la página y las APIs van siempre
   a la red, para que «en directo» siga siendo en directo. */
const CACHE = 'gijon-al-dia-cascara-v1';
const CASCARA = ['/site.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CASCARA)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  /* Datos y página: siempre red, sin caché. Si no hay red, que falle
     en vez de enseñar datos viejos como si fueran en directo. */
  if (url.pathname.startsWith('/api/') || e.request.mode === 'navigate' || url.pathname === '/' || url.pathname.endsWith('.html') || url.pathname.endsWith('.js')) {
    e.respondWith(fetch(e.request));
    return;
  }
  /* Cáscara (iconos, manifiesto, audios): caché primero, red detrás. */
  e.respondWith(
    caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok) {
        const copia = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copia));
      }
      return res;
    }))
  );
});
