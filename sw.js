/* global self, caches, clients */
const SHELL = {"version":"3b3b9e188c92","files":["./","assets/contour-worker-DdgZpiud.js","assets/index-C_4pR8OW.js","assets/index-DGN87dr6.css","assets/map-CwQtpXtO.css","assets/map-DSEjQiDX.js","assets/maplibre-gl-worker-Cz3vIE41.mjs","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","icons/icon.svg","manifest.webmanifest"],"sha256":{"assets/contour-worker-DdgZpiud.js":"ZcbOS5nTkiCB0+waYAImJU2sqFTZ8AUMeL7+6DRoufw=","assets/index-C_4pR8OW.js":"LEs/2UTRDJ01sD9PUxb+ADK45tah4JTxwyuptQnkKMM=","assets/index-DGN87dr6.css":"EkHasShvmH8rkgrVHt9cYZLeb1zHhw3GMJGc7wRxLYI=","assets/map-CwQtpXtO.css":"Kbh+InL9weBGEPgZZ6+sG4NHJw/dB6S8KuUjErNPGik=","assets/map-DSEjQiDX.js":"Z107eZzmBbpY8yxYAha1NQznc2ZX4JFnKaDtMmTCoM8=","assets/maplibre-gl-worker-Cz3vIE41.mjs":"FFMa/tDZFu4RrjPWviVaDtgV5wX0IVz3v3QshxKQ+FA=","icons/apple-touch-icon.png":"GgvAyeTP+z2nqjpsT1BtHj+ZWMOsNLC6itn4Xo2+HPY=","icons/icon-192.png":"CvRkHTYEVYB90a8rwrybjZSDQpBV3FReGTANmVqn8KM=","icons/icon-512.png":"Qup1xlnz+vkcXjcY0f3vm4rTNSruzMHZfbj4yonhY1A=","icons/icon-maskable-512.png":"3y8sCO/Nz9pPV5/f6E8TpUWBTWPelZVbbFwKgt6dmJs=","icons/icon.svg":"lo07nu/kiN2yMjev94NR3eL2yBCxnu+Db/i1fiT3RWA=","./":"zizAPcpKkc+bJVkZ6OVYiOuutQF0/IhFMMLI9z7FIKc=","manifest.webmanifest":"RUhQ4vuJ4eq2B/ZwUU2JyJgGgn73KfNKllx0p5XL7ss="}} || null;
const scope = self.registration.scope;
const shellPrefix = `avoriaz-shell:${scope}:`;
const shellCache = SHELL ? shellPrefix + SHELL.version : null;
const shellUrls = new Map(SHELL?.files.map((file) => [new URL(file, scope).href, SHELL.sha256[file]]));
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
      await cache.addAll([...shellUrls.keys()].map((url) => new Request(url, { cache: 'reload' })));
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

// Storage pressure can evict individual files. Only restore missing files belonging to
// this exact version. An HTML fallback or a newer deployment must never replace them.
async function repairFiles(cache, missing) {
  const ctl = new AbortController();
  const timeout = setTimeout(() => ctl.abort(), 8000);
  try {
    const restored = await Promise.all(missing.map(async url => {
      try {
        const res = await fetch(url, { cache: 'reload', redirect: 'error', signal: ctl.signal });
        if (res.status !== 200) return false;
        const digest = await crypto.subtle.digest('SHA-256', await res.clone().arrayBuffer());
        if (btoa(String.fromCharCode(...new Uint8Array(digest))) !== shellUrls.get(url)) return false;
        await cache.put(url, res);
        return true;
      } catch {
        return false;
      }
    }));
    return restored.every(Boolean);
  } finally {
    clearTimeout(timeout);
  }
}

self.addEventListener('message', (event) => {
  const port = event.ports[0];
  if (event.data?.type !== 'CHECK_SHELL' || !port) return;
  event.waitUntil((async () => {
    let cached = false;
    if (SHELL) {
      try {
        const cache = await caches.open(shellCache);
        const keys = new Set((await cache.keys()).map((request) => request.url));
        const missing = [...shellUrls.keys()].filter(url => !keys.has(url));
        cached = missing.length === 0 || (event.data.repair === true && await repairFiles(cache, missing));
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
