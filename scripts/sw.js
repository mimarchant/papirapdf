// The build injects version and paths. Only cache public, same-origin application files.
const prefix = "papira-offline-";
const cacheName = prefix + version;
const paths = new Set(files);
// On restart the worker can receive a fetch before any page sends a message.
let enabled;
async function checkCache() {
  enabled = !!(await caches.match("/", { cacheName }));
  return enabled;
}
async function prepare() {
  const cache = await caches.open(cacheName);
  // addAll is atomic. Never replace a working offline release with a partial one.
  await cache.addAll(
    files.map((path) => new Request(path, { cache: "reload" })),
  );
}
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      for (const name of names) {
        if (
          name.startsWith(prefix) &&
          (await caches.match("/", { cacheName: name }))
        ) {
          await prepare();
          break;
        }
      }
    })(),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((n) => n.startsWith(prefix) && n !== cacheName)
          .map((n) => caches.delete(n)),
      );
      await checkCache();
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("message", (event) => {
  const port = event.ports[0];
  if (!port || !["prepare", "status", "remove"].includes(event.data)) return;
  event.waitUntil(
    (async () => {
      try {
        if (event.data === "prepare") await prepare();
        if (event.data === "remove") await caches.delete(cacheName);
        const prepared = await checkCache();
        port.postMessage({ prepared });
      } catch {
        port.postMessage({ error: true });
      }
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (enabled === false || request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  let path = url.pathname;
  if (request.mode === "navigate") {
    path = path.replace(/index\.html$/, "");
    if (!path.endsWith("/")) path += "/";
  }
  if (!paths.has(path)) return;
  event.respondWith(
    (async () => {
      if (enabled === undefined && !(await checkCache())) return fetch(request);
      const cached = await caches.match(path, { cacheName }).catch(() => null);
      return cached || fetch(request);
    })(),
  );
});
