import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const server = await preview({ preview: { host: '127.0.0.1', port: 4416, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage()
  p.setDefaultTimeout(18000)
  p.on('requestfailed', (r) => console.log('Lookup request failed', r.failure().errorText))
  p.on('console', (msg) => {
    if (msg.type() === 'error') console.log(msg.text().slice(0, 220))
  })
  await p.goto('http://127.0.0.1:4416/')
  await p.locator('.library-link').click()
  await p.getByRole('button', { name: 'Add book', exact: true }).click()
  await p.getByLabel('ISBN', { exact: true }).fill('9780306406157')
  await p.getByRole('button', { name: 'Look up' }).click()
  const message = await p.locator('dialog .note').innerText()
  assert.match(message, /Review the Open Library/)
  assert.match(await p.getByLabel('Title', { exact: true }).inputValue(), /Error-correction/i)
  console.log('PASS live ISBN metadata preview')
} finally {
  await browser.close()
  await server.close()
}
