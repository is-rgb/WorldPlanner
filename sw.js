// Change this version whenever the app shell or bundled assets change.
const version = "worldplanner-shell-6.0";
const files = [
  "index.html", "app.webmanifest", "app.js", "app.css",
  "catalog.js", "materials.js", "materials.css",
  "style.css", "dashboard.css", "map.css", "project.css", "recovery.css",
  "planner-data.js", "library.js", "dashboard.js", "map.js", "project.js", "recovery.js", "script.js",
  "assets/dm-sans.woff2", "assets/jersey.woff2", "assets/compass.png",
  "assets/icon-192.png", "assets/icon-512.png", "assets/meadow.png",
  "assets/lanterns.png", "assets/cherry.png", "assets/snow.png", "assets/castle.png"
];
const root = self.registration.scope;
const urls = new Set(files.map(path => new URL(path, root).href));
self.addEventListener("install", event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(files)));
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith("worldplanner-shell-") && key !== version) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  url.search = url.hash = "";
  const key = url.href === root ? root + "index.html" : url.href;
  if (!urls.has(key)) return;
  event.respondWith(caches.open(version).then(async cache =>
    (await cache.match(key)) || fetch(event.request)));
});
