/* Service Worker léger — PRISME (accès hors-ligne aux flashcards, quiz et interface) */

const CACHE_NAME = 'prisme-offline-v20261212-4';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/favicon.svg',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/fonts/inter-latin.woff2',
  './assets/fonts/inter-latin-ext.woff2',
  './assets/fonts/jetbrains-mono-latin.woff2',
  './assets/fonts/jetbrains-mono-latin-ext.woff2',
  './assets/fonts/newsreader-latin.woff2',
  './assets/fonts/newsreader-latin-ext.woff2',
  './assets/fonts/newsreader-italic-latin.woff2',
  './assets/fonts/newsreader-italic-latin-ext.woff2',
  './assets/vendor/katex/katex.min.css',
  './assets/vendor/katex/katex.min.js',
  './assets/vendor/katex/fonts/KaTeX_AMS-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Caligraphic-Bold.woff2',
  './assets/vendor/katex/fonts/KaTeX_Caligraphic-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Fraktur-Bold.woff2',
  './assets/vendor/katex/fonts/KaTeX_Fraktur-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Main-Bold.woff2',
  './assets/vendor/katex/fonts/KaTeX_Main-BoldItalic.woff2',
  './assets/vendor/katex/fonts/KaTeX_Main-Italic.woff2',
  './assets/vendor/katex/fonts/KaTeX_Main-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Math-BoldItalic.woff2',
  './assets/vendor/katex/fonts/KaTeX_Math-Italic.woff2',
  './assets/vendor/katex/fonts/KaTeX_SansSerif-Bold.woff2',
  './assets/vendor/katex/fonts/KaTeX_SansSerif-Italic.woff2',
  './assets/vendor/katex/fonts/KaTeX_SansSerif-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Script-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Size1-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Size2-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Size3-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Size4-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Typewriter-Regular.woff2',
  './css/fonts.css',
  './css/tokens.css',
  './css/layout.css',
  './css/components.css',
  './css/quiz.css',
  './css/methods.css',
  './css/flashcards.css',
  './css/dark.css',
  './js/app.js',
  './js/render.js',
  './js/quiz.js',
  './js/flashcards.js',
  './js/methods.js',
  './js/search.js',
  './js/preview.js',
  './js/calculator.js',
  './js/math.js',
  './js/haptics.js',
  './js/toast.js',
  './data/ressources.json',
];

function stripQuery(urlString) {
  const url = new URL(urlString);
  url.search = '';
  return url.toString();
}

function isCacheableStaticFontOrAsset(pathname) {
  return (
    pathname.endsWith('.woff2') ||
    pathname.endsWith('.png') ||
    pathname.endsWith('.svg') ||
    pathname.includes('/assets/vendor/katex/')
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      // Pré-cache tolérant : un fichier absent ne bloque jamais l'installation
      await Promise.all(
        CORE_ASSETS.map(async (relPath) => {
          try {
            const req = new Request(relPath, { cache: 'reload' });
            const res = await fetch(req);
            if (res && res.ok) {
              await cache.put(stripQuery(res.url), res.clone());
            }
          } catch {
            // Ignore
          }
        })
      );

      // Pré-cache automatiquement toutes les flashcards et tous les quiz déclarés dans ressources.json
      try {
        const res = await fetch('./data/ressources.json', { cache: 'no-cache' });
        if (res && res.ok) {
          const data = await res.clone().json();
          await cache.put(stripQuery(res.url), res);

          const jsonUrls = new Set();
          (data.niveaux || []).forEach((niv) => {
            (niv.chapitres || []).forEach((ch) => {
              if (ch.flashcards) jsonUrls.add(ch.flashcards);
              if (ch.quiz) jsonUrls.add(ch.quiz);
            });
          });

          await Promise.all(
            Array.from(jsonUrls).map(async (relUrl) => {
              try {
                const r = await fetch(relUrl, { cache: 'no-cache' });
                if (r && r.ok) {
                  await cache.put(stripQuery(r.url), r);
                }
              } catch {
                // Ignore
              }
            })
          );
        }
      } catch {
        // Ignore si hors-ligne dès l'installation
      }

      self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith('prisme-offline-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Ne pas mettre en cache les fichiers PDF lourds (laisse le navigateur/iOS gérer normalement)
  if (url.pathname.toLowerCase().endsWith('.pdf')) return;

  const cleanKey = stripQuery(request.url);

  // 1. Navigation HTML : réseau d'abord, puis repli sur index.html en cache hors-ligne
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          const networkRes = await fetch(request);
          if (networkRes && networkRes.ok) {
            cache.put(new URL('./index.html', self.registration.scope).toString(), networkRes.clone());
          }
          return networkRes;
        } catch {
          const cachedIndex =
            (await cache.match(new URL('./index.html', self.registration.scope).toString())) ||
            (await cache.match(new URL('./', self.registration.scope).toString()));
          if (cachedIndex) return cachedIndex;
          throw new Error('Offline and no cached index');
        }
      })()
    );
    return;
  }

  // 2. Polices, icônes et KaTeX : cache d'abord, réseau en secours (ultra-rapide)
  if (isCacheableStaticFontOrAsset(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(cleanKey);
        if (cached) return cached;
        const networkRes = await fetch(request);
        if (networkRes && networkRes.ok) {
          cache.put(cleanKey, networkRes.clone());
        }
        return networkRes;
      })()
    );
    return;
  }

  // 3. CSS, JS et données JSON (ressources, quiz, flashcards) : réseau d'abord, cache en secours hors-ligne
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const networkRes = await fetch(request);
        if (networkRes && networkRes.ok) {
          cache.put(cleanKey, networkRes.clone());
        }
        return networkRes;
      } catch {
        const cached = await cache.match(cleanKey);
        if (cached) return cached;
        throw new Error(`Offline and not cached: ${url.pathname}`);
      }
    })()
  );
});
