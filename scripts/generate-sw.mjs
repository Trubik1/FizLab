import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const dist = path.resolve(process.argv[2] ?? 'dist');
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
const digests = Object.create(null);
for (const file of files) {
  hash.update(file + '\0');
  const bytes=await readFile(path.join(dist,file));
  hash.update(bytes);
  digests[file]=createHash('sha256').update(bytes).digest('hex');
}
// An update to worker code alone must not write into the active release's cache.
hash.update(await readFile(new URL(import.meta.url)));
const version = hash.digest('hex').slice(0, 20);
const sw = `/* Generated from the production build. */
const SCOPE = self.registration.scope;
const PREFIX = 'fizlab:' + SCOPE + ':';
const CACHE = PREFIX + ${JSON.stringify(version)};
const ASSETS = ${JSON.stringify(files)};
const CORE = ASSETS.filter(file => !file.startsWith('previews/')).map(file => new URL(file, SCOPE).href);
const OPTIONAL = ASSETS.filter(file => file.startsWith('previews/')).map(file => new URL(file, SCOPE).href);
const URLS = new Set([...CORE, ...OPTIONAL]);
const DIGESTS = Object.fromEntries(Object.entries(${JSON.stringify(digests)}).map(([file,digest])=>[new URL(file,SCOPE).href,digest]));
const INDEX = new URL('index.html', SCOPE).href;

async function matchesRelease(url,response) {
  if(!response?.ok)return false;
  try {
    const bytes=await response.clone().arrayBuffer();
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    return digest===DIGESTS[url];
  } catch {return false;}
}
async function verifiedFetch(url) {
  const response=await fetch(new Request(url,{cache:'reload'}));
  if(!await matchesRelease(url,response))throw new Error('Offline asset is unavailable or belongs to a different release');
  return response;
}
async function cacheVerified(cache,url) {
  await cache.put(url,await verifiedFetch(url));
}
async function invalidEntries(cache,urls) {
  const invalid=await Promise.all(urls.map(async url=>!await matchesRelease(url,await cache.match(url)) ? url : null));
  return invalid.filter(Boolean);
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // A worker with any missing/mismatched core entry must never activate.
    // Validate before writing even on install: a deploy can race a fetch.
    await Promise.all(CORE.map(url=>cacheVerified(cache,url)));
    // Decorative previews may fail without preventing offline access.
    await Promise.allSettled(OPTIONAL.map(url=>cacheVerified(cache,url)));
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

self.addEventListener('message', event => {
  const kind=event.data?.type, port=event.ports?.[0];
  if (!port || (kind!=='fizlab-cache-status' && kind!=='fizlab-cache-retry')) return;
  event.waitUntil((async()=>{
    try {
      const cache=await caches.open(CACHE);
      if(kind==='fizlab-cache-retry' && self.navigator.onLine!==false && !self.registration.waiting) {
        // Repair only missing/corrupt resources. Verify bytes before
        // replacing an entry: a newer deployed index must not poison an old
        // worker's release, even if the old index has disappeared.
        const missing=await invalidEntries(cache,[...CORE,...OPTIONAL]);
        await Promise.allSettled(missing.map(url=>cacheVerified(cache,url)));
      }
      const core=(await invalidEntries(cache,CORE)).length===0;
      const optionalMissing=(await invalidEntries(cache,OPTIONAL)).length;
      port.postMessage({type:'fizlab-cache-status',core,optionalMissing});
    } catch {port.postMessage({type:'fizlab-cache-status',core:false,optionalMissing:OPTIONAL.length});}
  })());
});

// A normal online visit can also restore an evicted file. Only persist bytes
// belonging to this worker, and do not fail a working online request if the
// cache is full. A newer index may bootstrap the current online release but
// must never become this worker's offline index.
async function serveAsset(url,allowNewShell) {
  let cache;
  try {
    cache=await caches.open(CACHE);
    const hit=await cache.match(url);
    // A bad shell or bundle prevents the repair UI itself from starting.
    // Refill it on normal navigation; never execute mismatched cached bytes.
    if(hit && await matchesRelease(url,hit))return hit;
  } catch {/* Storage may be unavailable even when the network works. */}
  if(self.navigator.onLine===false)return Response.error();
  const response=await fetch(new Request(url,{cache:'reload'}));
  if(await matchesRelease(url,response)) {
    try{if(cache)await cache.put(url,response.clone());}catch{/* best-effort refill */}
    return response;
  }
  return allowNewShell || !response.ok ? response : Response.error();
}
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE)) return;
  const url=new URL(req.url);
  const documentUrl=url.origin+url.pathname;
  if(req.mode==='navigate' && (documentUrl===SCOPE || documentUrl===INDEX)) {
    // Hash routes and query-string links request the same application shell.
    event.respondWith(serveAsset(INDEX,true));
  } else if(URLS.has(req.url)) {
    // Opening an image or the install manifest in a new tab is a navigation
    // too: respond with the file, not the application's HTML.
    event.respondWith(serveAsset(req.url,false));
  }
});
`;
await writeFile(path.join(dist, 'sw.js'), sw);
console.log(`Offline release ${version}: ${files.length} files`);
