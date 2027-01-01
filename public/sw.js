/* Lightweight offline-first shell service worker for Glyphink */
/* Caches only immutable core shell assets — never caches stale HTML across updates. */
const CACHE_NAME = 'glyphink-shell-v4';
const CORE_ASSETS = [
  '/favicon.ico',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/og-image.png',
  '/fonts/NotoSansMath-Regular.woff2',
  '/fonts/NotoSansSymbols-Regular.woff2',
  '/fonts/NotoSansSymbols2-Combiners.woff2',
];

const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Glyphink — Offline</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#fafafa;color:#111110;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
    .card{max-width:400px;width:100%;background:#fff;border:1px solid #e4e4df;border-radius:16px;padding:24px;text-align:center}
    h1{margin:0 0 8px;font-size:22px;font-weight:700}
    p{margin:0 0 18px;font-size:14px;color:#5a5a54;line-height:1.5}
    button{min-height:42px;padding:0 18px;border:0;border-radius:12px;background:#1d4ed8;color:#fff;font-size:14px;font-weight:600;cursor:pointer}
  </style>
</head>
<body>
  <main class="card">
    <h1>You&apos;re offline</h1>
    <p>Reconnect to load the latest version of Glyphink. Your saved items stay safe on this device.</p>
    <button type="button" onclick="window.location.reload()">Try again</button>
  </main>
</body>
</html>`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          CORE_ASSETS.map((asset) =>
            cache.add(new Request(asset, { cache: 'reload' })).catch(() => undefined)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Same-origin only; never touch API routes
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Never cache HTML navigations so deployments never serve stale shells
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).catch(
        () =>
          new Response(OFFLINE_FALLBACK_HTML, {
            status: 503,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          })
      )
    );
    return;
  }

  // Network-first for manifest so subdomain/icon updates take effect promptly
  if (url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || Response.error()))
    );
    return;
  }

  // Cache-first only for immutable core shell icon assets
  if (CORE_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req).then((res) => {
            if (res.ok && res.type === 'basic') {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => undefined);
            }
            return res;
          })
      )
    );
  }
});
