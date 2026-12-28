// The host can redirect /index.html to /. Never replay a followed redirect for a navigation.
const routes = new Set(assets)
const direct = path => new Request(path, {redirect: 'error', cache: 'no-cache', credentials: 'same-origin'})
let filling
async function fill() {
  const cache = await caches.open(version)
  const page = await fetch(direct('/'))
  if (page.status !== 200 || page.redirected || !page.headers.get('content-type')?.includes('text/html')) return
  // A sign-in page (even HTTP 200) or a different release must never become the offline shell.
  if (!(await page.clone().text()).includes(entry)) return
  await cache.addAll(assets.map(direct))
  await cache.put('/', page)
}
function warm() {
  // A temporary network or authentication failure must not leave the broken worker in control.
  return filling ??= fill().catch(() => {}).finally(() => { filling = undefined })
}
self.addEventListener('install', event => {
  event.waitUntil(Promise.all([self.skipWaiting(), warm()]))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim()
    const names = await caches.keys()
    await Promise.all(names.filter(k => /^limitbreak-[a-f0-9]{16}$/.test(k) && k !== version)
      .map(k => caches.delete(k)))
  })())
})
async function match(path) {
  try {
    const response = await (await caches.open(version)).match(path, {ignoreVary: true})
    if (response?.status === 200 && !response.redirected) return response
  } catch {
    // Storage may be temporarily unavailable. Keep online access working.
  }
}
self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin || url.search || request.headers.has('range')) return
  if (request.mode === 'navigate') {
    // Leave authentication callbacks, redirects and all other pages entirely to the browser.
    if (url.pathname !== '/') return
    const hit = match('/')
    event.waitUntil(hit.then(page => page ? undefined : warm()))
    event.respondWith(hit.then(page => page || fetch(request)))
  } else if (routes.has(url.pathname)) {
    event.respondWith(match(url.pathname).then(file => file || fetch(request)))
  }
})
