import { preview } from 'vite'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { webkit, chromium, devices } = await import('playwright-core')
const server = await preview({ preview: { host: '127.0.0.1', port: 4408, strictPort: true } })
const url = 'http://127.0.0.1:4408'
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

  const widths = async () => {
    for (const width of [320, 390, 820, 1280, 390]) {
      await p.setViewportSize({ width, height: 844 })
      await overflow()
    }
  }
  const hidden = () => dialog.waitFor({ state: 'detached' })
  const save = async () => {
    await click('Save entry')
    await hidden()
  }
  try {
    const hosted = await browser.newPage({ ...devices['iPhone 13'], serviceWorkers: 'block' })
    const requests = []
    const staticOrigin = 'https://client.invalid'
    await hosted.route('**/*', async (route) => {
      const request = route.request()
      const u = new URL(request.url())
      if (
        u.origin !== staticOrigin ||
        u.pathname.startsWith('/api/') ||
        request.method() !== 'GET'
      ) {
        requests.push(request.url())
        return route.abort()
      }
      return route.fulfill({
        path: resolve('dist', u.pathname === '/' ? 'index.html' : u.pathname.slice(1)),
      })
    })
    await hosted.goto(staticOrigin)
    const open = async (name) =>
      hosted.getByRole('button', { name, exact: true }).first().click({ timeout: 8000 })
    await open('AI')
    await hosted.getByText('Quest Builder', { exact: true }).first().waitFor({ timeout: 7000 })
    await open('Home')
    await open('Hearth')
    await open('Fatherhood')
    await open('Planner')
    await hosted.getByText('Offline ideas', { exact: true }).waitFor({ timeout: 7000 })
    assert.equal(await hosted.getByText('Allow local AI for this request').count(), 0)
    assert.deepEqual(requests, [])
    await hosted.close()
    console.log(
      'PASS',
      engine.name(),
      'static HTTPS fixture, no model calls or external requests on load and navigation',
    )
    await p.goto(url)
    await coins(0)
    await click('Sanctuary')
    await click('Check-in')
    await click('mood 1')
    await click('energy 1')
    await save()
    await coins(3)
    await click('Journal')
    await fill('Title', 'My journal')
    await fill('Journal entry', 'private-test-entry')
    await save()
    await coins(6)
    await widths()
    await shot('sanctuary')
    await click('Begin breathing')
    await click('Stop')
    await click('Home')
    await click('Treasury')
    await click('Add category')
    await fill('Category', 'Leisure')
    await fill('Spent', '35.43')
    await fill('Planned', '60')
    await save()
    await coins(9)
    await p.getByText('Remaining · $24.57').waitFor()
    await click('Debt')
    await fill('Title', 'Car')
    await fill('Starting debt', '5000')
    await fill('Remaining', '1300')
    await save()
    await click('New snapshot')
    await fill('Remaining', '1250')
    await save()
    await click('Net worth')
    await fill('Assets', '1500')
    await fill('Liabilities', '2000')
    await save()
    await coins(9)
    await widths()
    await shot('treasury')
    await click('Home')
    await click('Hearth')
    await click('Fatherhood')
    await click('Planner')
    await click('Bucket list')
    await save()
    await click('Records')
    await p.locator('.inscription').first().click()
    await click('Record as memory')
    await dialog.locator('input[type=file]').setInputFiles('public/icon-192.png')
    await btn('Remove image').waitFor()
    await save()
    await coins(12)
    await click('Album')
    await p.locator('.album img').waitFor()
    await widths()
    await click('Family')
    await click('Planner')
    if (!isWeb) {
      await p.context().grantPermissions(['geolocation'])
      await p.context().setGeolocation({ latitude: 41.881, longitude: -87.631 })
      await p.route('https://overpass-api.de/**', (route) =>
        route.fulfill({
          json: {
            elements: [
              {
                id: 15,
                type: 'node',
                tags: { name: 'Example Park', leisure: 'park', opening_hours: '09:00-18:00' },
              },
            ],
          },
        }),
      )
      await p.route('https://api.open-meteo.com/**', (route) =>
        route.fulfill({ json: { current: { temperature_2m: 20, precipitation: 0 } } }),
      )
      await click('Use location & find places')
      await p.getByText('Example Park', { exact: true }).waitFor()
      assert.equal(
        await p.getByRole('link', { name: 'Map & source' }).getAttribute('href'),
        'https://www.openstreetmap.org/node/15',
      )
      await p.getByText(/Listed hours/).waitFor()
    }
    await click('Records')
    await click('Important date')
    await fill('Title', 'Family picnic')
    await save()
    await click('Calendar')
    await p.getByText(/Family picnic/).waitFor()
    await click('Home')
    await click('Rewards')
    await click('New reward')
    await fill('Reward name', 'Sketchbook')
    await fill('Coin cost', '10')
    await click('Save reward')
    await hidden()
    await click('Redeem · 10 coins')
    await click('Confirm redemption')
    await hidden()
    await coins(2)
    assert(await btn('Need 8 more · 10 coins').isDisabled())
    await widths()
    await click('Inventory')
    await click('Custom trophy')
    await fill('Milestone reached', 'Personal milestone')
    await click('Unlock trophy')
    await hidden()
    await p.getByText('Personal milestone', { exact: true }).waitFor()
    await widths()
    await click('Home')
    await click('Complete Complete a workout')
    await coins(4)
    await click('Rewards')
    await click('Inventory')
    await click('Ranger')
    await p.locator('.outfit').waitFor()
    assert.ok(await p.getByRole('button', { name: /Laurel/ }).isDisabled())
    await shot('inventory')
    await click('Chronicle')
    await p.getByLabel('Search timeline').fill('Sketchbook')
    await p.getByText('Redeemed · Sketchbook · spend').waitFor()
    await widths()
    await shot('year')
    await click('Settings')
    if (!isWeb) {
      const dl = p.waitForEvent('download')
      await click('Export save')
      const data = readFileSync(await (await dl).path())
      const backup = JSON.parse(data.toString())
      assert.equal(backup.version, 5)
      assert.equal(backup.save.realm.purchases.length, 1)
      assert.equal(
        backup.save.ledger.reduce((n, x) => n + x.xp, 0),
        72,
      )
      await click('Delete local data')
      await p.getByLabel('Type DELETE to confirm').fill('DELETE')
      await click('Delete everything')
      await coins(0)
      await click('Settings')
      await dialog
        .locator('input[type=file]')
        .last()
        .setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer: data })
      await click('Restore save')
      await coins(4)
      await click('Settings')
    }
    await dialog.getByText('Protect save with passphrase').click()
    const pass = 'private test save 555'
    await fill('New passphrase', pass)
    await fill('Repeat passphrase', pass)
    await click('Encrypt and lock')
    await btn('Unlock save').waitFor({ timeout: 25000 })
    await p.getByLabel('Save passphrase').fill('wrong passphrase')
    await click('Unlock save')
    await p.getByText(/Unable to unlock/).waitFor()
    await p.getByLabel('Save passphrase').fill(pass)
    await click('Unlock save')
    await coins(4)
    await click('Sanctuary')
    await p.getByText('My journal', { exact: true }).waitFor()
    await click('Reflection')
    await fill('Title', 'Evening')
    await fill('Notes', 'New entry under protection')
    await save()
    if (!isWeb) {
      await click('Settings')
      const dl = p.waitForEvent('download')
      await click('Export save')
      const data = readFileSync(await (await dl).path())
      assert(!data.toString().includes('private-test-entry'))
      const sealed = JSON.parse(data.toString())
      assert.equal(sealed.mode, 'LIMITBREAK-AES-GCM-1')
      await dialog
        .locator('input[accept*="json"]')
        .setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer: data })
      await fill('Backup passphrase', pass)
      await click('Open backup')
      await click('Restore save')
      await hidden()
      await coins(4)
      await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
      await p.context().setOffline(true)
    }
    await p.reload()
    await p.getByLabel('Save passphrase').fill(pass)
    await click('Unlock save')
    await click('Sanctuary')
    await p.getByText('Evening', { exact: true }).waitFor()
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      engine.name(),
      'wellness, finance, family photo, calendar, redemption, inventory, chronicle, vault and widths',
      isWeb ? '' : 'plus restore and offline',
    )
  } catch (e) {
    console.log((await p.locator('body').innerText()).slice(-850))
    await shot('release-failure')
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
