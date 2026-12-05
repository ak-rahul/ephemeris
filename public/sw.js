/*
 * Ephemeris service worker: keeps the app usable without a connection, and
 * shows pass alerts as system notifications.
 *
 * What it keeps, and how it answers:
 *  - /_next/static/*: the app's code, styles and fonts. Their names change
 *    whenever their content does, so a kept copy is always right: kept first.
 *  - /textures, /models, /data: the Earth imagery, spacecraft models and star
 *    catalogue. Named the same when they change, so the kept copy is
 *    answered at once and refreshed behind it.
 *  - the page and /api/*: the network first, for the newest catalog; the
 *    kept copy only when the network cannot be reached. Offline, satellites
 *    keep moving from the last elements downloaded, which stay good for
 *    days.
 * Only this origin's GET requests are handled; nothing else is touched.
 */

// v2: the Earth images became WebP; a new version drops the kept JPEGs.
const VERSION = 'v2';
const STATIC = `ephemeris-static-${VERSION}`;
const ASSETS = `ephemeris-assets-${VERSION}`;
const PAGES = `ephemeris-pages-${VERSION}`;
const CACHES = [STATIC, ASSETS, PAGES];
/** Builds come and go; keep the code of the last few, not of every one ever loaded. */
const STATIC_LIMIT = 400;

self.addEventListener('install', (event) => {
  // Keep the page itself from the start, so a first visit already works offline once its code is kept.
  event.waitUntil(
    caches
      .open(PAGES)
      .then((cache) => cache.add('/'))
      .catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((n) => n.startsWith('ephemeris-') && !CACHES.includes(n)).map((n) => caches.delete(n))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Range requests (media seeking) are answered by the network.
  if (request.headers.has('range')) return;

  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(keptFirst(request, STATIC));
  } else if (/^\/(textures|models|data)\//.test(url.pathname)) {
    event.respondWith(keptThenRefreshed(event, request, ASSETS));
  } else if (
    request.mode === 'navigate' ||
    url.pathname.startsWith('/api/') ||
    url.pathname === '/manifest.webmanifest' ||
    /^\/icon(-\d+\.png|\.svg)$/.test(url.pathname)
  ) {
    event.respondWith(networkFirst(request, request.mode === 'navigate'));
  }
});

/** Worth keeping: a complete, successful answer from this origin. */
function keepable(response) {
  return response && response.ok && response.status === 200 && response.type === 'basic';
}

async function keptFirst(request, name) {
  const cache = await caches.open(name);
  const kept = await cache.match(request);
  if (kept) return forWorker(request, kept);
  const response = await fetch(request);
  if (keepable(response)) {
    await cache.put(request, response.clone());
    trim(cache, STATIC_LIMIT);
  }
  return forWorker(request, response);
}

/**
 * A worker takes its address from the response that started it. Every
 * Turbopack worker starts from one shared bootstrap script and learns which
 * code to run from the #hash of its own address, so a response carrying an
 * address (one from the cache, or fetched here) would start the second
 * worker with the first one's hash, running the wrong code. A plain copy has
 * no address, and the worker keeps the one it was created with.
 */
async function forWorker(request, response) {
  if (request.destination !== 'worker' && request.destination !== 'sharedworker') return response;
  return new Response(await response.blob(), {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

async function keptThenRefreshed(event, request, name) {
  const cache = await caches.open(name);
  const kept = await cache.match(request);
  const fresh = fetch(request).then(async (response) => {
    if (keepable(response)) await cache.put(request, response.clone());
    return response;
  });
  if (kept) {
    event.waitUntil(fresh.catch(() => {}));
    return kept;
  }
  return fresh;
}

async function networkFirst(request, isPage) {
  const cache = await caches.open(PAGES);
  try {
    const response = await fetch(request);
    if (keepable(response)) await cache.put(isPage ? '/' : request, response.clone());
    return response;
  } catch (err) {
    // One page serves every address: ?sat=... is read by the app itself.
    const kept = await cache.match(isPage ? '/' : request);
    if (kept) return kept;
    throw err;
  }
}

/** Drop the oldest entries past `limit` (a cache lists them in the order they were put). */
async function trim(cache, limit) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - limit; i++) await cache.delete(keys[i]);
}

// A pass alert was tapped: bring the app forward on that satellite, or open it there.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const noradId = event.notification.data && event.notification.data.noradId;
  const target = new URL(noradId ? `/?sat=${noradId}` : '/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) {
        if (noradId) open.postMessage({ type: 'select', noradId });
        return open.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});
