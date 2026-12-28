import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { preview } from 'vite'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { chromium, webkit, devices } = await import('playwright-core')
const server = process.env.PUBLIC_URL
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4472, strictPort: true } })
const url = process.env.PUBLIC_URL || server.resolvedUrls.local[0]
let backup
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
    p.setDefaultTimeout(8500)
    const dlg = p.locator('dialog')
    const tap = async (name, root = p) =>
      root.getByRole('button', { name, exact: true }).first().click()
    const fill = (label, value) => dlg.getByLabel(label, { exact: true }).fill(value)
    const currency = () => p.getByRole('button', { name: '3 Limit Coins, open history' }).waitFor()
    const save = async () => {
      await tap('Save entry', dlg)
      await dlg.waitFor({ state: 'hidden' })
    }
    const shot = async (name) =>
      p.screenshot({ path: 'test-results/family-' + name + '-' + engine.name() + '.png' })
    const widths = async () => {
      for (const width of [320, 390]) {
        await p.setViewportSize({ width, height: 844 })
        assert.ok(
          await p.evaluate(() =>
            [document.documentElement, ...document.querySelectorAll('dialog,.kin,.kin-list')].every(
              (x) => x.scrollWidth <= x.clientWidth + 1,
            ),
          ),
        )
      }
    }
    const member = async (label) => {
      await p.locator('.kin-people button').filter({ hasText: label }).first().click()
    }
    try {
      await p.goto(url)
      await tap('Hearth')
      await tap('Fatherhood')
      await tap('Add member')
      await fill('Nickname', 'Scout')
      await save()
      await tap('Marriage')
      await tap('Add member')
      await fill('Nickname', 'River')
      await save()
      await tap('Home')
      await tap('Log activity')
      await tap('Complete Spend time with family', dlg)
      await tap('Scout · Fatherhood', dlg)
      await tap('River · Marriage', dlg)
      await fill('New member nickname', 'Fox')
      await tap('Add', dlg)
      await fill('Title', 'Park picnic')
      assert.equal(await dlg.locator('.kin-list [aria-pressed=true]').count(), 3)
      await widths()
      await shot('tag')
      await tap('Save family time · +15 XP', dlg)
      await currency()
      await p.locator('.hero .xp b').filter({ hasText: /^15$/ }).waitFor()
      await p.evaluate(async () => {
        await navigator.serviceWorker.ready
      })
      await p.waitForFunction(async () => !!(await caches.match('/', { ignoreVary: true })))
      await p.context().setOffline(true)
      await p.reload()
      await currency()
      await tap('Hearth')
      await member('Scout')
      await dlg.getByText('Shared memories · 1').waitFor()
      await shot('profile')
      await fill('Nickname', 'Skye')
      await save()
      await tap('Family')
      await tap('Album')
      await p.locator('.album .kin-names').filter({ hasText: 'Skye, River, Fox' }).waitFor()
      await tap('Add memory')
      await tap('Fox · Family', dlg)
      await fill('Title', 'Cards')
      await save()
      await currency()
      await tap('Records')
      await member('Fox')
      await dlg.getByText('Shared memories · 2').waitFor()
      await dlg.getByText('Park picnic').click()
      await tap('Fox · Family', dlg)
      await save()
      await member('Fox')
      await dlg.getByText('Shared memories · 1').waitFor()
      assert.equal(await dlg.getByText('Park picnic').count(), 0)
      await tap('Close', dlg)
      await p.context().setOffline(false)
      await tap('Settings')
      if (!backup) {
        const dl = p.waitForEvent('download')
        await tap('Export save')
        backup = readFileSync(await (await dl).path())
        const s = JSON.parse(backup).save
        assert.equal(s.ledger.filter((e) => e.item === 'family').length, 1)
        assert.ok(!JSON.stringify(s.ledger).includes('Skye'))
      }
      await dlg
        .locator('input[type=file][accept*="json"]')
        .setInputFiles({ name: 'test.json', mimeType: 'application/json', buffer: backup })
      await tap('Restore save', dlg)
      await dlg.waitFor({ state: 'hidden' })
      await tap('Hearth')
      await member('Skye')
      await dlg.getByText('Park picnic').waitFor()
      p.once('dialog', (d) => d.accept())
      await tap('Delete entry', dlg)
      await dlg.waitFor({ state: 'hidden' })
      await member('River')
      await dlg.getByText('Park picnic').click()
      assert.equal(await dlg.locator('.kin-list [aria-pressed=true]').count(), 1)
      await tap('Close', dlg)
      await tap('Family')
      await tap('Album')
      await widths()
      await p.locator('.album .kin-names').filter({ hasText: 'River' }).waitFor()
      await shot('album')
      await currency()
      assert.deepEqual(errors, [])
      console.log(
        'PASS',
        url,
        engine.name(),
        'Family time, multiple members, rename, tags, single credit, offline, transfer, unlinking and profile deletion',
      )
    } catch (e) {
      console.log((await p.locator('body').innerText()).slice(-800), errors)
      await shot('fail')
      throw e
    } finally {
      await b.close()
    }
  }
} finally {
  await server?.close()
}
