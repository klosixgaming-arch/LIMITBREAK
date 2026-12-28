import { preview } from 'vite'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { chromium, webkit, devices } = await import('playwright-core')
const server = process.env.PUBLIC_URL
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4493, strictPort: true } })
const url = process.env.PUBLIC_URL || server.resolvedUrls.local[0]
try {
  for (const engine of [chromium, webkit]) {
    const b = await engine.launch(engine === webkit ? {} : { channel: 'chrome' })
    const p = await b.newPage({
      ...devices['iPhone 13'],
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(9500)
    const btn = (name) => p.getByRole('button', { name, exact: true }).first()
    const tap = (name) => btn(name).click()
    const field = (name) => p.getByLabel(name, { exact: true })
    const text = (t) => p.getByText(t, { exact: true }).first().waitFor()
    const home = () => p.locator('nav').getByRole('button', { name: 'Home' }).click()
    const faith = 'Faith & Religion'
    const daily = 'The Daily Five'
    const toggle = async () => {
      await tap('Settings')
      await p.getByRole('checkbox', { name: faith, exact: true }).click()
      await tap('Save settings')
      await p.locator('dialog').waitFor({ state: 'hidden' })
    }
    const fit = async (name) => {
      for (const width of [320, 390]) {
        await p.setViewportSize({ width, height: 844 })
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      }
      await p.screenshot({
        path: 'test-results/' + name + '-' + engine.name() + '.png',
        fullPage: true,
      })
    }
    try {
      await p.goto(url)
      if (process.env.PUBLIC_URL)
        for (let i = 0; i < 4; i++) {
          if (
            await btn(daily)
              .waitFor({ timeout: 3000 })
              .then(
                () => true,
                () => false,
              )
          )
            break
          await p.reload()
        }
      await btn(daily).waitFor()
      assert.equal(await btn(faith).count(), 0)
      await tap('Open tutorials')
      await field('Search tutorials').fill('prayer')
      await p.locator('.guide-row').filter({ hasText: 'Track faith' }).click()
      await tap('Open faith settings')
      await field(faith).check()
      await tap('Save settings')
      await tap(faith)
      await tap('Daily prayer')
      await field('Private note (optional)').fill('A quiet morning')
      await tap('Log practice')
      await p.locator('dialog').waitFor({ state: 'hidden' })
      await tap('Church attendance')
      await tap('Log practice')
      await p.locator('dialog').waitFor({ state: 'hidden' })
      await fit('faith')
      await home()
      await p.locator('.hero .xp b').filter({ hasText: /^15$/ }).waitFor()
      await toggle()
      assert.equal(await btn(faith).count(), 0)
      await p.reload()
      await btn(daily).waitFor()
      assert.equal(await btn(faith).count(), 0)
      await toggle()
      await tap(faith)
      await tap('Daily prayer')
      assert.equal(await p.locator('dialog textarea').inputValue(), 'A quiet morning')
      await tap('Close')
      await home()
      await tap(daily)
      const entries = ['Dishes', 'Trash', 'Oil change', 'Floors', 'Laundry', 'Groceries']
      for (const title of entries) {
        await tap('Add task')
        await field('Task name').fill(title)
        if (title === 'Dishes') await field('Repeat daily').check()
        await tap('Save task')
        await btn('Complete ' + title).waitFor()
      }
      for (const title of entries.slice(0, 4)) await tap('Complete ' + title)
      await text('0 lifetime Daily Five XP')
      await fit('five')
      await tap('Complete Laundry')
      await text('5 lifetime Daily Five XP')
      await text('Daily goal met · +5 Daily Five XP')
      await tap('Complete Groceries')
      await tap('Uncheck Groceries')
      await text('5 lifetime Daily Five XP')
      await tap('Uncheck Laundry')
      await text('0 lifetime Daily Five XP')
      await tap('Complete Laundry')
      await text('5 lifetime Daily Five XP')
      await tap('Edit Groceries')
      await tap('Remove task')
      await p.locator('dialog').waitFor({ state: 'hidden' })
      await tap('Settings')
      const promise = p.waitForEvent('download')
      await tap('Export save')
      const saved = readFileSync(await (await promise).path())
      const data = JSON.parse(saved).save
      assert.equal(data.realm.devotions.length, 2)
      assert.equal(data.realm.board.checks.length, 5)
      await p
        .locator('dialog input[accept*="json"]')
        .setInputFiles({ name: 'test.json', mimeType: 'application/json', buffer: saved })
      await tap('Restore save')
      await p.evaluate(async () => {
        await navigator.serviceWorker.ready
      })
      await p.waitForFunction(async () => !!(await caches.match('/', { ignoreVary: true })))
      await p.context().setOffline(true)
      await p.reload()
      await tap(daily)
      await text('5 lifetime Daily Five XP')
      await home()
      await tap(faith)
      await p
        .getByText(/A quiet morning/)
        .first()
        .waitFor()
      assert.deepEqual(errors, [])
      console.log(
        'PASS',
        url,
        engine.name(),
        'Daily Five, reversible threshold, Faith toggle and history, tutorial, backup and offline restart',
      )
    } catch (e) {
      console.log((await p.locator('body').innerText()).slice(-850), errors)
      throw e
    } finally {
      await b.close()
    }
  }
} finally {
  await server?.close()
}
