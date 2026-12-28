import { test } from 'node:test'
import assert from 'node:assert/strict'
import { instructions, parseDraft } from '../src/phone/prompts.ts'
import { fromOutline } from '../src/builder.ts'
test('Device inference requires consent, limits modes and excludes unrelated personal content', () => {
  const q = {
    consent: true,
    mode: 'family',
    passage: 'Play a game',
    profile: 'private-name',
    notes: 'private-notes',
  }
  assert.throws(() => instructions({ ...q, consent: false }))
  assert.throws(() => instructions({ ...q, mode: 'spend' }))
  for (const mode of ['family', 'reflect', 'review', 'quiz', 'fitness']) {
    const msg = instructions({ ...q, mode })
    assert(!msg.includes('private-'))
    assert(msg.includes('Play a game'))
  }
})
test('Model text is limited to reviewable content and cannot mint rewards', () => {
  const sample = [
    'Learn to draw',
    ['Sketch', 'Select a subject', 'Try gestures', 1],
    ['Paint', 'Mix color', 'Apply', 2],
    ['Share', 'Photograph', 'Show a friend', 1],
  ]
  const plan = fromOutline(
    parseDraft(JSON.stringify(sample), true),
    'Learn drawing',
    '2026-12-27',
    3,
  )
  assert.equal(plan.tasks.length, 9)
  assert.equal(plan.tasks[3].needs[0], plan.tasks[0].id)
  assert.throws(() => parseDraft(JSON.stringify([...sample, { xp: 999 }]), true))
  assert.throws(() => parseDraft('{"xp":500}', false))
  assert.throws(() => parseDraft('[[1,"a"],["q","a"]]', false))
  assert.equal(parseDraft('[["What","One"],["Where","Two"]]', false).cards.length, 2)
})
