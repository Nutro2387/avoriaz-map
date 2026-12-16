/* global self, caches, clients */
const SHELL = {"version":"d1beac01c753","files":["./","assets/contour-worker-DdgZpiud.js","assets/index-B1gnfmOP.js","assets/index-BZnyWMrJ.css","assets/map-CwQtpXtO.css","assets/map-Ro08sXwQ.js","assets/maplibre-gl-worker-Cz3vIE41.mjs","assets/routing-CS8eC-kV.js","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","icons/icon.svg","manifest.webmanifest"],"sha256":{"assets/contour-worker-DdgZpiud.js":"ZcbOS5nTkiCB0+waYAImJU2sqFTZ8AUMeL7+6DRoufw=","assets/index-B1gnfmOP.js":"WEbYhGwMV/hkrXljA7Wu/S8uaJ2MrUH0Cewwg/PLcvU=","assets/index-BZnyWMrJ.css":"qpOY7YAhnkAwfoRiUSvkg3xI6kPwp2BHkqN5alyoW3g=","assets/map-CwQtpXtO.css":"Kbh+InL9weBGEPgZZ6+sG4NHJw/dB6S8KuUjErNPGik=","assets/map-Ro08sXwQ.js":"LEV0DErKmtgYTxe3+5hcJzTWNtG+HdHrvr35FR4m2xA=","assets/maplibre-gl-worker-Cz3vIE41.mjs":"FFMa/tDZFu4RrjPWviVaDtgV5wX0IVz3v3QshxKQ+FA=","assets/routing-CS8eC-kV.js":"rV5eCTe9fo4X8LC58aCenyIFUbfklVVI/MlXD4WK8x8=","icons/apple-touch-icon.png":"GgvAyeTP+z2nqjpsT1BtHj+ZWMOsNLC6itn4Xo2+HPY=","icons/icon-192.png":"CvRkHTYEVYB90a8rwrybjZSDQpBV3FReGTANmVqn8KM=","icons/icon-512.png":"Qup1xlnz+vkcXjcY0f3vm4rTNSruzMHZfbj4yonhY1A=","icons/icon-maskable-512.png":"3y8sCO/Nz9pPV5/f6E8TpUWBTWPelZVbbFwKgt6dmJs=","icons/icon.svg":"lo07nu/kiN2yMjev94NR3eL2yBCxnu+Db/i1fiT3RWA=","./":"cMyPhXk7TLkyp9dVwODI08zlIf4cJwJtC4m1MSD2ifI=","manifest.webmanifest":"RUhQ4vuJ4eq2B/ZwUU2JyJgGgn73KfNKllx0p5XL7ss="},"page":"<!doctype html>\n<html lang=\"en\">\n  <head>\n    <meta charset=\"utf-8\" />\n    <meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no\" />\n    <title>Avoriaz Map</title>\n    <meta name=\"description\" content=\"Offline 3D ski map of Avoriaz\" />\n    <meta name=\"theme-color\" content=\"#eaf1f8\" />\n    <meta name=\"apple-mobile-web-app-capable\" content=\"yes\" />\n    <meta name=\"mobile-web-app-capable\" content=\"yes\" />\n    <meta name=\"apple-mobile-web-app-title\" content=\"Avoriaz Map\" />\n    <meta name=\"apple-mobile-web-app-status-bar-style\" content=\"default\" />\n    <link rel=\"manifest\" href=\"./manifest.webmanifest\" />\n    <link rel=\"apple-touch-icon\" href=\"./icons/apple-touch-icon.png\" />\n    <link rel=\"icon\" type=\"image/png\" sizes=\"192x192\" href=\"./icons/icon-192.png\" />\n    <script type=\"module\" crossorigin src=\"./assets/index-B1gnfmOP.js\"></script>\n    <link rel=\"stylesheet\" crossorigin href=\"./assets/index-BZnyWMrJ.css\">\n  <meta name=\"avz-version\" content=\"d1beac01c753\"></head>\n  <body>\n    <div id=\"app\"></div>\n  </body>\n</html>\n"} || null;
const scope = self.registration.scope;
const shellPrefix = `avoriaz-shell:${scope}:`;
const shellCache = SHELL ? shellPrefix + SHELL.version : null;
const shellUrls = new Map(SHELL?.files.map((file) => [new URL(file, scope).href, SHELL.sha256[file]]));
const packsPath = new URL('packs/', scope).pathname;
const versionPath = new URL('version.json', scope).pathname;
const indexPath = new URL('index.html', scope).pathname;
const rootPath = new URL(scope).pathname;
const entryFiles = [...(SHELL?.page || '').matchAll(/(?:src|href)="(?:\.\/)?(assets\/[^"?#]+\.(?:js|css))"/g)]
  .map(([, path]) => new URL(path, scope).href);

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

function htmlResponse(body) {
  return new Response(body, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

// All standalone, including the styles. A browser can retain this worker but
// release the saved app files when the last window closes.
function reconnectPage() {
  return htmlResponse(`<!doctype html><html lang="en"><head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Avoriaz Map</title>
    <style>
      body{margin:0;background:#edf4fb;color:#102b46;font:17px/1.45 system-ui,sans-serif}
      main{max-width:23rem;margin:10vh auto;padding:24px}
      h1{font-size:1.6rem;line-height:1.2;margin:12px 0}
      p{color:#304c66;margin:12px 0 24px}
      a{background:#085ebc;color:white;text-decoration:none;text-align:center;display:block;padding:16px;border-radius:16px;font-weight:650}
    </style></head><body><main>
    <strong>Avoriaz Map</strong><h1>Reconnect to open the map</h1>
    <p>This phone is missing some saved files. Connect to Wi-Fi or mobile data, then try again. Keep your Home Screen icon.</p>
    <a href="./">Try again</a></main></body></html>`);
}

async function openHome(cache) {
  const [saved, keys] = await Promise.all([cache.match(scope, MATCH), cache.keys()]);
  const present = new Set(keys.map(r => r.url));
  const missing = entryFiles.filter(url => !present.has(url));
  if (missing.length) {
    if (self.navigator.onLine === false || !await repairFiles(cache, missing)) return reconnectPage();
  }
  if (saved) return saved;
  const page = htmlResponse(SHELL.page);
  await cache.put(scope, page.clone()).catch(() => {});
  return page;
}

// Cache-first. The saved page always matches the saved scripts of this same version, and a launch on
// the mountain never waits on a network that is dead or crawling while the phone still reports "online".
// New versions arrive through the waiting worker and apply on the next launch (updateReady).
async function navigate(request, url) {
  const appPage = url.pathname === rootPath || url.pathname === indexPath;
  if (appPage && SHELL.page) {
    try {
      return await openHome(await caches.open(shellCache));
    } catch {
      // If storage itself is unavailable, still allow an online start.
      return fetch(request).catch(reconnectPage);
    }
  }
  const cache = await caches.open(shellCache);
  const saved = await cache.match(request, MATCH);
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
  if (url.pathname.startsWith(packsPath) || url.pathname === versionPath) return;

  if (request.mode === 'navigate' || url.pathname === rootPath || url.pathname === indexPath) {
    event.respondWith(navigate(request, url));
  } else {
    url.search = '';
    if (shellUrls.has(url.href)) event.respondWith(shellAsset(request, url.href));
    else event.respondWith(networkWithFallback(request));
  }
});
