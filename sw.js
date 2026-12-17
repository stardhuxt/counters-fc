// Counters FC: lets the installed app open fast and play offline (against the computer or two on one phone).
// Always tries the internet first, so players get every update straight away; the saved copy is only used offline.
const CACHE = 'cfc-v4';
const CORE = ["/", "/index.html", "/css/style.css", "/favicon.svg", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/js/account.js","/js/ai-worker.js","/js/ai.js","/js/audio.js","/js/avatars.js","/js/designs.js", "/js/help.js","/js/engine.js","/js/main.js","/js/names.js","/js/net.js","/js/penalty.js","/js/render.js","/js/vendor/supabase.js"];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()).catch(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // the game's own files: internet first, saved copy when offline
  if (url.origin === location.origin) {
    if (url.pathname.startsWith('/api/')) return;
    e.respondWith(
      fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('/index.html') : Response.error())))
    );
    return;
  }
  // fonts: use the saved copy, refresh it in the background
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(CACHE).then(c => c.match(req).then(hit => {
      const net = fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    })));
  }
  // everything else (accounts, online play) goes straight to the internet
});
