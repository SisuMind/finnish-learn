// Prepare a complete snapshot after page load, without blocking startup.
// CI stamps a new snapshot on each deployment. Scope caches to this Pages path.
const release = /* RELEASE_METADATA */ null
const base = self.registration.scope
const prefix = 'fi-learn:' + base
const shell = prefix + 'shell:BUILD_REVISION'
// Book art is shared by all saved chapters. Keep it across shell updates
// so an offline chapter never loses its illustrations during an upgrade.
const artCache = prefix + 'book-art'
const bookImages = ['assets/kuppi.jpg','assets/kuppi-cast.jpg']
const index = new URL('index.html', base).href
self.addEventListener('install', event => event.waitUntil((async () => {
  const home = await fetch(index, {cache:'reload'})
  if (!home.ok) throw new Error('Cannot cache the reader')
  const html = await home.clone().text()
  if (release && !html.includes('"revision":"' + release.revision + '"')) {
    throw new Error('Release metadata mismatch')
  }
  const scripts = [...html.matchAll(/<script[^>]* src="(app\/[\w-]+\.js)"/g)].map(m => m[1])
  if (!scripts.includes('app/main.js')) throw new Error('Incomplete application')
  const cache = await caches.open(shell)
  const files = [...scripts,'app/styles.css','app/palette.css',
    'assets/ui/favicon.svg','assets/ui/icon-192.png','assets/ui/icon-512.png','manifest.webmanifest']
  // Reuse the browser's cold-launch downloads for content-addressed
  // bundles. Only stable filenames need a fresh copy with each release.
  const requests = files.map(file => {
    const immutable = /-[a-f0-9]{16}\.js$/.test(file)
    return new Request(new URL(file,base), {cache: immutable ? 'force-cache' : 'reload'})
  })
  await cache.addAll(requests)
  await cache.put(index, home)
})()))
// Only an explicit user request may replace a running release while tabs
// are still open. The client waits for controllerchange before reloading.
self.addEventListener('message', event => {
  // Answer from this specific worker. Fetching version.json could describe
  // a newer deployment than the one already waiting on this device.
  if (event.data === 'release') event.ports[0]?.postMessage(release)
  if (event.data === 'activate') event.waitUntil(self.skipWaiting())
})
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (!key.startsWith(prefix+'shell:') || key === shell) continue
    const old = await caches.open(key)
    for (const file of bookImages) {
      const url = new URL(file,base)
      const image = await old.match(url)
      if (image) await (await caches.open(artCache)).put(url,image)
    }
    await caches.delete(key)
  }
  await self.clients.claim()
})()))

// Browsers can seek in MP3s with byte-range requests even while disconnected.
async function recording(request, id) {
  const hit = await caches.match(request.url, {cacheName:prefix+'audio:'+id})
  if (!hit) return fetch(request)
  const range = request.headers.get('Range')
  if (!range) return hit
  const parts = /^bytes=(\d*)-(\d*)$/.exec(range)
  if (!parts || (!parts[1] && !parts[2])) return hit
  const blob = await hit.blob()
  const start = parts[1] ? Number(parts[1]) : Math.max(0,blob.size-Number(parts[2]))
  const end = parts[1] && parts[2] ? Math.min(blob.size-1,Number(parts[2])) : blob.size-1
  if (start>end) return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+blob.size}})
  return new Response(blob.slice(start,end+1),{status:206,headers:{
    'Content-Type':'audio/mpeg', 'Content-Length':String(end-start+1), 'Accept-Ranges':'bytes',
    'Content-Range':'bytes '+start+'-'+end+'/'+blob.size,
  }})
}
// Each worker owns one complete deployment snapshot. Serve its HTML and
// scripts together immediately. Browser worker updates install the next
// snapshot in the background. Activation normally waits for older tabs to close.
async function fromSnapshot(request, key) {
  return await caches.match(key,{cacheName:shell}) || fetch(request)
}
self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || !request.url.startsWith(base)) return
  const path = request.url.slice(base.length).split('?')[0]
  const audio = /^assets\/audio\/kuppi\/(kuppi-[\w-]+)\//.exec(path)
  if (audio) { event.respondWith(recording(request,audio[1])); return }
  // Cache optional artwork only after a page actually requests it.
  const book = bookImages.includes(path)
  if (book || path.startsWith('assets/pals/') || path === 'assets/ui/joulu.webp') {
    event.respondWith((async()=>{
      const cache = await caches.open(book ? artCache : shell)
      const hit = await cache.match(request)
      if (hit) return hit
      const response = await fetch(request)
      if (response.ok) {
        try { await cache.put(request,response.clone()) } catch { /* quota is optional */ }
      }
      return response
    })())
    return
  }
  const home = !path || path === 'index.html'
  if (!home && !/^(app\/|assets\/kuppi|assets\/ui\/(?:favicon|icon-)|manifest\.webmanifest)/.test(path)) return
  event.respondWith(fromSnapshot(request,home ? index : request.url))
})
