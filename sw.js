// Offline support when hosted on its own site. Change V whenever app files change.
const V = 'untai-3', AUDIO = 'untai-audio-1';
const SHELL = ['./', 'style.css', 'lang.js', 'data.js', 'app.js', 'audio/index.js', 'fonts/amiri-quran.woff2', 'fonts/baloo2.woff2', 'manifest.webmanifest', 'icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x !== AUDIO).map(x => caches.delete(x)))).then(() => self.clients.claim())));
const audio = async req => { const c = await caches.open(AUDIO); let r = await c.match(req.url);
  if (!r) { r = await fetch(req); if (r.status === 200) await c.put(req.url, r.clone()); } return r; };
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.endsWith('.mp3')) return e.respondWith(audio(e.request));
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(V).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request))); });
