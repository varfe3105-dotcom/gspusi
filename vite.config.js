import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { SUPABASE_URL } from './src/config.js';

const host = new URL(SUPABASE_URL).host;
// Content Security Policy: nur eigene Skripte, Verbindungen nur zu unserem Supabase-Projekt.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  `connect-src 'self' https://${host} wss://${host}`,
  "font-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

// Service Worker: Version und Dateiliste werden beim Bauen eingesetzt (für Offline-Start und Update-Banner)
function serviceWorker() {
  return {
    name: 'gspusi-sw',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      const version = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
      const shell = ['./', 'index.html', 'manifest.webmanifest', 'icons/app-icon.svg', 'icons/apple-touch-icon.png', 'icons/icon-192.png', ...files.filter((f) => f !== 'index.html')];
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) });
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: SW.replaceAll('__VERSION__', version).replace('__FILES__', JSON.stringify(shell)) });
    },
  };
}

const SW = `// Gspusi Service Worker – Version __VERSION__
const CACHE = 'gspusi-__VERSION__';
const FILES = __FILES__;
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('gspusi-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // Supabase nie zwischenspeichern
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
});`;

export default defineConfig({
  base: './',
  plugins: [preact(), serviceWorker()],
  define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version + ' · ' + new Date().toISOString().slice(0, 10)) },
  build: { sourcemap: false, target: 'es2020' },
});
