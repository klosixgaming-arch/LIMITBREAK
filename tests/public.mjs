import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { preview } from 'vite'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { chromium, webkit, devices } = await import('playwright-core')
const server = process.env.PUBLIC_URL
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4438, strictPort: true } })
const url = process.env.PUBLIC_URL || server.resolvedUrls.local[0]
const button = (p, name) => p.getByRole('button', { name, exact: true }).first()
const tap = (p, name) => button(p, name).click()
const xp = (p, n) =>
  p
    .locator('.hero .xp b')
    .filter({ hasText: new RegExp('^' + n + '$') })
    .waitFor()
async function player(p, name) {
  const response = await p.goto(url, { timeout: 30000 })
  console.log('Fresh visit', response.status(), new URL(p.url()).origin, await p.title())
  assert.equal(new URL(p.url()).origin, new URL(url).origin)
  await xp(p, 0)
  await tap(p, 'Create character')
  await p.getByLabel('Character name').fill(name)
  await tap(p, 'Continue')
  await tap(p, 'Build strength')
  await tap(p, 'Continue')
  await tap(p, 'Continue')
  await tap(p, 'Save character')
  await tap(p, 'Begin journey')
  await p
    .locator('.hero h1')
    .getByText(name, { exact: true })
    .or(p.locator('.hero h1').filter({ hasText: name }))
    .first()
    .waitFor()
}
try {
  for (const engine of [chromium, webkit]) {
    const b = await engine.launch(engine === chromium ? { channel: 'chrome' } : {})
    const opts = { ...devices['iPhone 13'], deviceScaleFactor: 1, reducedMotion: 'reduce' }
    const a = await b.newPage(opts),
      c = await b.newPage(opts)
    const errors = []
    for (const p of [a, c]) {
      p.setDefaultTimeout(12500)
      p.on('pageerror', (e) => errors.push(e.message))
    }
    try {
      await player(a, 'Kestrel')
      await tap(a, 'Complete Read for 20 minutes')
      await xp(a, 25)
      await player(c, 'Falcon')
      await tap(c, 'Complete Complete a workout')
      await xp(c, 15)
      await a.reload()
      await c.reload()
      await xp(a, 25)
      await xp(c, 15)
      assert.equal(
        await a
          .locator('.hero h1')
          .innerText()
          .then((x) => x.toLowerCase()),
        'kestrel',
      )
      assert.equal(
        await c
          .locator('.hero h1')
          .innerText()
          .then((x) => x.toLowerCase()),
        'falcon',
      )
      if (process.argv.includes('--rivals')) await rivals(a, c, engine)
      assert.deepEqual(errors, [])
      console.log(
        'PASS',
        engine.name(),
        'two separate local characters, scores and persistence on refresh',
      )
    } catch (e) {
      console.log(
        (await a.locator('body').innerText()).slice(-320),
        (await c.locator('body').innerText()).slice(-320),
        errors,
      )
      throw e
    } finally {
      await b.close()
    }
  }
} finally {
  await server?.close()
}
async function rivals(a, c, engine) {
  const open = async (p) => {
    await p.locator('.rival-link').click()
    await p.locator('.manual summary').click()
    await p.locator('.rival-standings').waitFor()
  }
  const score = (p) => p.getByLabel('Your score code').inputValue()
  const paste = (p, code) => p.getByLabel('Friend’s score code').fill(code)
  await open(a)
  await open(c)
  const ca = await score(a),
    cc = await score(c)
  assert.match(ca, /^LB1:\d{4}-\d\d-\d\d:25:Kestrel$/)
  assert.match(cc, /^LB1:\d{4}-\d\d-\d\d:15:Falcon$/)
  await paste(a, ca)
  assert.ok(await button(a, 'Add score').isDisabled())
  await paste(a, 'Invitation\n' + cc + '\nhttps://example.org')
  await tap(a, 'Add score')
  await a.locator('.score-row').last().filter({ hasText: 'Falcon' }).waitFor()
  assert.equal(await c.locator('.score-row').count(), 1)
  await paste(c, ca)
  await tap(c, 'Add score')
  await c.locator('.score-row').first().filter({ hasText: 'Kestrel' }).waitFor()
  for (const width of [320, 390, 1080, 390]) {
    await a.setViewportSize({ width, height: 844 })
    assert.ok(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  }
  await a.reload()
  await open(a)
  assert.equal(await a.locator('.score-row').count(), 2)
  await a.screenshot({ path: 'test-results/rivals-' + engine.name() + '.png', fullPage: true })
  await paste(a, cc.replace(':15:', ':34:'))
  await tap(a, 'Update score')
  await a.locator('.score-row').first().filter({ hasText: 'Falcon' }).waitFor()
  await tap(a, 'Remove Falcon')
  await tap(a, 'Remove')
  await a.locator('.score-row').nth(1).waitFor({ state: 'hidden' })
  assert.equal(await c.locator('.score-row').count(), 2)
  await a.reload()
  await xp(a, 25)
  console.log(
    'PASS',
    engine.name(),
    'opt-in score exchange, update, removal, independent saves, no XP change',
  )
}
