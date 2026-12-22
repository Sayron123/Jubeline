const CACHE = "jubeline-shell-v3";

self.addEventListener("install", (ev) => {
  ev.waitUntil(caches.open(CACHE).then((c) => c.add("/player")).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (ev) => {
  ev.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("jubeline-shell-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (ev) => {
  const req = ev.request;
  if (req.method !== "GET" || req.mode !== "navigate") return;
  const { pathname } = new URL(req.url);
  if (pathname.startsWith("/auth/")) return; // holds a sign-in code, so it must not open the player when offline
  const isHome = pathname === "/player";
  ev.respondWith(
    fetch(req)
      .then((res) => {
        if (isHome && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put("/player", copy));
        }
        return res;
      })
      .catch(() => (isHome ? caches.match("/player") : caches.match("/player").then((r) => r ?? Response.error()))),
  );
});
