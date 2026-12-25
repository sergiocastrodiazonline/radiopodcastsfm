/* Mi Radio FM · Service Worker ligero para uso sin conexión y redes lentas.
   Cachea solo el shell y recursos estáticos pequeños. Nunca cachea audio,
   transmisiones en directo ni los Parquet de datos.
   Funciona igual en la raíz (/) que en un subdirectorio (p. ej. /radiopodcastsfm/). */

const VERSION = 'v4';
const CACHE_PREFIX = 'miradio-';
const SHELL_CACHE = `${CACHE_PREFIX}shell-${VERSION}`;
const STATIC_CACHE = `${CACHE_PREFIX}static-${VERSION}`;
const NAV_TIMEOUT = 2500;
const MAX_STATIC_ENTRIES = 110;
const MAX_CACHE_BYTES = 3 * 1024 * 1024;

// Prefijo donde está registrado el SW: "/" o "/radiopodcastsfm/"
const SCOPE = new URL('./', self.location.href).pathname;
const scoped = path => SCOPE + path.replace(/^\//, '');

const PRECACHE = [
  scoped(''),
  scoped('index.html'),
  scoped('manifest.webmanifest'),
  scoped('icon.svg'),
  scoped('icon-192.png'),
  scoped('icon-512.png'),
  scoped('apple-touch-icon.png'),
  scoped('font-scale.js'),
];

const OFFLINE_HTML = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Radio Podcasts FM · Sin conexión</title>
<style>
html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#070b14;color:#eef2ff;font:16px/1.5 system-ui,-apple-system,sans-serif;padding:24px;text-align:center}
.box{max-width:420px}.logo{width:72px;height:72px;margin:0 auto 18px;border-radius:18px;background:#111a2e;display:grid;place-items:center;font-size:34px}
h1{font-size:1.25rem;margin:0 0 8px}p{margin:0;color:#9aa8c7}small{display:block;margin-top:10px;color:#7382a3}
</style></head>
<body><div class="box"><div class="logo" aria-hidden="true">📻</div>
<h1>Radio Podcasts FM</h1>
<p>No hay conexión. Se mostrará la última versión guardada en cuanto esté disponible.</p>
<small>Offline · The app will load the saved version as soon as the connection returns.</small>
</div></body></html>`;

function offlineResponse() {
  return new Response(OFFLINE_HTML, {
    status: 503,
    statusText: 'Offline',
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function isBypass(url, request) {
  if (request.method !== 'GET') return true;
  const path = url.pathname;
  if (!path.startsWith(SCOPE)) return true;
  const rel = path.slice(SCOPE.length);
  if (rel === 'sw.js' || rel.startsWith('api/') || rel.startsWith('proxy')) return true;
  if (rel.startsWith('data/') || /\.(parquet|wasm|map)$/i.test(rel)) return true;
  if (request.headers.has('range')) return true;
  const dest = request.destination;
  if (dest === 'audio' || dest === 'video' || dest === 'track') return true;
  return false;
}

function canCache(response) {
  if (!response || !response.ok || response.type !== 'basic' || response.redirected) return false;
  if (response.headers.has('content-range')) return false;
  const length = Number(response.headers.get('content-length') || 0);
  return !(length > MAX_CACHE_BYTES);
}

async function putStatic(cache, request, response) {
  try {
    if (!canCache(response)) return;
    const length = Number(response.headers.get('content-length') || 0);
    if (length > MAX_CACHE_BYTES) return;
    await cache.put(request, response);
    const keys = await cache.keys();
    if (keys.length > MAX_STATIC_ENTRIES) {
      const remove = keys.length - MAX_STATIC_ENTRIES;
      for (let index = 0; index < remove; index += 1) await cache.delete(keys[index]);
    }
  } catch {}
}

async function handleNavigation(event) {
  const cache = await caches.open(SHELL_CACHE);
  const indexKey = scoped('index.html');
  const rootKey = scoped('');
  const cached = await cache.match(indexKey) || await cache.match(rootKey);
  if (self.navigator.onLine === false) return cached || offlineResponse();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NAV_TIMEOUT);
  try {
    const response = await fetch(event.request, { signal: controller.signal });
    if (response && response.ok) {
      const copy = response.clone();
      event.waitUntil((async () => {
        try {
          await cache.put(indexKey, copy.clone());
          await cache.put(rootKey, copy);
        } catch {}
      })());
      return response;
    }
    return cached || response;
  } catch {
    return cached || offlineResponse();
  } finally {
    clearTimeout(timer);
  }
}

async function cacheFirst(event) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(event.request);
  if (cached) return cached;
  try {
    const response = await fetch(event.request);
    if (canCache(response)) {
      const copy = response.clone();
      event.waitUntil(putStatic(cache, event.request, copy));
    }
    return response;
  } catch {
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(event.request) || await cache.match(event.request, { ignoreSearch: true });
  const network = fetch(event.request).then(response => {
    if (canCache(response)) {
      const copy = response.clone();
      event.waitUntil(putStatic(cache, event.request, copy));
    }
    return response;
  }).catch(() => null);
  if (cached) {
    event.waitUntil(network.then(() => undefined).catch(() => undefined));
    return cached;
  }
  const fresh = await network;
  return fresh || new Response('', { status: 504, statusText: 'Offline' });
}

async function prefetchAsset(cache, url) {
  try {
    const response = await fetch(new Request(url, { cache: 'reload' }));
    if (canCache(response)) await cache.put(url, response);
  } catch {}
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await Promise.all(PRECACHE.map(url => prefetchAsset(cache, url)));
    try {
      const index = await cache.match(scoped('index.html')) || await cache.match(scoped(''));
      if (index) {
        const html = await index.text();
        const assets = new Set();
        for (const match of html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"?#]+)"/g)) assets.add(match[1]);
        await Promise.all([...assets].map(url => prefetchAsset(cache, url)));
      }
    } catch {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = new Set([SHELL_CACHE, STATIC_CACHE]);
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith(CACHE_PREFIX) && !keep.has(key))
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(SCOPE)) return;
  if (isBypass(url, request)) return;
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(handleNavigation(event));
    return;
  }
  if (url.pathname.startsWith(scoped('assets/'))) {
    event.respondWith(cacheFirst(event));
    return;
  }
  event.respondWith(staleWhileRevalidate(event));
});
