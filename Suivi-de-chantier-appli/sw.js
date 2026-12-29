const V = 'chantier-v4-1';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './logo.png', './lib/jspdf.umd.min.js', './lib/jspdf.plugin.autotable.min.js'];

// À l'installation : copie hors ligne en contournant le cache du navigateur (GitHub Pages le garde 10 min).
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('chantier-') && x !== V).map(x => caches.delete(x)))));
  self.clients.claim();
});

// Réseau d'abord, toujours revalidé auprès de GitHub (« no-cache ») pour recevoir aussitôt les mises à jour ;
// copie hors ligne si pas de réseau.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
