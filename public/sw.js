// Minimal service worker: makes the app installable and opens the shell offline.
// API calls and YouTube are never cached here.
const CACHE = "jubeline-shell-v2";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.add("/")).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.mode !== "navigate") return;
  // Only the player page is kept for offline use. /remote needs the network anyway.
  const isHome = new URL(req.url).pathname === "/";
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (isHome && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put("/", copy));
        }
        return res;
      })
      .catch(() => (isHome ? caches.match("/") : caches.match("/").then((r) => r ?? Response.error()))),
  );
});
