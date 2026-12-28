import { preview } from 'vite'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { fresh, day } from '../src/engine.ts'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { webkit, chromium, devices } = await import('playwright-core')
const server = await preview({ preview: { host: '127.0.0.1', port: 4403, strictPort: true } })
const url = 'http://127.0.0.1:4403'
async function suite(engine) {
  const isWeb = engine === webkit
  const browser = await engine.launch(isWeb ? {} : { channel: 'chrome' })
  const p = await browser.newPage({
    ...devices['iPhone 13'],
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(8500)
  const errors = []

  p.on('pageerror', (e) => {
    errors.push(e)
    console.error(e)
  })
  const dialog = p.locator('dialog')
  const btn = (name, node = p) => node.getByRole('button', { name, exact: true }).first()
  const click = async (name, node) => btn(name, node).click()
  const close = async () => click('Close', dialog)
  const fill = (label, value) => dialog.getByLabel(label, { exact: true }).first().fill(value)
  const shot = (name) =>
    p.screenshot({ path: 'test-results/' + engine.name() + '-' + name + '.png' })
  const coins = (n) => btn(n + ' Limit Coins, open history').waitFor()
  const plan = (name) => p.locator('.questrow').filter({ hasText: name }).first()
  const overflow = async () => {
    const metrics = await p.evaluate(() => [
      document.documentElement.scrollWidth,
      innerWidth,
      document.querySelector('dialog')?.scrollWidth || 0,
      document.querySelector('dialog')?.clientWidth || 0,
    ])
    assert(
      metrics[0] <= metrics[1] + 1 && metrics[2] <= metrics[3] + 1,
      'Horizontal overflow ' + metrics,
    )
  }
  try {
    const date = day(new Date())
    const save = fresh()
    delete save.plans
    save.profile.name = 'Legacy'
    save.ledger = [
      {
        id: 'tx-1',
        source: date + '/workout',
        at: Date.now(),
        day: date,
        item: 'workout',
        kind: 'award',
        branch: 'physical',
        xp: 60,
        axp: 60,
        coins: 12,
        skills: { Strength: 30, Endurance: 30 },
      },
    ]
    await p.goto(url + '/licenses.txt')
    await p.evaluate(
      (data) =>
        new Promise((ok, bad) => {
          const request = indexedDB.open('limitbreak', 1)
          request.onupgradeneeded = () => {
            const db = request.result
            db.createObjectStore('player').put(data.profile, 'local')
            db.createObjectStore('ledger', { keyPath: 'id' }).add(data.ledger[0])
            db.createObjectStore('commitments', { keyPath: 'id' })
          }
          request.onsuccess = () => {
            request.result.close()
            ok()
          }
          request.onerror = () => bad(request.error)
        }),
      save,
    )
    await p.goto(url)
    await coins(12)
    await p.locator('.hero h1').getByText('Legacy').waitFor()
    await click('Quests')
    await click('New project')
    await fill('Title', 'Release demo')
    await fill('Description', 'Build the mansion')
    await click('Add objective')
    await fill('Objective title', 'Game mechanics')
    await click('Task options Game mechanics')
    await dialog.getByLabel('Milestone').check()
    await click('Task options Game mechanics')
    await click('Add subtask to Game mechanics')
    await fill('Subtask title', 'Build room')
    await click('Add objective')
    await dialog.getByLabel('Objective title').last().fill('Export')
    await click('Task options Export')
    await dialog.getByRole('checkbox', { name: 'Game mechanics' }).check()
    await click('Task options Export')
    await click('Notes, cover & attachments')
    await fill('Notes', 'Keep this note private')
    await dialog.locator('input[type=file]').first().setInputFiles('public/icon-192.png')
    await dialog.locator('.cover').waitFor()
    await dialog
      .locator('input[type=file]')
      .last()
      .setInputFiles({ name: 'plan.txt', mimeType: 'text/plain', buffer: Buffer.from('one room') })
    await dialog.getByText('plan.txt', { exact: true }).waitFor()
    await fill('Extra coins', '7')
    await click('Accept project')
    await plan('Release demo').click()
    assert(await dialog.getByRole('button', { name: /Export/ }).isDisabled())
    await dialog.getByRole('button', { name: /^Build room/ }).click()
    await dialog.getByText('50%', { exact: true }).waitFor()
    await overflow()
    await shot('detail')
    await close()
    await p.reload()
    await coins(12)
    await plan('Release demo').click()
    await dialog.getByText('50%', { exact: true }).waitFor()
    await click('Edit project')
    await fill('Title', 'Demo release')
    await click('Save changes')
    await plan('Demo release').click()
    await dialog.getByRole('button', { name: /Export/ }).click()
    await dialog.getByText('100%', { exact: true }).waitFor()
    await click('Complete project')
    await coins(29)
    await click('Quests')
    await click('Map')
    await p.getByText('✓ Game mechanics').waitFor()
    await click('Projects')
    await plan('Demo release').click()
    await click('Progress history')
    await click('Undo', dialog)
    await click('Confirm undo')
    await coins(12)
    await click('New habit')
    await fill('Title', 'Morning plan')
    await dialog.getByLabel(/Importance/).selectOption('Critical')
    await dialog.getByRole('combobox', { name: 'Routine', exact: true }).selectOption('Morning')
    await dialog
      .getByRole('combobox', { name: 'Repeat', exact: true })
      .selectOption('Selected days')
    await dialog.locator('.dayselect button[aria-pressed=false]').first().click()
    if (await dialog.locator('.dayselect button[aria-pressed=false]').count())
      await dialog.locator('.dayselect button[aria-pressed=false]').first().click()
    await dialog.getByLabel('Required work', { exact: false }).check()
    await dialog
      .getByText(/Up to −30 XP/)
      .first()
      .waitFor()
    await dialog.getByText(/Reduced from 150 XP/).waitFor()
    await dialog
      .getByText(/Up to −30 XP/)
      .first()
      .scrollIntoViewIfNeeded()
    await shot('tier-risk')
    await click('Accept habit')
    await click('Habits')
    await plan('Morning plan').click()
    await dialog.getByText(/Critical importance/).waitFor()
    await dialog.getByText(/This month/).waitFor()
    await click('Complete habit')
    await coins(13)
    await click('New quest')
    await fill('Title', 'Read chapter')
    await dialog.getByLabel(/Importance/).selectOption('Important')
    await dialog.getByRole('combobox', { name: 'Repeat', exact: true }).selectOption('Monthly')
    await dialog.getByLabel('Linked activity').selectOption('read')
    await fill('Bonus XP', '5')
    await click('Accept quest')
    await click('All')
    await plan('Read chapter').click()
    await click('Log activity & finish')
    await coins(15)
    await click('History')
    await plan('Read chapter').waitFor()
    await click('Calendar')
    await click('Next week')
    await click('Previous week')
    await click('Today')
    await click('Focus timer')
    await fill('Session minutes', '1')
    await click('Start focus')
    await close()
    await click('Focus timer')
    await click('Reset timer')
    await close()
    await click('All')
    for (const width of [320, 375, 390, 430, 820, 1280]) {
      await p.setViewportSize({ width, height: 840 })
      await overflow()
      await click('New quest')
      await overflow()
      await close()
      await plan('Demo release').click()
      await overflow()
      await close()
      await click('Calendar')
      await overflow()
      await click('All')
      if (width === 390 || width === 1280) await shot('board' + width)
    }
    if (!isWeb) {
      await click('Settings')
      const dl = p.waitForEvent('download')
      await click('Export save')
      const data = readFileSync(await (await dl).path())
      assert.equal(JSON.parse(data.toString()).save.plans.length, 3)
      await click('Delete local data')
      await p.getByLabel('Type DELETE to confirm').fill('DELETE')
      await click('Delete everything')
      await coins(0)
      for (const [file, amount] of [
        [Buffer.from(JSON.stringify({ version: 1, save })), 12],
        [data, 15],
      ]) {
        await click('Settings')
        await dialog
          .locator('input[type=file][accept*="json"]')
          .setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer: file })
        await click('Restore save')
        await coins(amount)
      }
      await plan('Demo release').click()
      await dialog.getByText('Keep this note private').waitFor()
      const fileDownload = p.waitForEvent('download')
      await dialog.getByText('Download plan.txt').click()
      assert.equal(readFileSync(await (await fileDownload).path(), 'utf8'), 'one room')
      await close()
      await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
      await p.context().setOffline(true)
      await p.clock.setFixedTime(new Date(Date.now() + 86400000))
      await p.reload()
      await plan('Morning plan').click()
      await click('Complete habit')
      await coins(17)
      await p.reload()
      await coins(17)
      await click('AI')
      await p.getByLabel('Your goal').fill('Learn woodworking')
      await click('Plan my goal')
      await click('Use manual template')
      await btn('Approve & activate').waitFor()
      await click('Discard draft')
      await click('Quests')
      assert.equal(await plan('Learn woodworking').count(), 0)
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      engine.name(),
      'schema upgrade, project checklist, prerequisites, image, undo, habits, linked quest, calendar, timer, layouts',
      isWeb ? '' : 'and backup compatibility, attachment round trip, offline recurrence',
    )
  } catch (e) {
    console.log((await p.locator('body').innerText()).slice(-1650))
    await shot('error')
    throw e
  } finally {
    await browser.close()
  }
}
try {
  await suite(chromium)
  await suite(webkit)
} finally {
  await server.close()
}
