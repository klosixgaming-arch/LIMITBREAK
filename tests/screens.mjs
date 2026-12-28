import { chromium } from 'playwright-core'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  page.on('pageerror', console.error)
  await page.goto('http://127.0.0.1:4173/')
  await page.waitForSelector('.hero', { timeout: 4500 })
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [1440, 960],
    [390, 844],
    [320, 680],
    [820, 1050],
  ]) {
    await page.setViewportSize({ width, height })
    await page.screenshot({ path: 'test-results/home' + width + '.png', fullPage: true })
  }
} finally {
  await browser.close()
}
