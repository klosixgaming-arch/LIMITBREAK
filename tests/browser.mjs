import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const dir = resolve('test-results')
mkdirSync(dir, { recursive: true })
const profile = mkdtempSync(dir + '/browser-')
const server = await preview({ preview: { host: '127.0.0.1', port: 4399, strictPort: true } })
const origin = 'http://127.0.0.1:4399'
const errors = []
let browser, p
const boot = async (offline = false) => {
  browser = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    headless: true,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
    offline,
  })
  p = browser.pages()[0] || (await browser.newPage())
  p.setDefaultTimeout(10000)
  p.on('pageerror', (e) => errors.push(e))
  await p.goto(origin)
  await p.locator('.hero').waitFor()
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
}
const btn = (name, root = p) => root.getByRole('button', { name, exact: true }).first()
const click = async (name, root) => btn(name, root).click()
const label = (name) => modal().getByLabel(name).first()
const modal = () => p.locator('dialog')
const shot = async (name) => p.screenshot({ path: dir + '/' + name + '.png' })
const noOverflow = async () => {
  const d = await p.evaluate(() => [
    document.documentElement.scrollWidth,
    innerWidth,
    document.querySelector('dialog')?.scrollWidth ?? 0,
    document.querySelector('dialog')?.clientWidth ?? 0,
  ])
  assert.ok(d[0] <= d[1] && d[2] <= d[3] + 1, 'Overflow at ' + d.join(','))
}
const hero = async (text) => p.locator('.hero').getByText(text, { exact: true }).first().waitFor()
const close = async () => click('Close')
const coins = async (n) => btn(n + ' Limit Coins, open history').waitFor()
const log = async (title) => click('Complete ' + title)
const accept = async (item) => {
  await click('New commitment')
  await label('Activity').selectOption(item)
  await label('Make this commitment required').check()
  await modal()
    .getByText(/Up to −15 XP/)
    .waitFor()
  await click('Accept commitment')
  await modal().waitFor({ state: 'hidden' })
}
try {
  await boot()
  await coins(0)
  await click('Create character')
  await shot('setup')
  await label('Character name').fill('Julius')
  await click('Portrait 2')
  await click('Continue')
  await click('Build strength')
  await click('Continue')
  await label('Preferred units').selectOption('Metric')
  await label('Baseline measurements and abilities (optional)').fill('Reading 10 pages a day')
  await click('Continue')
  await click('Hardcore')
  await modal().locator('.tier-guide summary').click()
  await modal().getByText('300 XP', { exact: true }).waitFor()
  await modal().locator('.tier-guide summary').click()
  await click('Balanced')
  await shot('difficulty')
  await click('Save character')
  await click('Begin journey')
  await hero('Julius')
  await log('Complete a workout')
  await coins(3)
  await p.locator('.tiles button').first().click()
  await modal().getByText('30 / 100 XP', { exact: true }).first().waitFor()
  await shot('physical')
  await close()
  for (const title of ['Read for 20 minutes', 'Write a journal entry', 'Finish a focus session'])
    await log(title)
  await coins(15)
  assert.match(await p.locator('.hero .eyebrow').innerText(), /LEVEL 1/i)
  await p.locator('button.ascent').click()
  await close()
  await shot('level')
  await click('XP history')
  await label('Search history').fill('Reading')
  assert.equal(await p.locator('.entry').count(), 1)
  await click('Undo award')
  await click('Confirm undo')
  await coins(10)
  await log('Read for 20 minutes')
  await coins(13)
  await click('Settings')
  const download = p.waitForEvent('download')
  await click('Export save')
  const file = await download
  const data = readFileSync(await file.path())
  assert.equal(JSON.parse(data.toString()).save.ledger.length, 6)
  await click('Delete local data')
  await p.getByLabel('Type DELETE to confirm').fill('DELETE')
  await click('Delete everything')
  await coins(0)
  await click('Settings')
  await p.locator('input[type=file][accept*="json"]').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":2}'),
  })
  await modal()
    .getByText(/Invalid or incompatible/)
    .waitFor()
  await p
    .locator('input[type=file][accept*="json"]')
    .setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer: data })
  await click('Restore save')
  await coins(13)
  await browser.close()
  await boot(true)
  await hero('Julius')
  await coins(13)
  assert.equal(await p.locator('.toast').count(), 0, 'no replayed rewards on restart')
  await shot('phone')
  console.log(
    'PASS character, multi-skill XP, level changes, search, undo, export, erase, restore, offline browser restart',
  )
  await click('Skills')
  await click('Edit tracked attributes')
  await label('Mental').uncheck()
  await click('Save attributes')
  await p.locator('.tiles .tile').first().click()
  await click('Log practice · +4 XP')
  await coins(13)
  await click('AI')
  await click('Set a commitment')
  await label('Activity').selectOption('workout')
  assert.equal(await label('Make this commitment required').count(), 0)
  await close()
  await click('Profile')
  await p.getByText('Reading 10 pages a day').waitFor()
  await click('Edit character')
  await close()
  await click('Quests')
  await accept('plan')
  await p.locator('.activity .line').filter({ hasText: 'Plan tomorrow' }).first().click()
  await click('Excuse without penalty')
  await accept('study')
  await shot('quests')
  await p.locator('.activity .line').filter({ hasText: 'Review study notes' }).first().click()
  await click('Reschedule')
  await accept('plan')
  await p.locator('.activity .line').filter({ hasText: 'Plan tomorrow' }).first().click()
  const tomorrow = new Date(Date.now() + 86400000)
  const iso = [
    tomorrow.getFullYear(),
    String(tomorrow.getMonth() + 1).padStart(2, '0'),
    String(tomorrow.getDate()).padStart(2, '0'),
  ].join('-')
  await label('Due by end of day').fill(iso)
  await click('Reschedule')
  await click('Settings')
  await label('From').fill(iso)
  await label('Through').fill(iso)
  await click('Add rest dates')
  await label('Reduce motion').check()
  await click('Save settings')
  await p.locator('.reduce').waitFor()
  await p.reload()
  await coins(13)
  await p.clock.setFixedTime(new Date(Date.now() + 3 * 86400000))
  await p.reload()
  await coins(13)
  await click('13 Limit Coins, open history')
  await modal()
    .getByText(/Required miss/)
    .waitFor()
  await modal()
    .getByText(/Rest day/)
    .waitFor()
  assert.equal(await modal().getByText('-15 XP', { exact: true }).count(), 1)
  await close()
  await p.reload()
  await click('13 Limit Coins, open history')
  assert.equal(await modal().getByText('-15 XP', { exact: true }).count(), 1)
  await close()
  console.log(
    'PASS offline skill practice, protected activities, deadline deductions exactly once across reloads',
  )
  for (const width of [320, 375, 390, 428, 768, 820, 865, 1024, 1440]) {
    await p.setViewportSize({ width, height: 844 })
    for (const page of ['Skills', 'Quests', 'AI', 'Profile', 'Home']) {
      await click(page, p.locator('nav'))
      await noOverflow()
    }
    for (const name of ['Settings', 'Log activity', 'XP history', 'New commitment']) {
      await click(name)
      await modal().waitFor()
      await noOverflow()
      await close()
    }
  }
  const other = await browser.newPage()
  await other.clock.setFixedTime(new Date(Date.now() + 3 * 86400000))
  await other.goto(origin)
  await other.locator('.hero').waitFor()
  await Promise.all(
    [p, other].map((tab) =>
      tab
        .getByRole('button', { name: 'Complete Complete a workout', exact: true })
        .first()
        .evaluate((el) => el.click()),
    ),
  )
  await coins(16)
  await other.reload()
  await btn('16 Limit Coins, open history', other).waitFor()
  await other.close()
  await p.reload()
  await coins(16)
  console.log(
    'PASS backup rejection, rescheduling, rest exemption, settings and concurrent duplicate prevention',
  )
  assert.deepEqual(errors, [])
  console.log(
    'PASS five navigation destinations and four dialogs at nine widths, no page exceptions',
  )
} catch (err) {
  console.error(errors)
  if (p && !p.isClosed()) {
    console.error((await p.locator('body').innerText()).slice(-1900))
    await shot('failure')
  }
  throw err
} finally {
  await browser?.close()
  await server.close()
  rmSync(profile, { recursive: true, force: true, maxRetries: 3 })
}
