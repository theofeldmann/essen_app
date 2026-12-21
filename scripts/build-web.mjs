// Nach `expo export -p web`: macht dist/ fit für GitHub Pages unter /essen_app/.
// - 404.html = index.html, damit Unterseiten (z. B. /essen_app/recipe/x) beim Neuladen gehen
// - .nojekyll, damit Ordner mit _ (z. B. _expo) ausgeliefert werden
// - sw.js mit Liste aller Dateien für die Offline-Nutzung
import { createHash } from 'node:crypto';
import { copyFileSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const DIST = 'dist';
const BASE = '/essen_app/';

copyFileSync(join(DIST, 'index.html'), join(DIST, '404.html'));
writeFileSync(join(DIST, '.nojekyll'), '');

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const skip = new Set(['404.html', '.nojekyll', 'sw.js', 'robots.txt']);
const files = walk(DIST)
  .map((f) => relative(DIST, f).split(sep).join('/'))
  .filter((f) => !skip.has(f) && !f.endsWith('.map'))
  .sort();

const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(join(DIST, f)));
const version = hash.digest('hex').slice(0, 12);

// Pfade nicht kodieren: der Browser fordert z. B. "[id]-….js" mit eckigen Klammern an
const precache = [BASE, ...files.filter((f) => f !== 'index.html').map((f) => BASE + f)];

const sw = `// Automatisch erzeugt von scripts/build-web.mjs
const CACHE = 'schritt-${version}';
const BASE = '${BASE}';
const PRECACHE = ${JSON.stringify(precache, null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('schritt-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;

  // Seiten: erst Netz (neue Version), sonst App-Hülle aus dem Cache
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put(BASE, res.clone()));
          return res.ok ? res : caches.match(BASE).then((r) => r || res);
        })
        .catch(() => caches.match(BASE)),
    );
    return;
  }

  // Dateien: erst Cache (Namen enthalten einen Hash), sonst Netz und merken
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
`;
writeFileSync(join(DIST, 'sw.js'), sw);
console.log(`dist/ bereit: ${files.length} Dateien, Cache-Version ${version}`);
