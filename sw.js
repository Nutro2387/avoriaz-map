/* global self, caches, clients */
const SHELL = {"version":"97e89ba9d066","files":["./",".nojekyll","assets/index-BP26TBSI.js","assets/index-C6RbOY2i.css","assets/map-CIDszGGr.js","assets/map-CwQtpXtO.css","assets/maplibre-gl-worker-Cz3vIE41.mjs","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","icons/icon.svg","manifest.webmanifest"]} || null;
const scope = self.registration.scope;
const shellPrefix = `avoriaz-shell:${scope}:`;
const shellCache = SHELL ? shellPrefix + SHELL.version : null;
const shellUrls = new Set(SHELL?.files.map((file) => new URL(file, scope).href));
const packsPath = new URL('packs/', scope).pathname;
const indexPath = new URL('index.html', scope).pathname;
const rootPath = new URL(scope).pathname;

async function tellPages(type) {
  const pages = await clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const page of pages) {
    if (page.url.startsWith(scope)) page.postMessage({ type });
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    if (SHELL) {
      const cache = await caches.open(shellCache);
      await cache.addAll([...shellUrls].map((url) => new Request(url, { cache: 'reload' })));
      // A deploy (or a stale CDN node) can hand us a page from another version than this sw.js.
      // Never install a page that needs scripts this shell does not hold: offline it would open blank.
      const page = await cache.match(scope);
      const html = page ? await page.text() : '';
      for (const [, path] of html.matchAll(/(?:src|href)="(?:\.\/)?(assets\/[^"?#]+)/g)) {
        if (!shellUrls.has(new URL(path, scope).href)) {
          await caches.delete(shellCache);
          throw new Error('Saved page does not match this version');
        }
      }
    }
    if (!self.registration.active) await self.skipWaiting();
    else if (SHELL) await tellPages('SHELL_WAITING').catch(() => {});
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    if (SHELL) {
      const names = await caches.keys();
      await Promise.allSettled(names
        .filter((name) => name.startsWith(shellPrefix) && name !== shellCache)
        .map((name) => caches.delete(name)));
    }
    // Later workers only reach activation after the older worker's pages have closed.
    await clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const port = event.ports[0];
  if (event.data?.type !== 'CHECK_SHELL' || !port) return;
  event.waitUntil((async () => {
    let cached = false;
    if (SHELL) {
      try {
        const cache = await caches.open(shellCache);
        const keys = new Set((await cache.keys()).map((request) => request.url));
        cached = [...shellUrls].every((url) => keys.has(url));
      } catch {
        // The page should know when the shell is unavailable.
      }
    }
    port.postMessage({ cached });
    port.close();
  })());
});

const MATCH = { ignoreSearch: true, ignoreVary: true };

// Cache-first. The saved page always matches the saved scripts of this same version, and a launch on
// the mountain never waits on a network that is dead or crawling while the phone still reports "online".
// New versions arrive through the waiting worker and apply on the next launch (updateReady).
async function navigate(request, url) {
  const cache = await caches.open(shellCache);
  const appPage = url.pathname === rootPath || url.pathname === indexPath;
  const saved = await cache.match(appPage ? scope : request, MATCH);
  if (saved) return saved;
  try {
    return await fetch(request);
  } catch {
    return await cache.match(scope, MATCH) ?? Response.error();
  }
}

async function shellAsset(request, url) {
  const cache = await caches.open(shellCache);
  return await cache.match(url, { ignoreVary: true }) ?? fetch(request);
}

async function networkWithFallback(request) {
  try {
    return await fetch(request);
  } catch {
    const cache = await caches.open(shellCache);
    return await cache.match(request, MATCH) ?? Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (!SHELL || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(scope)) return;
  // Leave manifest freshness, request streaming, and Ranges for packs to the page and browser.
  if (url.pathname.startsWith(packsPath)) return;

  if (request.mode === 'navigate' || url.pathname === rootPath || url.pathname === indexPath) {
    event.respondWith(navigate(request, url));
  } else {
    url.search = '';
    if (shellUrls.has(url.href)) event.respondWith(shellAsset(request, url.href));
    else event.respondWith(networkWithFallback(request));
  }
});
