import { preview } from 'vite'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { chromium, webkit, devices } = await import('playwright-core')
const server = process.env.PUBLIC_URL
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4486, strictPort: true } })
const url = process.env.PUBLIC_URL || server.resolvedUrls.local[0]
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === webkit ? {} : { channel: 'chrome' })
    const p = await browser.newPage({
      ...devices['iPhone 13'],
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    })
    p.setDefaultTimeout(8000)
    const btn = (name) => p.getByRole('button', { name, exact: true }).first()
    const tap = (name) => btn(name).click()
    const text = (name) => p.getByText(name, { exact: true }).first().waitFor()
    const board = () => tap('The Daily Five')
    const open = async (day) => {
      await p.clock.setFixedTime(new Date(2027, 0, day, 12))
      await p.reload()
      await board()
    }
    const check = async (i) => {
      await tap('Complete Test ' + i)
      await btn('Uncheck Test ' + i).waitFor()
    }
    try {
      await p.clock.setFixedTime(new Date(2027, 0, 1, 12))
      await p.goto(url)
      if (process.env.PUBLIC_URL) {
        for (let i = 0; i < 6; i++) {
          await board()
          if (
            await btn('Require The Daily Five')
              .waitFor({ timeout: 3500 })
              .then(
                () => true,
                () => false,
              )
          )
            break
          await p.reload()
        }
      } else await board()
      for (let i = 1; i <= 5; i++) {
        await tap('Add task')
        await p.getByLabel('Task name', { exact: true }).fill('Test ' + i)
        await p.getByLabel('Repeat daily', { exact: true }).check()
        await tap('Save task')
        await check(i)
      }
      await text('5 lifetime Daily Five XP')
      await open(2)
      await tap('Require The Daily Five')
      await btn('Excuse today').waitFor()
      for (let i = 1; i <= 3; i++) await check(i)
      await text('Today · 2 remaining · Up to −2 XP')
      await p.setViewportSize({ width: 320, height: 740 })
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      await p.evaluate(async () => {
        await navigator.serviceWorker.ready
      })
      await p.waitForFunction(async () => !!(await caches.match('/', { ignoreVary: true })))
      await p.context().setOffline(true)
      await open(3)
      await btn('Excuse 2027-01-02').waitFor()
      await tap('Excuse today')
      await text('Today is protected · No loss')
      await open(4)
      await text('2 XP lost · 3 net Daily Five XP')
      await text('2027-01-02 · 3 done · −2 XP')
      await open(4)
      await text('2 XP lost · 3 net Daily Five XP')
      await open(5)
      await text('2027-01-03 · 0 done · 0 XP')
      await text('2 XP lost · 3 net Daily Five XP')
      await tap('Make optional')
      await btn('Require The Daily Five').waitFor()
      await open(9)
      await text('2 XP lost · 3 net Daily Five XP')
      console.log(
        'PASS',
        url,
        engine.name(),
        'required 3/5 −2, grace, offline, restart, excuse, pause, no double charge',
      )
    } catch (err) {
      console.log((await p.locator('body').innerText()).slice(-1150))
      throw err
    } finally {
      await browser.close()
    }
  }
} finally {
  await server?.close()
}
