// =============================================================================
// Name:             service-worker.js
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Offline support. On install, stores every file the app
//                   needs to start (the build fills in PRECACHE and CACHE).
//                   Afterwards:
//                     - pages: network first, so updates arrive; the stored
//                       index.html when offline
//                     - chromatarium.config.json: network first, the last
//                       copy when offline
//                     - /api/*: never stored (the portable server's live API)
//                     - everything else from this site: stored copy first,
//                       fetched and stored on first use (extra font subsets)
//                   A new version takes over once every tab of the old one
//                   is closed, so a running page never mixes versions.
// Requirements:     A browser with service workers (secure context)
// Associated Files: ../vite.config.ts (pwaPlugin fills this in),
//                   ../src/pwa/register.ts, ../public/manifest.webmanifest
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

/** Files stored at install, relative to this script (filled in by the build). */
const PRECACHE = /* @precache */ [];
/** This version's cache; the name changes whenever any stored file changes. */
const CACHE = /* @cache */ 'chromatarium-dev';
/** Every cache this app has ever made starts with this. */
const PREFIX = 'chromatarium-';
/** The settings file, which a host may edit at any time. */
const CONFIG_FILE = 'chromatarium.config.json';

/** A URL relative to this worker's folder (the app may live in a subpath). */
const here = (path) => new URL(path, self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE.map(here))));
});

self.addEventListener('activate', (event) => {
  // Remove older versions' caches, then serve every open page from this one.
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) {
    return; // the browser handles it normally
  }
  const path = url.href.slice(self.registration.scope.length).split(/[?#]/)[0];
  if (path.startsWith('api/')) {
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, here('index.html')));
  } else if (path === CONFIG_FILE) {
    event.respondWith(networkFirst(request, request.url));
  } else {
    event.respondWith(cacheFirst(request));
  }
});

/** Tries the network (storing a good answer); falls back to the stored copy. */
async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok && request.mode !== 'navigate') {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const stored = await cache.match(fallbackUrl, { ignoreSearch: true, ignoreVary: true });
    if (stored) {
      return stored;
    }
    throw error;
  }
}

/**
 * Answers from the cache; on a miss, fetches and stores a good answer.
 * ignoreVary: some servers send `Vary: Origin`, and module scripts carry an
 * Origin header that the install-time requests didn't, which would
 * otherwise make every stored script miss.
 */
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const stored = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
  if (stored) {
    return stored;
  }
  const response = await fetch(request);
  if (response.ok && response.type === 'basic') {
    await cache.put(request, response.clone());
  }
  return response;
}
