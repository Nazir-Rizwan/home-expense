/**
 * Service worker: makes the app OPEN without internet.
 *
 * (Your DATA works offline because of IndexedDB, see src/offline/db.ts.
 *  This file only makes sure the pages, JavaScript and CSS are available.)
 *
 * Strategy:
 *  - Pages (HTML):        network first, fall back to the saved copy when offline
 *  - /_next/static/*:     cache first (these files never change, their names contain a hash)
 *  - /api/*:              never cached (always live)
 *  - other files (icons): use the saved copy, refresh it in the background
 *
 * When you change this file, bump CACHE_VERSION so old caches are removed.
 */
const CACHE_VERSION = "v2";
const CACHE = `home-ledger-${CACHE_VERSION}`;

// Every page of the app. They are downloaded when the service worker installs,
// so even pages you have not opened yet work offline.
const PAGES = ["/", "/transactions", "/udhar", "/committee", "/monthly", "/investments", "/people", "/settings", "/login"];

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith("home-ledger-") && n !== CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

// The app sends "refresh" each time it opens online, so that after a new
// deploy every saved page (not only the ones you visit) gets the new version.
self.addEventListener("message", (event) => {
  if (event.data === "refresh") event.waitUntil(precache());
});

/** Download all pages and the JS/CSS files they need. */
async function precache() {
  const cache = await caches.open(CACHE);
  const assets = new Set(["/manifest.webmanifest", "/icon-192.png", "/icon-512.png"]);
  await Promise.all(
    PAGES.map(async (page) => {
      try {
        const response = await fetch(page, { cache: "no-store" });
        if (!response.ok) return;
        await cache.put(page, response.clone());
        const html = await response.text();
        for (const match of html.matchAll(/\/_next\/static\/[^"'\s\\)]+/g)) assets.add(match[0]);
      } catch {
        // offline during install: pages are cached later as you visit them
      }
    }),
  );
  await Promise.all(
    [...assets].map((url) =>
      cache.add(url).catch(() => {
        /* ignore a single missing file */
      }),
    ),
  );
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Next.js in-app navigation data. When offline, fail fast so Next.js
  // falls back to a normal page load, which is answered from the cache below.
  if (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) {
    event.respondWith(fetch(request).catch(() => Response.error()));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request, url));
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request));
});

async function networkFirstPage(request, url) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok && response.type === "basic") await cache.put(url.pathname, response.clone());
    return response;
  } catch {
    return (await cache.match(url.pathname)) || (await cache.match("/")) || Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached || Response.error());
  return cached || network;
}
