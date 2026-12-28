import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import { preview } from 'vite'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { chromium, webkit, devices } = await import('playwright-core')
const root = resolve('sites/limitbreak-pwa')
const replacement = readFileSync(root + '/dist/sw.js', 'utf8')
const original = process.argv[2]
  ? readFileSync(process.argv[2], 'utf8')
  : `
self.addEventListener('install', e => e.waitUntil(caches.open("limitbreak-97380f727650f3f0").then(c=>c.add('/index.html'))))
self.addEventListener('activate', e=> e.waitUntil(self.clients.claim()))
self.addEventListener('fetch',e=>{if(e.request.mode==='navigate')e.respondWith(caches.match('/index.html'))})
`
let old = true,
  auth = false
const server = await preview({
  root,
  configFile: false,
  preview: { host: '127.0.0.1', port: 4489, strictPort: true },
  plugins: [
    {
      name: 'canonical-url',
      configurePreviewServer(s) {
        s.middlewares.use((req, res, next) => {
          const redirect = (to) => {
            res.writeHead(302, { location: to, 'cache-control': 'no-store' })
            res.end()
          }
          if (req.url === '/index.html') return redirect('/')
          if (req.url === '/auth-check' || (auth && req.url === '/')) return redirect('/login')
          if (req.url === '/login') {
            res.writeHead(200, { 'content-type': 'text/html' })
            return res.end('<h1>Sign in</h1>')
          }
          if (req.url === '/sw.js') {
            res.writeHead(200, {
              'content-type': 'application/javascript',
              'cache-control': 'no-store',
            })
            return res.end(old ? original : replacement)
          }
          next()
        })
      },
    },
  ],
})
const origin = server.resolvedUrls.local[0]
const check = async (p, fn) => {
  for (let i = 0; i < 100; i++) {
    if (await p.evaluate(fn)) return
    await p.waitForTimeout(100)
  }
  throw Error(
    'Failed to cache ' +
      JSON.stringify(
        await p.evaluate(async () =>
          Promise.all(
            (await caches.keys()).map(async (k) => [
              k,
              (await (await caches.open(k)).keys()).length,
            ]),
          ),
        ),
      ),
  )
}
try {
  for (const engine of [chromium, webkit]) {
    const b = await engine.launch(engine === chromium ? { channel: 'chrome' } : {})
    try {
      old = true
      auth = false
      const context = await b.newContext({ ...devices['iPhone 13'] })
      const p = await context.newPage()
      p.setDefaultTimeout(10000)
      await p.goto(origin)
      await p.locator('.hero').waitFor()
      await p.waitForFunction(() => !!navigator.serviceWorker?.controller)
      const redirected = await p.evaluate(
        async () => (await caches.match('/index.html', { ignoreVary: true })).redirected,
      )
      console.log(engine.name(), 'old shell redirected:', redirected)
      const tap = (name) => p.getByRole('button', { name, exact: true }).first().tap()
      await tap('Create character')
      await p.getByLabel('Character name').fill('Reopen')
      await tap('Continue')
      await tap('Learn more')
      await tap('Continue')
      await tap('Continue')
      await tap('Casual')
      await tap('Save character')
      await tap('Complete Read for 20 minutes')
      const progress = () =>
        p.getByRole('button', { name: '5 Limit Coins, open history' }).waitFor()
      await progress()
      if (process.argv.includes('--auto')) {
        await p.close()
        old = false
        const recovery = await context.newPage()
        recovery.setDefaultTimeout(4500)
        let ok = false
        for (let retry = 1; retry <= 3; retry++) {
          try {
            await recovery.goto(origin, { timeout: 5000 })
            await recovery.getByRole('button', { name: '5 Limit Coins, open history' }).waitFor()
            console.log(engine.name(), 'recovered after', retry, 'launches without explicit update')
            ok = true
            break
          } catch (e) {
            console.log(engine.name(), retry, e.message.split('\\n')[0])
            await recovery.waitForTimeout(2400)
          }
        }
        assert.ok(ok)
        continue
      }
      const other = await context.newPage()
      try {
        await other.goto(origin, { timeout: 4000 })
        console.log('old navigation:', (await other.title()).slice(0, 50))
      } catch (e) {
        console.log('old navigation:', e.message.split('\n')[0])
      }
      await other.close()
      old = false
      await p.evaluate(async () => {
        const reg = await navigator.serviceWorker.ready
        await reg.update()
      })
      await check(
        p,
        async () =>
          !!(await caches.match('/', { ignoreVary: true })) &&
          !(await caches.match('/index.html', { ignoreVary: true })),
      )
      assert.equal(
        await p.evaluate(async () => (await caches.match('/', { ignoreVary: true })).redirected),
        false,
      )
      await p.reload()
      await progress()
      await p.getByText('Reopen', { exact: true }).waitFor()
      await p.goto(origin + 'auth-check')
      await p.getByText('Sign in', { exact: true }).waitFor()
      await p.goto(origin)
      await progress()
      await context.setOffline(true)
      await p.reload()
      await progress()
      await context.setOffline(false)
      console.log(engine.name(), 'PASS upgrade in place, sign-in redirect, XP and offline reload')
      await context.close()
      const clean = await b.newContext()
      const page = await clean.newPage()
      page.setDefaultTimeout(9000)
      await page.goto(origin + '?start=1')
      await page.waitForFunction(() => !!navigator.serviceWorker.controller)
      await page.evaluate(async () => {
        for (const key of await caches.keys()) await caches.delete(key)
      })
      auth = true
      await page.goto(origin)
      await page.getByText('Sign in', { exact: true }).waitFor()
      assert.equal(await page.evaluate(async () => !!(await caches.match('/'))), false)
      auth = false
      await page.goto(origin)
      await page.locator('.hero').waitFor()
      await check(page, async () => !!(await caches.match('/', { ignoreVary: true })))
      console.log(
        engine.name(),
        'PASS empty cache redirects to login and repopulates after sign-in',
      )
    } finally {
      await b.close()
    }
  }
} finally {
  await server.close()
}
