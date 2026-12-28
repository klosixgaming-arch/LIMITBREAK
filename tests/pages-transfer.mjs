import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { chromium, webkit, devices } = await import('playwright-core')
const target = process.env.TARGET || 'http://127.0.0.1:4173/'
const old = 'https://limitbreak-ascent-7j42.ornatelemur512.chatgpt.site/'
const opts = { ...devices['iPhone 13'], deviceScaleFactor: 1, reducedMotion: 'reduce' }
const button = (p, name) => p.getByRole('button', { name, exact: true }).first()
const tap = (p, name) => button(p, name).click()
const bar = (p, n, max) =>
  p
    .locator('.hero .xp')
    .filter({ hasText: n + ' / ' + max + ' XP' })
    .waitFor()
const create = async (p, url) => {
  await p.goto(url)
  await tap(p, 'Create character')
  await p.getByLabel('Character name').fill('Transfer')
  for (const name of ['Continue', 'Build strength', 'Continue', 'Continue', 'Save character'])
    await tap(p, name)
  if (url !== old) await tap(p, 'Begin journey')
}
const copy = async (p) => {
  await tap(p, 'Settings')
  const d = p.waitForEvent('download')
  await tap(p, 'Export save')
  return readFileSync(await (await d).path())
}
const restore = async (p, buffer) => {
  if (!(await p.locator('dialog').count())) await tap(p, 'Settings')
  await p
    .locator('input[type=file][accept*="json"]')
    .setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer })
  await tap(p, 'Restore save')
  await p.locator('dialog').waitFor({ state: 'hidden' })
}
let oldSave, modern
for (const engine of [chromium, webkit]) {
  const b = await engine.launch(engine === chromium ? { channel: 'chrome' } : {})
  const p = await b.newPage(opts)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.stack))
  p.setDefaultTimeout(11000)
  try {
    if (!oldSave) {
      const q = await b.newPage(opts)
      q.setDefaultTimeout(12000)
      await create(q, old)
      for (const label of [
        'Complete a workout',
        'Read for 20 minutes',
        'Write a journal entry',
        'Finish a focus session',
      ])
        await tap(q, 'Complete ' + label)
      await bar(q, 10, 200)
      oldSave = await copy(q)
      assert.equal(JSON.parse(oldSave).save.ledger.length, 4)
      await q.close()
      console.log('PASS previous public build exported a Level 2 character')
    }
    await create(p, target)
    await bar(p, 0, 500)
    await tap(p, 'Complete Complete a workout')
    await bar(p, 15, 500)
    await p.locator('.wash-link').first().click()
    await tap(p, 'Set penalty for Brush teeth')
    await p.locator('.wash .loss').filter({ hasText: 'Up to −5 XP' }).waitFor()
    for (const width of [320, 390]) {
      await p.setViewportSize({ width, height: 844 })
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    }
    await tap(p, 'Accept daily commitment')
    await button(p, 'Manage Brush teeth').waitFor()
    await tap(p, 'Complete Brush teeth')
    await button(p, 'Undo Brush teeth').waitFor()
    await p.locator('.wash').screenshot({ path: 'test-results/hygiene-' + engine.name() + '.png' })
    await tap(p, 'Undo Brush teeth')
    await tap(p, 'Confirm undo')
    await tap(p, 'Complete Brush teeth')
    await button(p, 'Undo Brush teeth').waitFor()
    await p.reload()
    await bar(p, 16, 500)
    if (!modern) modern = await copy(p)
    await restore(p, modern)
    await bar(p, 16, 500)
    await p.locator('.wash-link').first().click()
    await button(p, 'Undo Brush teeth').waitFor()
    await tap(p, 'Manage Brush teeth')
    await p.locator('dialog').waitFor()
    await tap(p, 'Close')
    await p.reload()
    {
      await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
      await bar(p, 16, 500)
      console.log(
        'Online shell',
        await p.evaluate(async () => [document.querySelector('script').src, await caches.keys()]),
      )
      await p.waitForFunction(async () => !!(await caches.match('/', { ignoreVary: true })))
      const online = await p.locator('script[type=module]').first().getAttribute('src')
      await p.context().setOffline(true)
      await p.reload()
      assert.equal(await p.locator('script[type=module]').first().getAttribute('src'), online)
      await bar(p, 16, 500)
      await p.context().setOffline(false)
    }
    await p.clock.setFixedTime(new Date(Date.now() + 3 * 86400000))
    await p.reload()
    await bar(p, 11, 500)
    await p.reload()
    await bar(p, 11, 500)
    await restore(p, oldSave)
    await bar(p, 10, 200)
    assert.match(await p.locator('.hero .eyebrow').innerText(), /level 2/i)
    await p.locator('.ascent').filter({ hasText: 'Quest complete' }).waitFor()
    await button(p, '26 Limit Coins, open history').waitFor()
    await tap(p, 'Complete Complete a workout')
    await bar(p, 25, 200)
    await p.reload()
    await button(p, '29 Limit Coins, open history').waitFor()
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      engine.name(),
      target,
      'Hygiene, undo, one penalty, refresh, linked backup, legacy save migration, preserved trophy and workout',
    )
  } catch (e) {
    console.log((await p.locator('body').innerText()).slice(-900), errors)
    throw e
  } finally {
    await b.close()
  }
}
