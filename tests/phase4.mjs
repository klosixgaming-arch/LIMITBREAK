import { preview } from 'vite'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { fresh } from '../src/engine.ts'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { webkit, chromium, devices } = await import('playwright-core')
const server = await preview({ preview: { host: '127.0.0.1', port: 4406, strictPort: true } })
const url = 'http://127.0.0.1:4406'
async function suite(engine) {
  const isWeb = engine === webkit
  const browser = await engine.launch(isWeb ? {} : { channel: 'chrome' })
  const p = await browser.newPage({
    ...devices['iPhone 13'],
    serviceWorkers: isWeb ? 'block' : 'allow',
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

  const enter = () => p.locator('.library-link').first().click()
  const combo = (name, root = dialog) => root.getByRole('combobox', { name }).first()
  const widths = async () => {
    for (const width of [320, 820, 1280, 390]) {
      await p.setViewportSize({ width, height: 844 })
      await overflow()
    }
  }
  const book = (name) => p.locator('.book-cell').filter({ hasText: name }).click()
  const hide = () => dialog.waitFor({ state: 'detached' })
  const key = 'ISBN:9780306406157'
  const localQuiz = {
    cards: [
      { front: 'What is the nearest star to Earth?', back: 'Sun' },
      { front: 'What orbits Earth?', back: 'The Moon' },
    ],
  }
  try {
    const profile = fresh().profile
    profile.name = 'Archivist'
    await p.goto(url + '/licenses.txt')
    await p.evaluate(
      (profile) =>
        new Promise((ok, bad) => {
          const req = indexedDB.open('limitbreak', 3)
          req.onupgradeneeded = () => {
            const db = req.result
            db.createObjectStore('player').put(profile, 'local')
            db.createObjectStore('training')
            for (const name of ['ledger', 'commitments', 'plans', 'workouts'])
              db.createObjectStore(name, { keyPath: 'id' })
          }
          req.onsuccess = () => {
            req.result.close()
            ok()
          }
          req.onerror = () => bad(req.error)
        }),
      profile,
    )
    await p.goto(url)
    await coins(0)
    await enter()
    await click('Set target')
    await fill('Books to finish', '7')
    await click('Save challenge')
    await hide()
    await widths()
    await click('Add book')
    await widths()
    await fill('Title', 'The Night Atlas')
    await fill('Author', 'J. North')
    await fill('Total pages', '360')
    await fill('Current page', '10')
    await dialog.locator('input[type=file]').setInputFiles('public/icon-192.png')
    await btn('Remove cover').waitFor()
    await click('Save book')
    await hide()
    await click('Log session')
    await fill('Minutes spent', '20')
    await fill('Ending page', '32')
    await fill('Chapter', 'Two')
    await fill('Session notes', 'First reading')
    await click('Save session')
    await coins(5)
    await click('Add entry')
    await combo('Entry type').selectOption('Favorite quote')
    await fill('Text', 'North is a direction.')
    await click('Save entry')
    await hide()
    await click('Start timer')
    await btn('Pause').waitFor()
    await p.waitForTimeout(1150)
    await click('Pause')
    await btn('Resume').waitFor()
    if (!isWeb) {
      await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
      await p.context().setOffline(true)
    }
    await p.reload()
    await enter()
    await btn('Resume').waitFor()
    await widths()
    await click('Resume')
    await click('End session')
    await fill('Ending page', '360')
    await click('Save session')
    await hide()
    await coins(5)
    await click('Finish book')
    await click('Confirm completion')
    await coins(19)
    await click('Rate & reflect')
    await combo('Rating').selectOption('4')
    await fill('Reflection', 'A useful atlas')
    await click('Save book')
    await hide()
    await click('All books')
    await p.getByText('1 / 7 books').waitFor()
    await click('Add book')
    await fill('Title', 'A History of Stars')
    await combo('Format').selectOption('Audiobook')
    await fill('Total minutes', '440')
    await click('Save book')
    await hide()
    await click('Log session')
    await fill('Minutes spent', '20')
    await fill('Ending minute', '30')
    await click('Save session')
    await coins(19)
    await click('Books')
    await p.locator('.toast').waitFor({ state: 'hidden' })
    await shot('library')
    await widths()
    await combo('Filter shelf', p).selectOption('Completed')
    assert.equal(await p.locator('.book-cell').count(), 1)
    await book('The Night Atlas')
    await p.getByText('A useful atlas').waitFor()
    await click('Archive book')
    await combo('Filter shelf', p).selectOption('Archive')
    await book('The Night Atlas')
    await click('Restore book')
    await click('Notebook')
    await p.getByText('North is a direction.').click()
    await dialog.getByRole('textbox', { name: 'Text', exact: true }).fill('Look to the north.')
    await click('Save entry')
    await hide()
    await click('Study')
    await click('New subject')
    await fill('Subject name', 'Astronomy')
    await combo('Knowledge skill').selectOption('Science')
    await fill('Study goal in minutes', '60')
    await click('Save subject')
    await hide()
    await click('Log session')
    await fill('Minutes spent', '10')
    await click('Save session')
    await coins(19)
    await click('Add card')
    await fill('Question', 'Which star?')
    await fill('Answer', 'The Sun')
    await click('Save card')
    await hide()
    await click('Review due cards (1)')
    await click('Reveal answer')
    await dialog.getByText('The Sun').waitFor()
    await click('Got it')
    await click('Done')
    await widths()
    await click('Stats')
    await p.getByText('350', { exact: true }).waitFor()
    await widths()
    await shot('learning-stats')
    await click('History')
    await p.getByLabel('Search sessions').fill('First reading')
    await p.getByText('First reading', { exact: true }).waitFor()
    if (!isWeb) {
      await p.context().setOffline(false)
      await click('Settings')
      const dl = p.waitForEvent('download')
      await click('Export save')
      const data = readFileSync(await (await dl).path())
      const backup = JSON.parse(data.toString())
      assert.equal(backup.version, 5)
      assert.equal(backup.save.learning.books.length, 2)
      assert.equal(backup.save.learning.sessions.length, 4)
      assert.equal(backup.save.learning.reviews.length, 1)
      assert.equal(backup.save.learning.books[0].rating, 4)
      assert.equal(backup.save.learning.notes[0].body, 'Look to the north.')
      const file = (buffer) =>
        dialog
          .locator('input[type=file][accept*="json"]')
          .setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer })
      backup.save.learning.books[0].finished.tx = 'tx-999'
      await file(Buffer.from(JSON.stringify(backup)))
      await dialog.getByText(/Invalid or incompatible backup/).waitFor()
      await click('Delete local data')
      await p.getByLabel('Type DELETE to confirm').fill('DELETE')
      await click('Delete everything')
      await coins(0)
      await click('Settings')
      await file(data)
      await click('Restore save')
      await coins(19)
    }
    await p.reload()
    await enter()
    await book('A History of Stars')
    await p.getByText('Minute 30 of 440').waitFor()
    await click('Study')
    await p.getByText('Astronomy', { exact: true }).first().click()
    await p.route('**/api/study-quiz', async (r) => r.fulfill({ json: localQuiz }))
    await click('Study assistant')
    await fill('Source passage', 'The Sun is the star nearest Earth. The Moon orbits Earth.')
    assert(await btn('Draft quiz').isDisabled())
    await dialog.getByRole('checkbox').check()
    await click('Draft quiz')
    await btn('Approve flashcards').waitFor()
    await close()
    await btn('Review due cards (2)').waitFor({ state: 'hidden' })
    await click('Study assistant')
    await fill('Source passage', 'The Sun is the star nearest Earth. The Moon orbits Earth.')
    await dialog.getByRole('checkbox').check()
    await click('Draft quiz')
    await dialog.getByRole('textbox', { name: 'Question' }).first().fill('Edited question')
    await click('Approve flashcards')
    await hide()
    await btn('Review due cards (2)').waitFor()
    await p.getByText('Edited question').waitFor()
    await coins(19)
    await click('Books')
    await p.route('https://openlibrary.org/**', async (r) =>
      r.fulfill({
        json: {
          [key]: {
            title: 'ISBN result',
            authors: [{ name: 'Metadata author' }],
            number_of_pages: 340,
          },
        },
      }),
    )
    await click('Add book')
    await fill('ISBN', '978-0-306-40615-7')
    await click('Look up')
    await dialog.getByText(/Review the Open Library/).waitFor()
    assert.equal(await dialog.getByLabel('Title', { exact: true }).inputValue(), 'ISBN result')
    await close()
    assert.equal(await p.locator('.book-cell').count(), 2)
    await click('History')
    p.once('dialog', (d) => d.accept())
    await click('Remove session')
    await coins(19)
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      engine.name(),
      'migration, reading and audio, timers and reload, completion, notes, challenge, goals, flashcards, editable AI preview, ISBN fixture, stats, undo and layouts',
      isWeb ? '' : 'plus offline and restore',
    )
  } catch (e) {
    console.log((await p.locator('body').innerText()).slice(-740))
    await shot('library-failure')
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
