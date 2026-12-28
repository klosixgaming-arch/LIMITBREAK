import { preview } from 'vite'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { day, fresh, shift } from '../src/engine.ts'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { chromium, webkit, devices } = await import('playwright-core')
const server = await preview({ preview: { host: '127.0.0.1', port: 4412, strictPort: true } })
const s = fresh()
s.profile.created = true
s.profile.name = 'Orion'
const today = day(new Date())
const xp = 240 * 100 + 1000
for (let n = 1; n <= 1000; n++) {
  let d = shift(today, -n)
  s.ledger.push({
    id: 'tx-' + n,
    day: d,
    source: d + '/read',
    at: +new Date(d + 'T12:00:00'),
    item: 'read',
    kind: 'award',
    branch: 'knowledge',
    xp: 25,
    coins: 5,
    axp: 25,
    skills: { Reading: 25 },
  })
}
assert.equal(
  xp,
  s.ledger.reduce((n, e) => e.xp + n, 0),
)
try {
  for (const engine of [chromium, webkit]) {
    const b = await engine.launch(engine === chromium ? { channel: 'chrome' } : {})
    try {
      const p = await b.newPage({
        ...devices['iPhone 13'],
        deviceScaleFactor: 1,
        reducedMotion: 'reduce',
      })
      p.setDefaultTimeout(22000)
      p.on('pageerror', (e) => console.log('error', e.message))
      const click = (label) => p.getByRole('button', { name: label, exact: true }).first().click()
      const restore = async (buffer) => {
        await click('Settings')
        await p
          .locator('dialog input[type=file][accept*="json"]')
          .setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer })
        await click('Restore save')
      }
      await p.goto(server.resolvedUrls.local[0])
      await restore(Buffer.from(JSON.stringify({ version: 5, save: s })))
      await p
        .locator('.hero')
        .getByText('Orion')
        .waitFor()
        .catch(async (e) => {
          console.log((await p.locator('body').innerText()).slice(-550))
          throw e
        })
      assert.match(await p.locator('.hero .eyebrow').innerText(), /level 25/i)
      await p.getByText('+13 XP', { exact: true }).first().waitFor()
      await p.locator('.tiles button').filter({ hasText: 'Knowledge' }).first().click()
      const dlg = p.locator('dialog')
      await dlg.locator('.node').filter({ hasText: 'Reading' }).getByText(/90%/).waitFor()
      await dlg.locator('.node').filter({ hasText: 'Memory' }).getByText(/100%/).waitFor()
      await dlg.getByText('Level 100 pacing').click()
      await dlg.getByText(/Three sessions a week/).waitFor()
      assert.ok(await dlg.evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
      await p.screenshot({ path: 'test-results/tree-' + engine.name() + '.png' })
      await click('Close')
      await click('Complete Complete a workout')
      await p
        .getByRole('button', { name: 'Undo Complete a workout', exact: true })
        .first()
        .waitFor()
      await click('XP history')
      await p.locator('dialog .climb summary').click()
      await p
        .locator('dialog .climb')
        .getByText(/85% XP rate/)
        .waitFor()
      await p
        .locator('.entry')
        .getByText(/15 base XP/)
        .waitFor()
      for (const width of [320, 390]) {
        await p.setViewportSize({ width, height: 844 })
        assert.ok(await p.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
      }
      await p.screenshot({ path: 'test-results/pace-' + engine.name() + '.png' })
      await click('Close')
      await p.reload()
      await p.getByText('+13 XP', { exact: true }).first().waitFor()
      if (engine === chromium) {
        await click('Settings')
        const download = p.waitForEvent('download')
        await click('Export save')
        const data = readFileSync(await (await download).path())
        const e = JSON.parse(data).save.ledger.find((e) => e.item === 'workout')
        assert.deepEqual([e.baseXP, e.xp, e.axp, e.coins], [15, 13, 60, 2])
        await click('Close')
        await restore(data)
        await p
          .getByRole('button', { name: 'Undo Complete a workout', exact: true })
          .first()
          .waitFor()
        await p.getByText('+13 XP', { exact: true }).first().waitFor()
      }
      console.log(
        engine.name(),
        'PASS original Level 25 import, 85% rewards, history, narrow layouts, reload',
      )
    } finally {
      await b.close()
    }
  }
} finally {
  await server.close()
}
