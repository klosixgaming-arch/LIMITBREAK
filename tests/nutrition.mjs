import { preview } from 'vite'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { chromium, webkit, devices } = await import('playwright-core')
const server = await preview({ preview: { host: '127.0.0.1', port: 4425, strictPort: true } })
try {
  for (const engine of [chromium, webkit]) {
    const b = await engine.launch(engine === chromium ? { channel: 'chrome' } : {})
    const p = await b.newPage({
      ...devices['iPhone 13'],
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    })
    p.setDefaultTimeout(15000)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    const button = (name, root = p) =>
      root.getByRole('button', { name, exact: typeof name === 'string' }).first()
    const tap = (name) => button(name).click()
    const dlg = p.locator('dialog')
    const checkXP = async (n) =>
      p
        .locator('.hero .xp b')
        .filter({ hasText: new RegExp('^' + n + '$') })
        .waitFor()
    const open = async () => {
      await tap('Log activity')
      await dlg.locator('.food-link').click()
    }
    try {
      await p.goto(server.resolvedUrls.local[0])
      await tap('Complete Read for 20 minutes')
      await checkXP(25)
      await tap('Log activity')
      await dlg.locator('.meal-link').click()
      const healthy = p.locator('.daily-nutrition .meal-link')
      await healthy.waitFor()
      await p.screenshot({ path: 'test-results/healthy-' + engine.name() + '.png' })
      await healthy.click()
      assert.deepEqual(await dlg.locator('.check-costs b').allTextContents(), [
        '+2 XP',
        '+2 XP',
        '+2 XP',
      ])
      await tap('Cancel')
      await healthy.click()
      await tap('Confirm healthy eating')
      await dlg.waitFor({ state: 'hidden' })
      await healthy.click()
      assert.equal(await button('Confirm healthy eating').count(), 0)
      await tap('Undo reward')
      await tap('Confirm undo')
      await dlg.waitFor({ state: 'hidden' })
      await healthy.click()
      await tap('Confirm healthy eating')
      await dlg.waitFor({ state: 'hidden' })
      await tap('Home')
      await checkXP(27)
      await p.locator('.tiles .tile').first().click()
      await dlg.getByLabel('Other skill practice').selectOption({ label: 'Nutrition habits' })
      assert.ok(await button('Log meal prep · +10 XP').isDisabled())
      await tap('Close')
      await open()
      assert.ok(await button(/Confirm check-in/).isDisabled())
      await tap('Drink')
      await tap('Cancel')
      await checkXP(27)
      await open()
      await tap('Food')
      await tap('Both')
      await p.screenshot({ path: 'test-results/food-' + engine.name() + '.png' })
      for (const width of [320, 390]) {
        await p.setViewportSize({ width, height: 844 })
        assert.ok(await dlg.evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
      }
      assert.deepEqual(await dlg.locator('.check-costs b').allTextContents(), [
        '−10 XP',
        '−1 XP',
        '−1 XP',
      ])
      await tap('Confirm check-in')
      await checkXP(17)
      await button('5 Limit Coins, open history').waitFor()
      await p.reload()
      await checkXP(17)
      await p.locator('.tiles .tile').first().click()
      await dlg.locator('.food-link').click()
      await button('Undo check-in').waitFor()
      assert.equal(await dlg.locator('.food-choices').count(), 0)
      await tap('Done')
      if (engine === chromium) {
        await tap('Settings')
        const downloaded = p.waitForEvent('download')
        await tap('Export save')
        const buffer = readFileSync(await (await downloaded).path())
        const backup = JSON.parse(buffer.toString())
        const row = backup.save.ledger.find((e) => e.kind === 'nutrition')
        assert.deepEqual(
          [row.xp, row.coins, row.axp, row.nutrition, row.skills],
          [-10, 0, -1, 'Both', { 'Nutrition habits': -1 }],
        )
        const input = dlg.locator('input[type=file][accept*="json"]')
        row.xp = -11
        await input.setInputFiles({
          name: 'bad.json',
          mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(backup)),
        })
        await dlg.getByText(/Invalid or incompatible backup/).waitFor()
        await input.setInputFiles({ name: 'valid.json', mimeType: 'application/json', buffer })
        await tap('Restore save')
        await dlg.waitFor({ state: 'hidden' })
        await p.context().setOffline(true)
        await p.reload()
        await checkXP(17)
      }
      await tap('XP history')
      await tap('Undo check-in')
      assert.deepEqual(await dlg.locator('.check-costs b').allTextContents(), [
        '+10 XP',
        '+1 XP',
        '+1 XP',
      ])
      await tap('Confirm undo')
      await checkXP(27)
      await open()
      await tap('Drink')
      await tap('Confirm check-in')
      await checkXP(17)
      await p.reload()
      await checkXP(17)
      assert.deepEqual(errors, [])
      console.log(
        'PASS',
        engine.name(),
        'confirmation, cancel, combined entry, undo and re-log, refresh, phone widths',
        engine === chromium ? 'plus offline and backup validation' : '',
      )
    } catch (e) {
      console.log((await p.locator('body').innerText()).slice(-520), errors)
      throw e
    } finally {
      await b.close()
    }
  }
} finally {
  await server.close()
}
