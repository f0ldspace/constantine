// The service worker. tools/build_web.py stamps the three placeholders below:
// the list of shell files, a hash of them, and a hash of the Scripture data.
// The shell is cached when the worker installs; a chapter (a book file) is
// cached the first time it is read, so everything opened once works offline.
//
// A new version installs beside the one in use and waits. The page then offers
// "Updated: reload" (app/pwa.js), and the reader's tap sends SKIP_WAITING,
// so the app never changes under an open page and never stays stale either.
const SHELL = "__SHELL__";
const SHELL_CACHE = "bible-shell-__VERSION__";
const DATA_CACHE = "bible-data-__DATA__";
const FONT_CACHE = "bible-fonts-1";
const KEEP = [SHELL_CACHE, DATA_CACHE, FONT_CACHE];
const ROOT = new URL("./", self.location.href).pathname;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: "reload" }))))
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

// The first worker takes the open page at once, so the chapter being read is
// kept; a later one gets here only after the reader's tap or a fresh start.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("bible-") && !KEEP.includes(key)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

async function cacheFirst(cacheName, request) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.status === 200) cache.put(request, response.clone());
  return response;
}

// A shell file comes from the cache, the app's own page among them, so it
// opens with no network at all. Anything else of ours goes to the network.
async function shell(request) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  try {
    return await fetch(request);
  } catch (error) {
    // Offline, any other address of ours leads to the app (the address keeps its #).
    if (request.mode === "navigate") return Response.redirect(ROOT, 302);
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    // The host's own paths (Cloudflare's /cdn-cgi/) are never ours to answer.
    if (!url.pathname.startsWith(ROOT) || url.pathname.startsWith("/cdn-cgi/")) return;
    if (url.pathname.startsWith(ROOT + "data/")) event.respondWith(cacheFirst(DATA_CACHE, request));
    else event.respondWith(shell(request));
  } else if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    // The Noto faces for the other scripts, kept so those translations read offline.
    event.respondWith(cacheFirst(FONT_CACHE, request));
  }
  // Every other origin (the analytics beacon among them) is left to the browser:
  // not answered here, not cached.
});
