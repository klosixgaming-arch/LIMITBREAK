import { createServer } from 'node:http'
import { preview } from 'vite'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { database } from './cloud-db.mjs'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { chromium, webkit, devices } = await import('playwright-core')
const live = process.env.PUBLIC_URL
const server = live
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4491, strictPort: true } })
const url = live || server.resolvedUrls.local[0]
try {
  for (const engine of process.env.WK ? [webkit] : [chromium, webkit]) {
    const { api, db } = database()
    const browser = await engine.launch(engine === webkit ? {} : { channel: 'chrome' })
    const errors = []
    let send = 0,
      blocked = false,
      corrupt = false
    const requests = []

    const proxy = live
      ? null
      : createServer(async (req, res) => {
          const path = req.url.slice(1)
          const headers = {
            'Access-Control-Allow-Origin': 'http://127.0.0.1:4491',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Revision, X-Previous',
          }
          if (req.method === 'OPTIONS') {
            res.writeHead(200, headers)
            res.end()
            return
          }
          let body = ''
          for await (const chunk of req) body += chunk
          const response = blocked
            ? new Response('', { status: 507 })
            : await api(path, req.headers, body)
          const text = await response.text()
          res.writeHead(response.status, headers)
          res.end(corrupt && path === 'load' ? text.slice(0, -6) + 'AAAAAA' : text)
        }).listen(4492, '127.0.0.1')
    async function phone() {
      const page = await browser.newPage({
        ...devices[engine === chromium ? 'Pixel 7' : 'iPhone 13'],
        deviceScaleFactor: 1,
        reducedMotion: 'reduce',
      })
      page.setDefaultTimeout(11000)
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('request', (r) => {
        if (/workers[.]dev[/]|:4492[/]/.test(r.url())) {
          requests.push(r)
          if (r.url().endsWith('/save') && r.method() === 'POST') send++
        }
      })
      page.on('response', (r) => {
        if (/workers[.]dev[/]|:4492[/]/.test(r.url()))
          console.log(engine.name(), r.request().method(), r.url().split('/').pop(), r.status())
      })

      page.on('requestfailed', (r) =>
        console.log('Request failed', r.url().split('/').pop(), r.failure()?.errorText),
      )
      if (!live)
        await page.addInitScript(() => {
          const send = window.fetch
          window.fetch = (url, opts) =>
            typeof url === 'string' && url.includes('.workers.dev/')
              ? send('http://127.0.0.1:4492' + new URL(url).pathname, opts)
              : send(url, opts)
        })
      await page.goto(url)
      if (live) {
        for (let i = 0; i < 4; i++) {
          if (
            await page
              .getByRole('button', { name: 'The Daily Five', exact: true })
              .waitFor({ timeout: 3500 })
              .then(
                () => true,
                () => false,
              )
          )
            break
          await page.reload()
        }
      }
      return page
    }
    let p = await phone()
    const tap = (name) => p.getByRole('button', { name, exact: true }).first().click()
    const xp = (n) =>
      p
        .locator('.hero .xp b')
        .filter({ hasText: new RegExp('^' + n + '$') })
        .waitFor()
    const field = (name) => p.getByLabel(name, { exact: true })
    const status = async (text) => p.locator('main .cloud-link').filter({ hasText: text }).waitFor()
    const uploaded = async (n) => {
      await p.waitForFunction(() =>
        document.querySelector('.cloud-link')?.innerText.includes('Saved to cloud'),
      )
      assert.ok(send >= n, 'Missing upload ' + n)
    }
    const fit = async () => {
      for (const width of [320, 390]) {
        await p.setViewportSize({ width, height: 844 })
        assert(
          await p.evaluate(() =>
            [document.documentElement, document.querySelector('dialog')].every(
              (el) => el.scrollWidth <= el.clientWidth + 1,
            ),
          ),
        )
      }
    }
    try {
      await tap('Create character')
      await field('Character name').fill('PrivateTester')
      for (const label of [
        'Continue',
        'Build strength',
        'Continue',
        'Continue',
        'Save character',
        'Begin journey',
        'Complete Complete a workout',
      ])
        await tap(label)
      await xp(15)
      const backHome = () => p.locator('nav').getByRole('button', { name: 'Home' }).click()
      const checkTask = () =>
        p.getByRole('button', { name: 'Uncheck Synthetic errand 451' }).waitFor()
      const checkNote = () =>
        p
          .getByText(/Synthetic note 582/)
          .first()
          .waitFor()
      await tap('Settings')
      await p.getByRole('checkbox', { name: 'Faith & Religion', exact: true }).check()
      await tap('Save settings')
      await tap('Faith & Religion')
      await tap('Daily prayer')
      await field('Practice date').fill('2025-02-07')
      await p.locator('dialog textarea').fill('Synthetic note 582')
      await tap('Log practice')
      await checkNote()
      await backHome()
      await tap('The Daily Five')
      await tap('Add task')
      await field('Task name').fill('Synthetic errand 451')
      await tap('Save task')
      await tap('Complete Synthetic errand 451')
      await checkTask()
      await backHome()
      await xp(15)
      await tap('Cloud saves')
      assert.equal(requests.length, 0)
      await fit()
      await p.screenshot({ path: 'test-results/cloud-' + engine.name() + '.png' })
      await tap('Create free account')
      const code = await p.locator('.cloud-key').innerText()
      assert.equal(code.length, 49)
      await fit()
      assert(await p.getByRole('button', { name: 'Enable automatic saves' }).isDisabled())
      await p.locator('.cloud-check input').check()
      await tap('Enable automatic saves')
      await p.locator('dialog [role=status]').filter({ hasText: 'Saved to cloud' }).waitFor()
      await tap('Close')
      await uploaded(1)
      await p.reload()
      await xp(15)
      await uploaded(1)
      assert.equal(send, 1)
      await p.context().setOffline(true)
      await tap('Complete Read for 20 minutes')
      await xp(40)
      await status('Upload pending')
      if (!live) {
        blocked = true
        await p.context().setOffline(false)
        await status('free limit reached')
        blocked = false
        await p.reload()
      } else await p.context().setOffline(false)
      await uploaded(2)
      for (const r of requests) {
        const payload = JSON.stringify([r.postData(), r.url(), r.headers()])
        assert(
          !payload.includes('Synthetic') &&
            !payload.includes('PrivateTester') &&
            !payload.includes(code),
        )
      }
      const a = p
      p = await phone()
      await xp(0)
      await tap('Cloud saves')
      await tap('Recover account')
      await field('Recovery code').fill('BAD')
      await tap('Find saves')
      await p.getByText(/Enter all ten/).waitFor()
      await field('Recovery code').fill(code.toLowerCase())
      await tap('Find saves')
      const latest = p.locator('.backup-point').filter({ hasText: 'Latest cloud save' })
      await latest.waitFor()
      await p.locator('.backup-point').filter({ hasText: 'Earlier cloud save' }).first().waitFor()
      if (!live) {
        corrupt = true
        await latest.click()
        await p.getByText(/Cannot verify this save/).waitFor()
        corrupt = false
      }
      await latest.click()
      await p.getByText('Selected copy', { exact: true }).waitFor()
      await fit()
      await tap('Restore cloud save')
      await xp(40)
      await uploaded(3)
      await tap('Faith & Religion')
      await checkNote()
      await backHome()
      await tap('The Daily Five')
      await checkTask()
      await backHome()
      const b = p
      p = a
      await tap('Complete Finish a focus session')
      await status('Automatic upload paused')
      await tap('Cloud saves')
      await tap('Disconnect device')
      await tap('Confirm disconnect')
      await tap('Create free account')
      await tap('Close')
      p = b
      await tap('Settings')
      await p.getByText('Protect save with passphrase', { exact: true }).click()
      for (const label of ['New passphrase', 'Repeat passphrase'])
        await field(label).fill('test local lock 123')
      await tap('Encrypt and lock')
      await field('Save passphrase').waitFor()
      const vault = await p.evaluate(async () => {
        const r = indexedDB.open('limitbreak')
        const d = await new Promise((ok) => (r.onsuccess = () => ok(r.result)))
        const get = d.transaction('vault').objectStore('vault').get('cloud')
        return new Promise((ok) => (get.onsuccess = () => ok(get.result)))
      })
      assert(vault.mode && !JSON.stringify(vault).includes(code))
      await field('Save passphrase').fill('test local lock 123')
      await tap('Unlock save')
      await xp(40)
      await uploaded(5)
      await tap('Cloud saves')
      await tap('Show recovery code')
      assert.ok((await p.locator('.cloud-key').innerText()) === code)
      await tap('Back')
      await tap('Delete cloud account')
      await field('Type DELETE CLOUD to confirm').fill('DELETE CLOUD')
      await tap('Permanently delete cloud saves')
      await tap('Recover account')
      await field('Recovery code').fill(code)
      await tap('Find saves')
      await p.getByText(/No save found/).waitFor()
      await tap('Close')
      await xp(40)
      assert.equal(db.prepare('SELECT count(*) n FROM versions').get().n, 0)
      assert.deepEqual(errors, [])
      console.log(
        'PASS',
        engine.name(),
        live ? 'live' : 'local',
        'consent, autosave, restart, offline queue, recovery, conflict, local lock and remote deletion',
      )
    } catch (e) {
      console.log(
        'FAIL',
        engine.name(),
        await p.locator('.cloud-link,dialog [role=alert], dialog h2').allTextContents(),
        errors,
      )
      throw e
    } finally {
      await browser.close()
      proxy?.close()
    }
  }
} finally {
  await server?.close()
}
