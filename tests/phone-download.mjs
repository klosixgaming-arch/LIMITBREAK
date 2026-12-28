// Real network test. Downloads only the public GGUF into a fresh browser profile.
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { source } from '../src/phone/source.ts'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { webkit, chromium, devices } = await import('playwright-core')
const engine = process.argv[2] === 'webkit' ? webkit : chromium
const browser = await engine.launch(engine === webkit ? {} : { channel: 'chrome' })
try {
  const page = await browser.newPage({ ...devices['iPhone 13'], serviceWorkers: 'block' })
  const origin = 'https://mobile.invalid'
  let received = 0
  await page.context().route('**/*', async (route) => {
    const req = route.request(),
      url = new URL(req.url())
    if (url.origin === origin)
      return route.fulfill({
        path: resolve('dist', url.pathname === '/' ? 'index.html' : url.pathname.slice(1)),
      })
    if (req.method() === 'GET' && (url.href === source || url.hostname.endsWith('.hf.co'))) {
      received++
      return route.continue()
    }
    return route.abort()
  })
  await page.goto(origin)
  await page.getByRole('button', { name: 'AI', exact: true }).click()
  const download = page.getByRole('button', { name: 'Download AI · 353 MB' })
  await download.click()
  const ready = page.getByText('On-device AI ready')
  await ready.or(page.getByRole('alert')).first().waitFor({ timeout: 240000 })
  if (!(await ready.isVisible()))
    console.log((await page.locator('body').innerText()).slice(0, 430))
  assert(await ready.isVisible())
  assert(received > 0)
  console.log('PASS', engine.name(), 'live model download, verified SHA-256 and installation')
} finally {
  await browser.close()
}
