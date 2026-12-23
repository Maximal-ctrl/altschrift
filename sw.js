// Service Worker: App offline nutzbar machen (App-Dateien + Modelle + Bibliotheken cachen)
const CACHE = 'altschrift-ki-v16';
const CORE = [
  './', 'index.html', 'css/style.css', 'manifest.webmanifest', 'icons/icon.svg',
  'js/app.js', 'js/preprocess.js', 'js/htr.js', 'js/ctc.js', 'js/learn.js', 'js/db.js', 'js/tess.js', 'js/claude.js',
  'js/modernize.js', 'js/kalender.js', 'js/glossar.js', 'js/blla.js', 'models/blla.onnx', 'js/charlm.js', 'js/alphabet.js', 'js/about.js',
  'models/head.json', 'models/encoder.onnx', 'models/lexicon.json', 'models/anchor.json', 'models/charlm.json',
  'fonts/Ottilie-Kurrent.ttf', 'fonts/VolkRedis.ttf', 'fonts/UnifrakturMaguntia.ttf', 'models/tess/deu_latf.traineddata.gz',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.hostname === 'api.anthropic.com') return;
  const cdn = /cdn\.jsdelivr\.net|esm\.sh/.test(url.hostname);
  if (url.origin === location.origin && !/\.(onnx|ttf)$/.test(url.pathname)) {
    // Netzwerk zuerst (Updates), Cache als Rückfall
    e.respondWith(fetch(e.request).then(r => { const cl = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cl)); return r; }).catch(() => caches.match(e.request)));
  } else if (cdn || url.origin === location.origin) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
      if (r.ok) { const cl = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cl)); }
      return r;
    })));
  }
});
