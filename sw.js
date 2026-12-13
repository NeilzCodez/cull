// Offline support. Network first, so friends always get the newest build when online,
// with the cached copy as a fallback when the lake has no signal.
const VERSION = new URL(self.location).searchParams.get("v") || "dev";
const CACHE = `cull-${VERSION}`;
const FILES = [
  "./",
  "index.html",
  "css/style.css",
  "manifest.webmanifest",
  "js/main.js",
  "js/version.js",
  "js/modes/index.js",
  "js/modes/bass.js",
  "js/modes/catfish.js",
  "js/data/species.js",
  "js/data/cards.js",
  "js/data/anglers.js",
  "js/data/upgrades.js",
  "js/data/rules.js",
  "js/engine/rules.js",
  "js/engine/clock.js",
  "js/engine/livewell.js",
  "js/engine/save.js",
  "js/engine/fight.js",
  "js/engine/deck.js",
  "js/engine/conditions.js",
  "js/engine/fishing.js",
  "js/engine/audio.js",
  "js/engine/fieldsim.js",
  "js/engine/season.js",
  "js/engine/spread.js",
  "js/engine/lakemap.js",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("cull-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
