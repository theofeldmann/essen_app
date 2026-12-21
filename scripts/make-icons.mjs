// Erzeugt die App-Icons (PNG) aus einem SVG mit dem vorinstallierten Chromium.
// Aufruf: node scripts/make-icons.mjs
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const svg = (pad) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#C2410C"/>
  <g transform="translate(256 270) scale(${1 - pad}) translate(-256 -270)">
    <path d="M196 150c-18-24 18-32 0-56M256 140c-18-24 18-32 0-56M316 150c-18-24 18-32 0-56" stroke="#FFF1E8" stroke-width="18" stroke-linecap="round" fill="none"/>
    <rect x="96" y="228" width="320" height="30" rx="15" fill="#FFFFFF"/>
    <path d="M124 262h264v86a62 62 0 0 1-62 62H186a62 62 0 0 1-62-62z" fill="#FFFFFF"/>
    <rect x="64" y="276" width="48" height="26" rx="13" fill="#FFFFFF"/>
    <rect x="400" y="276" width="48" height="26" rx="13" fill="#FFFFFF"/>
    <path d="M190 330l44 36 88-80" stroke="#C2410C" stroke-width="26" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  </g>
</svg>`;

const targets = [
  ['public/icons/icon-192.png', 192, 0],
  ['public/icons/icon-512.png', 512, 0],
  ['public/icons/icon-maskable-512.png', 512, 0.2],
  ['public/icons/apple-touch-icon.png', 180, 0],
  ['assets/images/favicon.png', 48, 0],
];

mkdirSync('public/icons', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, size, pad] of targets) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0}</style><img src="data:image/svg+xml;base64,${Buffer.from(svg(pad)).toString('base64')}" width="${size}" height="${size}">`);
  await page.waitForLoadState('load');
  await page.screenshot({ path: file, omitBackground: false });
  console.log('✓', file);
}
await browser.close();
