import { preview } from 'vite'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { chromium, webkit, devices } = await import('playwright-core')
const server = await preview({ preview: { host: '127.0.0.1', port: 4432, strictPort: true } })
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
    const dlg = p.locator('dialog')
    const button = (name) => p.getByRole('button', { name, exact: true }).first()
    const tap = (name) => button(name).click()
    const link = p.locator('.weekly-link').first()
    const shot = (name) =>
      p.screenshot({ path: 'test-results/' + name + '-' + engine.name() + '.png' })
    const widths = async () => {
      for (const width of [320, 390]) {
        await p.setViewportSize({ width, height: 844 })
        assert.ok(
          await p.evaluate(() =>
            [document.documentElement, document.querySelector('dialog')].every(
              (x) => x.scrollWidth <= x.clientWidth + 1,
            ),
          ),
        )
      }
    }
    const date = new Date()
    date.setHours(12, 0, 0, 0)
    const go = async (n) => {
      const d = new Date(date)
      d.setDate(date.getDate() + n)
      await p.clock.setFixedTime(d)
      await p.reload()
    }
    const log = async (n) => {
      await go(n)
      await tap('Complete Complete a workout')
      await tap('Complete Read for 20 minutes')
      await tap('Log activity')
      await dlg.locator('.activity .line').filter({ hasText: 'Review study notes' }).first().click()
      await button((n === 0 ? 12 : n === 2 ? 24 : 36) + ' Limit Coins, open history').waitFor()
    }
    try {
      await p.clock.setFixedTime(date)
      await p.goto(server.resolvedUrls.local[0])
      await tap('Quests')
      await link.click()
      await widths()
      await dlg.getByText('Up to −150 XP', { exact: true }).waitFor()
      await shot('goal-setup')
      await tap('Next Monday')
      await tap('Start today')
      assert.ok(await button('Accept Critical goal').isDisabled())
      await dlg.getByLabel('Make this weekly goal required').check()
      await tap('Accept Critical goal')
      await dlg.waitFor({ state: 'hidden' })
      await log(0)
      await log(2)
      await log(5)
      await tap('Quests')
      await link.click()
      await dlg.getByText(/3 \/ 3 training days/).waitFor()
      await widths()
      await shot('goal-progress')
      await tap('Close')
      if (engine === chromium) {
        await tap('Settings')
        const download = p.waitForEvent('download')
        await tap('Export save')
        const buffer = readFileSync(await (await download).path())
        const legacy = JSON.parse(buffer.toString())
        // Simulate the older export format, before file checksums.
        delete legacy.marker
        delete legacy.savedAt
        delete legacy.checksum
        const plan = legacy.save.plans.find((x) => x.weeklyTraining)
        delete legacy.save.profile.separateCaps
        legacy.save.profile.weekCap = 120
        plan.terms.weekCap = 120
        plan.terms.loss = 600
        assert.equal(plan.runs[0].result, 'Completed')
        await dlg.locator('input[type=file][accept*="json"]').setInputFiles({
          name: 'goal.json',
          mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(legacy)),
        })
        await tap('Restore save')
        await dlg.waitFor({ state: 'hidden' })
        await p.context().setOffline(true)
      }
      await go(9)
      await tap('Quests')
      await link.click()
      await tap('Excuse this week')
      await tap('Confirm exemption')
      await dlg.waitFor({ state: 'hidden' })
      await go(16)
      await p.locator('.hero .xp b').filter({ hasText: /^180$/ }).waitFor()
      await go(23)
      await p.locator('.hero .xp b').filter({ hasText: /^30$/ }).waitFor()
      await tap('XP history')
      await dlg.getByText(/Critical · Due/).waitFor()
      await dlg.getByText('-150 XP', { exact: true }).waitFor()
      await dlg.getByText('150 / 300 XP', { exact: true }).waitFor()
      await dlg.getByText('30 / 30 XP', { exact: true }).waitFor()
      await shot('workout-caps')
      await tap('Close')
      await go(24)
      await p.locator('.hero .xp b').filter({ hasText: /^30$/ }).waitFor()
      assert.deepEqual(errors, [])
      console.log(
        'PASS',
        engine.name(),
        'opt in, 3-day completion, recovery week, one 150 XP loss with separate budgets, refresh, mobile widths',
        engine === chromium ? 'offline and backup restore' : '',
      )
    } catch (e) {
      await shot('weekly-fail')
      console.log((await p.locator('body').innerText()).slice(-530), errors)
      throw e
    } finally {
      await b.close()
    }
  }
} finally {
  await server.close()
}
