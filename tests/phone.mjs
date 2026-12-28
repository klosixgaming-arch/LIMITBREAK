import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { statSync } from 'node:fs'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { webkit, chromium, devices } = await import('playwright-core')
const engine = process.argv[2] === 'webkit' ? webkit : chromium
const offline = engine === chromium
const server = offline
  ? await (
      await import('vite')
    ).preview({ preview: { host: '127.0.0.2', port: 4497, strictPort: true } })
  : null
const browser = await engine.launch(engine === webkit ? {} : { channel: 'chrome' })
const page = await browser.newPage({
  ...devices['iPhone 13'],
  deviceScaleFactor: 1,
  serviceWorkers: offline ? 'allow' : 'block',
})
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const click = (name) => button(name).click()
const origin = offline ? 'http://127.0.0.2:4497' : 'https://mobile.invalid'
const errors = [],
  outside = []
page.on('pageerror', (e) => {
  errors.push(e)
  console.error(e.message.slice(0, 240))
})
page.on('console', (msg) => {
  if (msg.type() === 'error') console.log('browser error', msg.text().slice(0, 1200))
})
page.setDefaultTimeout(15000)
const screenshot = (name) =>
  page.screenshot({ path: 'test-results/phone-' + engine.name() + '-' + name + '.png' })
await page.context().route('**/*', async (route) => {
  const req = route.request(),
    url = new URL(req.url())
  if (url.protocol === 'blob:') return route.continue()
  if (url.origin !== origin || req.method() !== 'GET' || url.pathname.startsWith('/api/')) {
    outside.push(url.hostname)
    return route.abort()
  }
  if (offline) return route.continue()
  return route.fulfill({
    path: resolve('dist', url.pathname === '/' ? 'index.html' : url.pathname.slice(1)),
  })
})
try {
  assert.equal(statSync('test-results/phone.gguf').size, 352972352)
  await page.goto(origin)

  await click('AI')
  await button('Download AI · 353 MB').waitFor()
  await screenshot('setup')
  await page.getByText('Model details & file import').click()
  await page
    .getByLabel('Import AI model')
    .setInputFiles(resolve('test-results/phone.gguf'), { timeout: 60000 })
  const ready = page.getByText('On-device AI ready')
  const error = page.getByRole('alert').first()
  await ready.or(error).first().waitFor({ timeout: 100000 })
  assert(await ready.isVisible(), 'Installation failed')
  console.log('PASS', engine.name(), 'verified 353MB import')
  if (offline) {
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await page.context().setOffline(true)
  }
  await page.reload()
  await click('AI')
  await ready.waitFor()
  await page.getByLabel('Your goal').fill('Make a playable haunted mansion game demo in Godot.')
  await click('Plan my goal')
  await page
    .getByLabel('What should the player')
    .fill('Find the brass key and escape the locked room.')
  assert(await button('Generate draft').isDisabled())
  await page.getByLabel('Allow on-device AI').check()
  const start = Date.now()
  await click('Generate draft')
  const tick = setInterval(async () => {
    if (!page.isClosed())
      console.log(
        'progress',
        await page
          .getByRole('status')
          .allTextContents()
          .catch(() => []),
      )
  }, 10000)
  tick.unref()
  const review = page.locator('.review .editor')
  await review.or(error).first().waitFor({ timeout: 260000 })
  clearInterval(tick)
  assert(await review.isVisible(), 'Generation failed')
  console.log(
    'PASS',
    engine.name(),
    'generated quest in',
    Math.round((Date.now() - start) / 1000),
    'seconds',
    await page.getByLabel('Objective title').evaluateAll((items) => items.map((el) => el.value)),
  )
  await screenshot('draft')
  await button('0 Limit Coins, open history').waitFor()
  await page.locator('.review .editor input[maxlength="120"]').first().fill('Edited on this phone')
  await click('Approve & activate')
  await page.locator('.questrow').filter({ hasText: 'Edited on this phone' }).waitFor()
  await click('Home')
  await click('Hearth')
  await click('Fatherhood')
  await click('Planner')
  await page
    .getByLabel('What would you like to do?')
    .fill('Free indoor drawing activities for a child aged nine.')
  await page.getByLabel('Allow local AI for this request').check()
  await click('Suggest activities')
  await button('Return to offline ideas').or(error).first().waitFor({ timeout: 160000 })
  assert(await button('Return to offline ideas').isVisible(), 'Family AI failed')
  assert(
    !/backyard|outdoor/i.test((await page.locator('main:not([hidden])').innerText()).slice(-280)),
  )
  console.log('PASS family', (await page.locator('main:not([hidden])').innerText()).slice(-330))
  await click('AI')
  await page.getByText('Manage on-device AI').click()
  await click('Remove AI model')
  await button('Download AI · 353 MB').waitFor()
  await click('Quests')
  await page.locator('.questrow').filter({ hasText: 'Edited on this phone' }).waitFor()
  assert.deepEqual(outside, [])
  assert.deepEqual(errors, [])
  console.log('PASS approval, save after model deletion and no external or API requests')
} catch (e) {
  console.log((await page.locator('body').innerText()).slice(-850))
  await screenshot('error')
  throw e
} finally {
  await browser.close()
  await server?.close()
}
