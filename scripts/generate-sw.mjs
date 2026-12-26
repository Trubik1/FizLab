import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const dist = path.resolve('dist');
async function walk(dir, prefix = '') {
  const entries = await readdir(dir, { withFileTypes: true });
  const result = await Promise.all(entries.map(e => e.isDirectory()
    ? walk(path.join(dir, e.name), prefix + e.name + '/')
    : prefix + e.name));
  return result.flat();
}
const files = (await walk(dist)).filter(f => f !== 'sw.js').sort();
if (!files.includes('index.html')) throw new Error('Production index is missing');
const hash = createHash('sha256');
for (const file of files) {
  hash.update(file + '\0');
  hash.update(await readFile(path.join(dist, file)));
}
const version = hash.digest('hex').slice(0, 20);
const sw = `/* Generated from the production build. */
const SCOPE = self.registration.scope;
const PREFIX = 'fizlab:' + SCOPE + ':';
const CACHE = PREFIX + ${JSON.stringify(version)};
const ASSETS = ${JSON.stringify(files)};
const URLS = new Set(ASSETS.map(file => new URL(file, SCOPE).href));
const INDEX = new URL('index.html', SCOPE).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll([...URLS].map(url => new Request(url, { cache: 'reload' })));
  })());
});

// A release activates when the previous tabs are closed, so ongoing
// experiments are not interrupted by a deployment.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await Promise.all((await caches.keys()).filter(name => name.startsWith(PREFIX) && name !== CACHE).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE)) return;
  if (req.mode === 'navigate') {
    // Serve one coherent version, including during an offline reload.
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(INDEX)) || fetch(req)));
  } else if (URLS.has(req.url)) {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(req)) || fetch(req)));
  }
});
`;
await writeFile(path.join(dist, 'sw.js'), sw);
console.log(`Offline release ${version}: ${files.length} files`);
