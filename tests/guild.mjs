import assert from 'node:assert/strict'
import { resolve } from 'node:path'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { chromium, webkit, devices } = await import('playwright-core')
const url = process.env.PUBLIC_URL || 'http://127.0.0.1:4173/'
const button = (p, name) => p.getByRole('button', { name, exact: true }).first()
const click = (p, name) => button(p, name).click()
const errors = []
const browsers = await Promise.all([chromium.launch({ channel: 'chrome' }), webkit.launch()])
const pages = await Promise.all(
  browsers.map((b) =>
    b.newPage({
      ...devices[b.browserType() === chromium ? 'Pixel 7' : 'iPhone 13'],
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    }),
  ),
)
const [a, b] = pages
const open = (p) => p.locator('.rival-link').click()
const connected = (p) => p.locator('.arena .online').waitFor({ timeout: 30000 })
const home = (p) =>
  p.locator('main.shell:visible').getByRole('button', { name: 'Home', exact: true }).first().click()
const photo = async (p, id) =>
  p.screenshot({
    path: 'test-results/live-' + id + '.png',
    fullPage: true,
    mask: [p.getByLabel('Private invite link'), p.getByLabel('Guild invite link')],
  })
const logs = []
const wires = []
const simulated = process.argv.includes('--season')
const sessions = new Set()
const saved = new Map()
const offset = 91 * 86400000
if (simulated) {
  if (process.env.PUBLIC_URL) throw Error('Local season test only')
  for (const p of pages) {
    await p.addInitScript(() => {
      const Actual = Date
      window.advance = (n) => {
        window.delta = n
        window.dispatchEvent(new Event('focus'))
      }
      window.Date = class extends Actual {
        constructor(...args) {
          if (args.length) super(...args)
          else super(Actual.now() + (window.delta ?? 0))
        }
        static now() {
          return Actual.now() + (window.delta ?? 0)
        }
      }
    })
    await p.context().routeWebSocket('**/*', (w) => {
      w.onClose(() => sessions.delete(w))
      w.onMessage((str) => {
        const [op, data] = JSON.parse(str)
        if (op === 'REQ') {
          sessions.add(w)
          for (const last of saved.values()) w.send(JSON.stringify(['EVENT', 'lb', last]))
          w.send(JSON.stringify(['EOSE', 'lb']))
        }
        if (op === 'EVENT') {
          saved.set(data.pubkey, data)
          w.send(JSON.stringify(['OK', data.id, true, '']))
          for (const s of sessions) s.send(JSON.stringify(['EVENT', 'lb', data]))
        }
      })
    })
  }
}
for (const p of pages) {
  p.setDefaultTimeout(13500)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('websocket', (w) => {
    wires.push(w.url())
    w.on('framesent', (f) => {
      if (f.payload.includes('EVENT')) {
        assert.ok(!/Scout|Vega|Apex|guild=|Award|Strength/.test(f.payload))
        logs.push('sent ' + w.url())
      }
    })
    w.on('framereceived', (f) => {
      let x = JSON.parse(f.payload)
      logs.push([x[0], x[0] === 'OK' ? x[2] : '', x[3] || ''].join(' '))
    })
    w.on('socketerror', () => logs.push('failed ' + w.url()))
  })
}
async function player(p, name) {
  await click(p, 'Create character')
  await p.getByLabel('Character name').fill(name)
  await click(p, 'Continue')
  await click(p, 'Build strength')
  await click(p, 'Continue')
  await click(p, 'Continue')
  await click(p, 'Save character')
  await click(p, 'Begin journey')
  await p.locator('[role=dialog]').waitFor({ state: 'hidden' })
}
async function widths(p) {
  for (const width of [320, 390, 1080, 390]) {
    await p.setViewportSize({ width, height: 844 })
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'overflow ' + width,
    )
  }
}
try {
  await a.goto(url)
  await player(a, 'Scout')
  await click(a, 'Complete Read for 20 minutes')
  await open(a)
  await photo(a, 'lobby')
  await widths(a)
  await a.getByLabel('Guild name').fill('Apex')
  assert.ok(await button(a, 'Found guild').isDisabled())
  assert.equal(wires.length, 0)
  await a.locator('.consent input').check()
  await click(a, 'Found guild')
  await connected(a)
  await a.locator('summary').filter({ hasText: 'Invite friends' }).click()
  const invite = await a.getByLabel('Private invite link').inputValue()
  assert.ok(invite.startsWith(new URL(url).origin + '/#guild='))
  await a.locator('summary').filter({ hasText: 'Invite friends' }).click()
  await b.goto(invite)
  await b.locator('.consent').waitFor()
  assert.ok(!b.url().includes('guild='))
  await player(b, 'Vega')
  await b.locator('.consent input').check()
  await click(b, 'Join private guild')
  await connected(b)
  for (const p of pages) await p.locator('.score-row').nth(1).waitFor({ timeout: 23000 })
  console.log('PASS opt-in private cross-browser room, automatic standings')
  assert.match(await b.locator('.score-row').first().innerText(), /25 XP/)
  await photo(b, 'board')
  await widths(b)
  await click(a, 'Duels')
  await click(a, '1 day')
  await click(a, 'Challenge Vega')
  await b.getByRole('button', { name: /Duels/ }).click()
  await click(b, 'Accept')
  await a.locator('.match').filter({ hasText: 'Active' }).waitFor()
  await home(b)
  await click(b, 'Complete Complete a workout')
  await a.locator('.duel-result').filter({ hasText: '15' }).waitFor({ timeout: 19500 })
  await photo(a, 'duel')
  await click(a, 'Standings')
  await a.getByLabel('Rank by').selectOption('physical')
  await a.locator('.score-row').first().filter({ hasText: 'Vega' }).waitFor()
  for (const tab of ['Month', 'Season', 'All time', 'Week']) {
    await a.getByLabel('Rank by').selectOption(tab)
    assert.match(await a.locator('.score-row').filter({ hasText: 'Vega' }).innerText(), /15 XP/)
  }
  console.log('PASS duel invitation, acceptance, XP from workout, period and attribute rankings')
  if (simulated) {
    await open(b)
    for (const p of pages) await p.evaluate((d) => window.advance(d), offset)
    await click(a, 'Duels')
    await a.getByText('Defeat', { exact: true }).waitFor()
    await click(b, 'Champions')
    await b.getByText('Season 1', { exact: true }).waitFor()
    await click(b, 'Claim trophy')
    await b.getByText('In Inventory', { exact: true }).waitFor()
    await photo(b, 'title')
    await click(b, 'Standings')
    await b.getByLabel('Rank by').selectOption('Season')
    assert.match(await b.locator('.score-row').first().innerText(), /0 XP/)
    await b.getByLabel('Rank by').selectOption('All time')
    assert.match(await b.locator('.score-row').filter({ hasText: 'Vega' }).innerText(), /15 XP/)
    await click(a, 'Settings')
    const downloading = a.waitForEvent('download')
    await click(a, 'Export save')
    const backup = JSON.parse(
      (await import('node:fs')).readFileSync(await (await downloading).path(), 'utf8'),
    )
    assert.ok(!backup.save.realm.live)
    assert.deepEqual(errors, [])
    console.log(
      'PASS 91-day rollover, duel settlement, championship trophy, permanent XP and private backup',
    )
  } else {
    await b.context().setOffline(true)
    await click(b, 'Complete Read for 20 minutes')
    await b.locator('.hero .xp b').filter({ hasText: '40' }).waitFor()
    await b.context().setOffline(false)
    await a.locator('.score-row').first().filter({ hasText: '40 XP' }).waitFor({ timeout: 24500 })
    await a.reload()
    await open(a)
    await connected(a)
    await a.locator('.score-row').first().filter({ hasText: '40 XP' }).waitFor()
    await click(a, 'Champions')
    await a.getByText('Hall of champions').waitFor()
    await open(b)
    await connected(b)
    await click(b, 'Leave guild')
    await click(b, 'Confirm leave')
    await a.locator('.arena').filter({ hasText: '1 member' }).waitFor()
    await click(a, 'Leave guild')
    await click(a, 'Confirm leave')
    await a.getByLabel('Guild name').waitFor()
    assert.deepEqual(errors, [])
    console.log('PASS offline catch-up, reload, championships, leave, nickname privacy')
  }
} catch (e) {
  console.log(logs.slice(-16), errors)
  for (const [i, p] of pages.entries()) {
    await photo(p, 'err' + i)
    console.log(
      (await p.locator('body').innerText()).slice(0, 360).replace(/#guild=\S+/g, '#guild=...'),
    )
  }
  throw e
} finally {
  for (const x of browsers) await x.close()
}
