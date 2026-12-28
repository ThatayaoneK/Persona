// Lets the website open without a connection. scripts/offline.mjs fills in the two values below after each export.
const VERSION = "__VERSION__";
const FILES = __FILES__;
const PREFIX = "persona-";

/** Stores a page under its own name, without any redirect a host adds, because browsers refuse to open those from a cache. */
async function store(cache, file) {
  const response = await fetch(encodeURI(file).replace("[", "%5B").replace("]", "%5D"), { cache: "reload" });
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  await cache.put(file, new Response(await response.blob(), { headers: response.headers }));
}
self.addEventListener("install", event => {
  event.waitUntil(caches.open(PREFIX + VERSION).then(cache => Promise.all(FILES.map(file => store(cache, file)))));
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    // The version before this one stays, for a tab that is still using it.
    const old = (await caches.keys()).filter(key => key.startsWith(PREFIX) && key !== PREFIX + VERSION);
    await Promise.all(old.slice(0, -1).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener("message", event => { if (event.data === "activate") void self.skipWaiting(); });

function pageFor(path) {
  const clean = path.replace(/\/$/, "");
  const wanted = clean === "" ? "/index.html" : clean.endsWith(".html") ? clean : `${clean}.html`;
  if (FILES.includes(wanted)) return wanted;
  // A file opened on its own, such as an icon.
  if (FILES.includes(clean)) return clean;
  return /^\/entry\/[^/]+$/.test(clean) ? "/entry/[id].html" : "/+not-found.html";
}
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  // Only the website's own files. Requests to the account never pass through a cache.
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  const page = event.request.mode === "navigate";
  event.respondWith((async () => {
    const name = page ? pageFor(decodeURIComponent(url.pathname)) : decodeURIComponent(url.pathname);
    const current = await caches.open(PREFIX + VERSION);
    return await current.match(name) ?? (page ? undefined : await caches.match(name)) ?? fetch(event.request);
  })());
});
