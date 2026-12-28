import { preview } from 'vite'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { fresh, day, shift } from '../src/engine.ts'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { webkit, chromium, devices } = await import('playwright-core')
const server = await preview({ preview: { host: '127.0.0.1', port: 4405, strictPort: true } })
const url = 'http://127.0.0.1:4405'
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

  const field = (name, root = p) => root.getByLabel(name, { exact: true }).first()
  const enter = () => p.locator('button.training-link').first().click()
  const finish = async () => {
    await click('Finish workout')
    await click('Save workout', dialog)
    await btn('Edit workout').waitFor()
  }
  const widths = async () => {
    for (const width of [320, 820, 1280, 390]) {
      await p.setViewportSize({ width, height: 844 })
      await overflow()
    }
  }
  try {
    const save = fresh()
    save.profile.name = 'Vanguard'
    await p.goto(url + '/licenses.txt')
    await p.evaluate(
      (profile) =>
        new Promise((ok, bad) => {
          const req = indexedDB.open('limitbreak', 2)
          req.onupgradeneeded = () => {
            req.result.createObjectStore('player').put(profile, 'local')
            for (const name of ['plans', 'ledger', 'commitments'])
              req.result.createObjectStore(name, { keyPath: 'id' })
          }
          req.onerror = () => bad(req.error)
          req.onsuccess = () => {
            req.result.close()
            ok()
          }
        }),
      save.profile,
    )
    await p.goto(url)
    await coins(0)
    await enter()
    await click('Apple Health')
    await dialog.getByText(/unavailable in the web app/).waitFor()
    await close()
    await click('Preferences')
    await dialog.getByRole('checkbox').check()
    await click('Save preferences')
    await btn('Close', dialog).waitFor({ state: 'hidden' })
    await widths()
    await shot('training')
    await click('Exercises')
    await field('Search exercises').fill('barbell moving')
    await field('Filter group').selectOption('Chest')
    await click('Add Bench press')
    await field('Workout name').fill('Upper body')
    await field('Bench press set 1 weight').fill('100')
    await field('Bench press set 1 reps').fill('8')
    await field('Bench press set 1 rest').fill('120')
    await click('Complete Bench press set 1')
    await click('Pause timer')
    await btn('Resume timer').waitFor()
    await p.getByText('Saved locally').waitFor()
    if (!isWeb) {
      await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
      await p.context().setOffline(true)
    }
    await p.reload()
    await enter()
    assert.equal(await btn('Complete Bench press set 1').getAttribute('aria-pressed'), 'true')
    await click('Resume timer')
    await click('Skip rest')
    await click('Add set')
    await field('Bench press set 2 reps').fill('5')
    await click('Complete Bench press set 2')
    await click('Add exercise')
    await widths()
    await click('Custom exercise')
    const top = p.locator('dialog').last()
    await field('Exercise name', top).fill('Custom hold')
    await top.getByRole('combobox', { name: 'Tracking' }).selectOption('Duration')
    await field('Description', top).fill('A timed exercise')
    await click('Save exercise')
    await click('Add Custom hold')
    await field('Custom hold set 1 seconds').fill('45')
    await click('Complete Custom hold set 1')
    await p.getByText('Saved locally').waitFor()
    await widths()
    await p.evaluate(() => scrollTo(0, 0))
    await shot('session')
    await finish()
    await coins(3)
    await p.getByText('Personal records').first().waitFor()
    await p.getByText('1,300', { exact: true }).waitFor()
    await widths()
    await click('Edit workout')
    await field('Bench press set 2 reps').fill('4')
    await click('Save corrections')
    await p.getByText('1,200', { exact: true }).waitFor()
    await coins(3)
    await click('Repeat')
    await p
      .getByText(/Optional target/)
      .first()
      .waitFor()
    await click('Use previous sets')
    await field('Bench press set 1 weight').fill('110')
    await click('Complete Bench press set 1')
    await finish()
    await coins(6)
    await click('Progress')
    await p.locator('svg[role=img]').first().waitFor()
    await widths()
    await shot('graph')
    await p.getByRole('combobox', { name: 'Metric' }).selectOption({ index: 1 })
    await p.getByRole('combobox', { name: 'Period' }).selectOption('7')
    await click('Planner')
    await click('Next training week')
    await click('Previous training week')
    await widths()
    await click('New template')
    await field('Template name').fill('Quest trial')
    await click('Add exercise')
    await click('Add Push-up')
    await field('Push-up set 1 reps').fill('6')
    await click('Save template')
    await click('New program')
    await fill('Program name', 'Ascension')
    await fill('Weeks', '1')
    const weekday = new Date().toLocaleDateString('en-US', { weekday: 'long' })
    await click(weekday, dialog)
    await dialog
      .getByRole('combobox', { name: weekday + ' template' })
      .selectOption({ label: 'Quest trial' })
    await dialog.getByLabel('Make this a Main quest').check()
    await widths()
    await shot('split')
    await click('Save program')
    await click('Pause program')
    await click('Resume program')
    const today = day(new Date())
    for (const date of [shift(today, 1), today]) {
      await click('Reschedule')
      await fill('Training date', date)
      await click('Update calendar')
      await dialog.waitFor({ state: 'detached' })
      assert.equal(await btn(date).getAttribute('aria-pressed'), 'true')
    }
    await click('Train')
    await click('Start scheduled workout')
    await click('Complete Push-up set 1')
    await finish()
    await coins(9)
    await click('Quests')
    await plan('Ascension').click()
    await click('Complete quest', dialog)
    // Three workouts use 45 of the 60 full-rate character XP.
    // The 68 XP program award adds 13 whole coins.
    await coins(22)
    if (await dialog.count()) await close()
    await click('Home')
    await enter()
    await click('Recovery')
    await field('Sleep hours').fill('7.5')
    await field('Water intake').fill('1600')
    await field('Rehabilitation activity').fill('Personal log')
    await p.locator('input[type=file]').first().setInputFiles('public/icon-192.png')
    await btn('Remove photo').waitFor()
    await click('Save check-in')
    await btn('Delete check-in').waitFor()
    await widths()
    await coins(22)
    if (!isWeb) {
      await p.context().setOffline(false)
      await click('Settings')
      const dl = p.waitForEvent('download')
      await click('Export save')
      const data = readFileSync(await (await dl).path())
      const backup = JSON.parse(data.toString())
      assert.equal(backup.version, 5)
      assert.equal(backup.save.training.history.length, 3)
      const programAward = backup.save.ledger.find((e) => e.kind === 'award' && e.planId)
      assert.deepEqual([programAward.baseXP, programAward.xp, programAward.coins], [500, 68, 13])
      assert.equal(backup.save.training.logs[0].sleep, 7.5)
      const damaged = structuredClone(backup)
      damaged.save.training.history[0].blocks[0].sets[0].weight = -1
      await dialog.locator('input[type=file][accept*="json"]').setInputFiles({
        name: 'invalid.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(damaged)),
      })
      await dialog.getByText(/Invalid or incompatible backup/).waitFor()
      await click('Delete local data')
      await p.getByLabel('Type DELETE to confirm').fill('DELETE')
      await click('Delete everything')
      await coins(0)
      await click('Settings')
      await dialog
        .locator('input[type=file][accept*="json"]')
        .setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer: data })
      await click('Restore save')
      await coins(22)
    }
    await p.reload()
    await enter()
    await click('Recovery')
    await btn('Remove photo').waitFor()
    assert.equal(
      await p.getByRole('textbox', { name: /Rehabilitation activity/ }).inputValue(),
      'Personal log',
    )
    await click('History')
    await field('Search workout history').fill('trial')
    await p.locator('button.history-entry').filter({ hasText: 'Quest trial' }).click()
    await click('Delete workout')
    await click('Confirm deletion')
    await coins(6)
    await click('Planner')
    await p.getByText('0/1', { exact: true }).waitFor()
    await click('Start scheduled workout')
    await click('Discard workout')
    await click('Confirm discard')
    await btn('Start scheduled workout').waitFor()
    await coins(6)
    // Inject a test-only bridge, never part of the production bundle.
    await p.evaluate(() => {
      const ended = Date.now() - 86400000
      const w = { started: ended - 900000, ended, seconds: 900, uuid: 'test-watch' }
      window.limitbreakHealth = {
        available: async () => true,
        requestRead: async (types) => {
          window.requested = types
        },
        read: async () => ({ workouts: [w, { ...w, uuid: 'duplicate-watch' }], days: [] }),
      }
    })
    await click('Train')
    const previewHealth = async () => {
      await click('Apple Health')
      assert(await btn('Request read access & preview').isDisabled())
      await dialog.getByLabel('Workouts').check()
      await click('Request read access & preview')
    }
    await previewHealth()
    await dialog.getByText(/1 new workout/).waitFor()
    assert.deepEqual(await p.evaluate(() => window.requested), ['workouts'])
    await coins(6)
    await click('Cancel preview')
    await close()
    await coins(6)
    await previewHealth()
    await click('Confirm import')
    await coins(9)
    await previewHealth()
    await dialog.getByText(/1 already matched/).waitFor()
    assert.equal(await btn('Confirm import').count(), 0)
    p.once('dialog', (d) => d.accept())
    await click('Remove imported data')
    await coins(6)
    assert.deepEqual(errors, [])
    console.log(
      engine.name(),
      'Training passed: migration, active session restart, set logging, custom exercises, records, corrections, graphs, calendar, program quest, recovery, undo and layout',
      isWeb ? '' : 'plus offline and backup restore',
    )
  } catch (e) {
    console.log((await p.locator('body').innerText()).slice(-900))
    await shot('training-failure')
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
