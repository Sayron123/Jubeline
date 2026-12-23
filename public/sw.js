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

// The voice engine is saved by the Download button in Settings, so that it works offline. An update moves it to
// a new path, and the new files join the download here.
async function voiceEngine(req) {
  const saved = await caches.match(req);
  if (saved) return saved;
  const res = await fetch(req);
  const download = (await caches.keys()).find((k) => k.startsWith("jubeline-kokoro-"));
  if (download && res.ok) {
    const copy = res.clone();
    caches.open(download).then((c) => c.put(req, copy)).catch(() => {});
  }
  return res;
}

self.addEventListener("fetch", (ev) => {
  const req = ev.request;
  if (req.method !== "GET") return;
  const { origin, pathname } = new URL(req.url);
  if (origin === self.location.origin && pathname.startsWith("/vendor/kokoro/")) return ev.respondWith(voiceEngine(req));
  if (req.mode !== "navigate") return;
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
