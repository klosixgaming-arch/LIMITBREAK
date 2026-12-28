import { preview } from 'vite'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { chromium, webkit, devices } = await import('playwright-core')
const server = await preview({ preview: { host: '127.0.0.1', port: 4426, strictPort: true } })
try {
  for (const engine of [chromium, webkit]) {
    const b = await engine.launch(engine === chromium ? { channel: 'chrome' } : {})
    const p = await b.newPage({
      ...devices['iPhone 13'],
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    })
    p.setDefaultTimeout(12000)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    const tap = (name) => p.getByRole('button', { name, exact: true }).first().click()
    const dlg = p.locator('dialog')
    const fill = (name, value) => dlg.locator('[name="' + name + '"]').fill(value)
    const open = async () => {
      await tap('Log activity')
      await dlg.locator('.meal-link').click()
      await p.locator('.meal-log').waitFor()
    }
    const check = async () => {
      for (const width of [320, 390]) {
        await p.setViewportSize({ width, height: 844 })
        assert.ok(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll('dialog[open],.meal-log'),
            ].every((d) => d.scrollWidth <= d.clientWidth + 1),
          ),
          'horizontal overflow',
        )
      }
    }
    const xp = () => p.locator('.hero .xp b').filter({ hasText: /^25$/ }).waitFor()
    const shot = (name) =>
      p.screenshot({ path: 'test-results/' + name + '-' + engine.name() + '.png' })
    try {
      await p.goto(server.resolvedUrls.local[0])
      await tap('Complete Read for 20 minutes')
      await xp()
      await open()
      await check()
      await tap('Add entry')
      await fill('name', 'Oatmeal')
      await fill('servings', '1.5')
      await fill('portion', '1 cup')
      await dlg.locator('select').selectOption('Breakfast')
      await dlg.locator('summary').click()
      await fill('kcal', '210')
      await fill('protein', '10')
      await fill('notes', 'With berries')
      await check()
      await shot('entry')
      await tap('Save entry')
      await p.getByText('Oatmeal', { exact: true }).first().waitFor()
      const values = () => p.locator('.meal-summary b').allTextContents()
      assert.deepEqual(await values(), ['315', '15', '—', '—'])
      await tap('Repeat Oatmeal')
      assert.equal(await dlg.locator('[name=notes]').inputValue(), '')
      await tap('Drink')
      await fill('name', 'Oat milk')
      await fill('servings', '1')
      await fill('kcal', '120')
      await fill('protein', '')
      await tap('Save entry')
      await p.getByText('Oat milk', { exact: true }).first().waitFor()
      assert.deepEqual(await values(), ['435', '15*', '—', '—'])
      await check()
      await p.evaluate(() => window.scrollTo(0, 0))
      await shot('meals')
      await tap('Edit Oat milk')
      await fill('servings', '0.5')
      await tap('Save changes')
      await dlg.waitFor({ state: 'hidden' })
      assert.deepEqual(await values(), ['375', '15*', '—', '—'])
      await tap('Previous day')
      await tap('Add entry')
      await fill('name', 'Soup')
      await tap('Save entry')
      await p.getByText('Soup', { exact: true }).waitFor()
      await tap('Back to today')
      await tap('History')
      await p.getByRole('searchbox').fill('berries')
      assert.equal(await p.locator('.meal-row').count(), 1)
      await tap('Edit Oatmeal')
      await tap('Delete entry')
      await tap('Keep entry')
      await tap('Delete entry')
      await tap('Confirm delete')
      await dlg.waitFor({ state: 'hidden' })
      await tap('Diary')
      assert.deepEqual(await values(), ['60', '—', '—', '—'])
      await p.locator('.daily-nutrition .food-link').click()
      await tap('Cancel')
      await tap('Home')
      await xp()
      if (engine === chromium) {
        await tap('Settings')
        const download = p.waitForEvent('download')
        await tap('Export save')
        const buffer = readFileSync(await (await download).path())
        const backup = JSON.parse(buffer.toString())
        assert.equal(backup.save.realm.foods.length, 2)
        const input = dlg.locator('input[type=file][accept*="json"]')
        backup.save.realm.foods[0].servings = -1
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
      }
      await p.reload()
      await xp()
      await p.locator('.tiles .tile').first().click()
      await dlg.locator('.meal-link').click()
      await p.locator('.meal-log').waitFor()
      assert.deepEqual(await values(), ['60', '—', '—', '—'])
      await tap('Previous day')
      await p.getByText('Soup', { exact: true }).waitFor()
      await tap('Repeat Soup')
      await tap('Save entry')
      await dlg.waitFor({ state: 'hidden' })
      await p.reload()
      await open()
      await tap('Previous day')
      assert.equal(await p.locator('.meal-row').count(), 2)
      assert.deepEqual(errors, [])
      console.log(
        'PASS',
        engine.name(),
        'log, repeat, edits, totals, search, delete, phone layout, persistent reload',
        engine === chromium ? 'plus offline and backup restore' : '',
      )
    } catch (e) {
      await shot('failed')
      console.log((await p.locator('body').innerText()).slice(-600), errors)
      throw e
    } finally {
      await b.close()
    }
  }
} finally {
  await server.close()
}
