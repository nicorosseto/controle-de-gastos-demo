const cachePrefix = "controle-de-gastos-portfolio-offline-";
const cacheName = cachePrefix + "v2";
const offlinePage = new URL("offline.html", self.registration.scope).href;
const appRoot = new URL(self.registration.scope).pathname;
const appNavigation = (pathname) => pathname === appRoot || pathname === appRoot + "index.html";

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.add(new Request(offlinePage, { cache: "reload", credentials: "omit" }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(cachePrefix) && name !== cacheName)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !appNavigation(url.pathname)) return;
  // Only the public offline notice is cached. Every app navigation is online-first.
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(offlinePage)) || Response.error();
  }));
});
