import { preview } from 'vite'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { chromium, webkit, devices } = await import('playwright-core')
const server = process.env.PUBLIC_URL
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4475, strictPort: true } })
const url = process.env.PUBLIC_URL || server.resolvedUrls.local[0]
let saved
try {
  for (const engine of [chromium, webkit]) {
    const b = await engine.launch(engine === webkit ? {} : { channel: 'chrome' })
    const p = await b.newPage({
      ...devices['iPhone 13'],
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    })
    p.setDefaultTimeout(7900)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    const modal = p.locator('dialog')
    const btn = (name, root = p) => root.getByRole('button', { name, exact: true }).first()
    const tap = (name, root) => btn(name, root).click()
    const shot = (n) =>
      p.screenshot({ path: 'test-results/journey-' + n + '-' + engine.name() + '.png' })
    const resize = async (width, height = 844) => {
      await p.setViewportSize({ width, height })
      const sizes = await p.evaluate(() =>
        [document.documentElement, ...document.querySelectorAll('dialog,.header-inner')].map(
          (x) => [x.scrollWidth, x.clientWidth],
        ),
      )
      assert(
        sizes.every(([w, n]) => w <= n + 1),
        'Overflow at ' + width + ': ' + JSON.stringify(sizes),
      )
    }
    const close = () => tap('Close', modal)
    const hidden = () => modal.waitFor({ state: 'hidden' })
    const setup = async (title, name) => {
      await tap(title)
      await modal.getByLabel('Character name').fill(name)
      await tap('Continue')
      if (title === 'Create character') await tap('Build strength')
      await tap('Continue')
      await tap('Continue')
      await tap('Save character')
    }
    try {
      await p.goto(url)
      await btn('Create character').waitFor()
      await p.evaluate(() => document.fonts.ready)
      await hidden()
      await tap('Open tutorials')
      assert.equal(await btn('Replay welcome').count(), 0)
      await close()
      await setup('Create character', 'Phoenix')
      await modal.getByText('Welcome to the journey', { exact: true }).waitFor()
      await modal.getByText('Phoenix', { exact: true }).waitFor()
      await shot('welcome')
      await resize(320, 568)
      await shot('small')
      await resize(390)
      await tap('Take the quick tour')
      await modal.getByText('Step 1 of 4').waitFor()
      await tap('Next')
      await modal.getByText('0 / 500 XP').waitFor()
      await shot('levels')
      await tap('Back')
      await modal.getByText('Step 1 of 4').waitFor()
      for (let n = 2; n <= 4; n++) {
        await tap('Next')
        await modal.getByText('Step ' + n + ' of 4').waitFor()
      }
      await tap('Finish tour')
      await hidden()
      await tap('Profile', p.locator('nav'))
      await setup('Edit character', 'Phoenix Two')
      await hidden()
      await tap('Tutorials')
      await shot('library')
      await tap('Replay welcome')
      await modal.getByText('Phoenix Two', { exact: true }).waitFor()
      await tap('Begin journey')
      await hidden()
      await tap('Settings')
      if (!saved) {
        const dl = p.waitForEvent('download')
        await tap('Export save')
        saved = readFileSync(await (await dl).path())
        const s = JSON.parse(saved).save
        assert.equal(s.ledger.length, 0)
        assert.equal(s.plans.length, 0)
      }
      await modal
        .locator('input[type=file][accept*="json"]')
        .setInputFiles({ name: 'transfer.json', mimeType: 'application/json', buffer: saved })
      await tap('Restore save')
      await hidden()
      await p
        .locator('.hero h1')
        .filter({ hasText: /Phoenix Two/i })
        .waitFor()
      await p.evaluate(async () => {
        await navigator.serviceWorker.ready
      })
      await p.waitForFunction(async () => !!(await caches.match('/', { ignoreVary: true })))
      await p.context().setOffline(true)
      await p.reload()
      await btn('Log activity').waitFor()
      await hidden()
      await shot('home')
      for (const w of [320, 360, 370, 375, 390, 768, 821, 921, 1001, 1200, 390]) await resize(w)
      await tap('Open tutorials')
      const search = modal.getByLabel('Search tutorials')
      await search.fill('ZZZ no match')
      assert.equal(await p.locator('.guide-row').count(), 0)
      await tap('Clear search')
      await search.fill('hygien')
      await p.locator('.guide-row').filter({ hasText: 'Check off daily hygiene' }).click()
      await tap('All tutorials')
      assert.equal(await search.inputValue(), 'hygien')
      await p.locator('.guide-row').filter({ hasText: 'Check off daily hygiene' }).click()
      await tap('Open hygiene')
      await p.locator('.wash').waitFor()
      await tap('Open tutorials')
      await modal.locator('.guide-start button').click()
      await tap('All tutorials')
      const rows = modal.locator('.guide-row')
      assert.equal(await rows.count(), 25)
      await resize(320, 568)
      for (let i = 0; i < 25; i++) {
        await rows.nth(i).click()
        assert.equal(await modal.locator('li').count(), 3)
        await resize(320, 568)
        await modal.locator('.primary').click()
        await p.locator('.journey-lesson').waitFor({ state: 'hidden' })
        if (await modal.count()) await close()
        await tap('Open tutorials')
      }
      await close()
      await tap('Home', p.locator('nav'))
      await p.locator('.hero .xp b').filter({ hasText: /^0$/ }).waitFor()
      assert.deepEqual(errors, [])
      console.log(
        'PASS',
        url,
        engine.name(),
        'New character, tour, edit, replay, backup restore, offline restart, search, all 25 guide destinations, widths, no XP',
      )
    } catch (e) {
      console.log((await p.locator('body').innerText()).slice(-680), errors)
      await shot('failure')
      throw e
    } finally {
      await b.close()
    }
  }
} finally {
  await server?.close()
}
