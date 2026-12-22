/* YoBeat service worker: the app shell is cached on first visit, so it opens and plays offline. */
const CACHE = "yobeat-ef51e616cd";
const SHELL = ["./", "index.html", "app.js", "css/tokens.css", "css/base.css", "css/stage.css", "css/studio.css", "vendor/lame.min.js", "rec-worklet.js", "tick-worker.js", "css/console.css", "css/learn.css", "css/look.css", "css/shell.css",
  "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/favicon.svg"].concat(["A0"].concat([1,2,3,4,5,6,7].flatMap(o => ["C","Ds","Fs","A"].map(n => n + o)), ["C8"]).map(n => "samples/piano/" + n + ".mp3")).concat(["kick-01","snare-01","snare-02","hihat-closed","hihat-open","ride-01","tom-01","tom-02","tom-03","crash-01"].map(n => "samples/drums/" + n + ".mp3")).concat(Array.from({ length: 33 }, (_, i) => i + 40).map(m => "samples/guitar/" + ["C","Cs","D","Ds","E","F","Fs","G","Gs","A","As","B"][m % 12] + (Math.floor(m / 12) - 1) + ".mp3"));

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k.startsWith("yobeat-")).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Google Fonts: serve from cache, refresh in the background.
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(caches.open(CACHE + "-fonts").then(c => c.match(req).then(hit => {
      const net = fetch(req).then(r => { if (r.ok || r.type === "opaque") c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    })));
    return;
  }
  if (url.origin !== location.origin) return;
  // Pages: network first so updates show up, cache as the offline fallback.
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put("index.html", copy)); return r; })
      .catch(() => caches.match("index.html")));
    return;
  }
  // Everything else: cache first.
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return r; })));
});
