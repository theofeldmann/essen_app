// Lokaler Server wie GitHub Pages: dist/ unter /essen_app/, unbekannte Pfade → 404.html (Status 404).
// Aufruf: node scripts/serve-dist.mjs [port]
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const port = Number(process.argv[2] ?? 4173);
const BASE = '/essen_app';
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
  '.ttf': 'font/ttf',
};

createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let path = decodeURIComponent(url.pathname);
  if (path === '/robots.txt') path = BASE + '/robots.txt';
  if (!path.startsWith(BASE)) {
    res.writeHead(302, { Location: BASE + '/' }).end();
    return;
  }
  let file = normalize(join('dist', path.slice(BASE.length)));
  if (!file.startsWith('dist')) return res.writeHead(400).end();
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (existsSync(file)) {
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  } else {
    res.writeHead(404, { 'Content-Type': types['.html'] });
    res.end(readFileSync('dist/404.html'));
  }
}).listen(port, () => console.log(`http://localhost:${port}${BASE}/`));
