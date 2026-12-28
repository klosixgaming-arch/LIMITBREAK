import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const server = await preview({ preview: { host: '127.0.0.1', port: 4411, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({
  viewport: { width: 1280, height: 900 },
  reducedMotion: 'reduce',
})
page.setDefaultTimeout(10000)
const errors = []
page.on('pageerror', (e) => errors.push(e))
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const shot = (name) => page.screenshot({ path: 'test-results/' + name + '.png' })
try {
  await page.goto('http://127.0.0.1:4411')
  await button('AI').click()
  await page.getByLabel('Your goal').fill('Make a playable haunted mansion game demo in Godot.')
  await button('Plan my goal').click()
  await page
    .getByLabel('What should the player')
    .fill('Escape the building using one key. Solo developer.')
  const gen = button('Generate draft')
  await gen.waitFor()
  assert(await gen.isDisabled())
  await page.getByLabel('Allow this PC').check()
  await shot('ai')
  let firstTitles = []
  for (const pass of [1, 2]) {
    if (pass === 2)
      await page
        .getByLabel('Revision request')
        .fill('Add a milestone about testing the locked door with a key before delivery.')
    const reply = page.waitForResponse(
      (r) => r.url().endsWith('/api/quest-builder') && r.request().method() === 'POST',
      { timeout: 120000 },
    )
    await button(pass === 1 ? 'Generate draft' : 'Revise draft').click()
    const response = await reply
    const plan = await response.json()
    console.log(
      'Generation',
      pass,
      response.status(),
      plan.title,
      plan.milestones?.map((m) => m.title),
    )
    assert(response.ok(), JSON.stringify(plan))
    await page.locator('.review .editor').waitFor()
    await shot('review')
    if (pass === 1)
      firstTitles = await page
        .getByLabel('Objective title')
        .evaluateAll((inputs) => inputs.map((el) => el.value))
    if (pass === 2) {
      const titles = await page
        .getByLabel('Objective title')
        .evaluateAll((inputs) => inputs.map((el) => el.value))
      assert(
        titles.some((s) => /locked door/i.test(s)),
        titles.join('; '),
      )
      assert(firstTitles.every((t) => titles.includes(t)))
    }
    assert((await page.getByLabel('Objective title').count()) >= 3)
    assert.equal(await page.getByLabel('XP reward').inputValue(), '500')
    await button('Quests').click()
    assert.equal(await page.locator('.questrow').count(), 0)
    await button('AI').click()
  }
  await page.locator('.editor input[maxlength="120"]').fill('Approved demo')
  await page.getByLabel('Subtask title').first().fill('Choose the escape route')
  await button('Approve & activate').click()
  await page.locator('.questrow').filter({ hasText: 'Approved demo' }).click()
  await page.getByText('Choose the escape route', { exact: true }).first().waitFor()
  await button('Close').click()
  await page.reload()
  await page.locator('.questrow').filter({ hasText: 'Approved demo' }).waitFor()
  await button('0 Limit Coins, open history').waitFor()
  await button('Home').click()
  await page.locator('.library-link').click()
  await button('Study').click()
  await button('New subject').click()
  await page.getByLabel('Subject name').fill('Astronomy')
  await button('Save subject').click()
  await button('Study assistant').click()
  const sheet = page.locator('dialog')
  await sheet
    .getByLabel('Source passage')
    .fill(
      'The Sun is the closest star to Earth. Earth travels around the Sun once a year. The Moon is a natural satellite of Earth. It reflects sunlight.',
    )
  await sheet.getByRole('checkbox').check()
  const quiz = page.waitForResponse((r) => r.url().endsWith('/api/study-quiz'), { timeout: 120000 })
  await button('Draft quiz').click()
  const res = await quiz
  const data = await res.json()
  assert(res.ok() && data.cards.length >= 2, JSON.stringify(data))
  await button('Approve flashcards').waitFor()
  console.log(
    'Live quiz',
    data.cards.map((x) => x.front),
  )
  await sheet.getByRole('textbox', { name: 'Question' }).first().fill('Edited live quiz question')
  await button('Approve flashcards').click()
  await page.getByText('Edited live quiz question', { exact: true }).waitFor()
  await button('Study assistant').click()
  await button('Roadmap').click()
  await sheet
    .getByLabel('Learning goal and current ability')
    .fill(
      'Beginner. Study the planets in the solar system, read a chapter per week and verify understanding with a quiz.',
    )
  await sheet.getByRole('checkbox').check()
  const roadmap = page.waitForResponse(
    (r) => r.url().endsWith('/api/quest-builder') && r.request().method() === 'POST',
    { timeout: 120000 },
  )
  await button('Draft roadmap').click()
  const outline = await roadmap
  assert(outline.ok())
  await sheet.locator('.editor input[maxlength="120"]').fill('Solar system study plan')
  await button('Approve & activate').click()
  await page.locator('.questrow').filter({ hasText: 'Solar system study plan' }).waitFor()
  await button('0 Limit Coins, open history').waitFor()
  console.log('PASS live quiz, editable cards and approved Knowledge roadmap')
  await button('Home').click()
  await button('Hearth').click()
  await button('Fatherhood').click()
  await button('Planner').click()
  await page
    .getByLabel('What would you like to do?')
    .fill('At home with a 9 year old who enjoys drawing, one hour and free.')
  assert(await button('Suggest activities').isDisabled())
  await page.getByLabel('Allow local AI for this request').check()
  const ideas = page.waitForResponse((r) => r.url().endsWith('/api/life-draft'), {
    timeout: 120000,
  })
  await button('Suggest activities').click()
  const response = await ideas
  assert(response.ok())
  assert((await response.json()).cards.length >= 2)
  await button('Return to offline ideas').waitFor()
  await button('Bucket list').click()
  await sheet.getByLabel('Title', { exact: true }).fill('Edited home activity')
  await button('Save entry').click()
  await sheet.waitFor({ state: 'detached' })
  await button('Records').click()
  await page.getByText('Edited home activity', { exact: true }).waitFor()
  await button('0 Limit Coins, open history').waitFor()
  console.log('PASS local AI family activities, editable approval and no automatic credit')
  assert.deepEqual(errors, [])
  console.log(
    'PASS live local generation, revision, zero unapproved writes, editable plan, approval, persistence and no self-award',
  )
} catch (e) {
  console.error(errors, (await page.locator('body').innerText()).slice(-1400))
  await shot('ai-error')
  throw e
} finally {
  await browser.close()
  await server.close()
}
