import { preview } from 'vite'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { webkit, devices } = await import('playwright-core')
const server = await preview({ preview: { host: '127.0.0.1', port: 4398, strictPort: true } })
let browser
try {
  browser = await webkit.launch({ headless: true })
  const p = await browser.newPage({
    ...devices['iPhone 13'],
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  })
  const errors = []
  p.on('pageerror', (e) => {
    console.error(e)
    errors.push(e)
  })
  p.setDefaultTimeout(5000)
  const tap = (name, root = p) => root.getByRole('button', { name, exact: true }).first().tap()
  await p.goto('http://127.0.0.1:4398/')
  await p.locator('.hero').waitFor()
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: 'test-results/webkit.png' })
  await tap('Create character')
  await p.getByLabel('Character name').fill('Vanguard')
  await p.locator('input[type=file]').setInputFiles('public/icon-192.png')
  await p.getByRole('button', { name: 'Portrait 5' }).waitFor()
  await tap('Continue')
  await tap('Learn more')
  await tap('Continue')
  await tap('Continue')
  await tap('Casual')
  await tap('Save character')
  await tap('Begin journey')
  await p.getByText('Vanguard', { exact: true }).waitFor()
  await tap('Complete Read for 20 minutes')
  await p.getByRole('button', { name: '5 Limit Coins, open history' }).waitFor()
  await p.reload()
  await p.getByRole('button', { name: '5 Limit Coins, open history' }).waitFor()
  await p.getByText('Vanguard', { exact: true }).waitFor()
  for (const tab of ['Skills', 'Quests', 'AI', 'Profile', 'Home']) {
    await tap(tab, p.locator('nav'))
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  }
  await tap('Settings')
  await p.screenshot({ path: 'test-results/webkit-settings.png' })
  await tap('Close')
  assert.deepEqual(errors, [])
  console.log(
    'PASS WebKit with iPhone 13 emulation, upload, onboarding, touch navigation and saved XP',
  )
} finally {
  await browser?.close()
  await server.close()
}
