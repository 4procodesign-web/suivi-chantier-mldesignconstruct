/* ML Plans — fonctionnement hors ligne (une fois installée sur le téléphone).
   Stratégie : réseau d'abord (pour avoir la dernière version), sinon la copie gardée.
   Changer VERSION à chaque mise en ligne. */
const VERSION = 'mlplans-1.2';
const FICHIERS = [
  './', './index.html', './manifest.webmanifest', './css/style.css',
  './js/outils.js', './js/modele.js', './js/dessin.js', './js/plan2d.js', './js/dxf.js',
  './js/dictee.js', './js/croquis.js', './lib/three-ml.js', './js/maquette.js', './js/vue3d.js',
  './js/export3d.js', './js/app.js',
  './icones/icon-192.png', './icones/icon-512.png', './icones/apple-touch-icon.png', './icones/favicon.png'
];

self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys()
    .then(cles => Promise.all(cles.filter(k => k.startsWith('mlplans-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  ev.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then(rep => {
        if (rep.ok) { const copie = rep.clone(); caches.open(VERSION).then(c => c.put(req, copie)); }
        return rep;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
