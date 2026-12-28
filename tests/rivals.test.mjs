import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply, fresh, totals } from '../src/engine.ts'
import { rankWeek, parseScore, scoreCode, weeklyScore } from '../src/rivals.ts'
import { checkRealm } from '../src/realm/model.ts'
const start = '2026-12-21',
  now = new Date(start + 'T12:00:00')
const friend = { name: 'Rook', score: 32, start }
const add = (s, score, remove = false) =>
  apply(
    s,
    { type: 'realm', action: { op: 'rival', score, remove }, revision: s.realm.revision },
    now,
  )
test('scores carry only a nickname, Monday and points, rejecting malformed and old codes', () => {
  const code = scoreCode({ ...friend, notes: 'private', log: 'session' })
  assert.equal(code, 'LB1:2026-12-21:32:Rook')
  assert.deepEqual(parseScore('Message\n' + code + '\napp link', '2026-12-27'), friend)
  for (const text of [
    'LB1:2026-12-21:2.3:A',
    'LB1:2026-12-21:1:<a>',
    'LB1:2026-12-21:1:',
    'LB1:2026-12-21:2:A:B',
    'LB1:2026-12-14:2:A',
  ])
    assert.throws(() => parseScore(text, start))
})
test('rivals never change XP, updates replace by nickname, ties share rank and Monday resets standings', () => {
  const s = fresh()
  apply(s, { type: 'log', item: 'read', source: start + '/read' }, now)
  const before = totals(s.ledger)
  add(s, friend)
  add(s, { ...friend, name: 'rOOk', score: 25 })
  add(s, { ...friend, name: 'Ace', score: 30 })
  assert.deepEqual(
    rankWeek(s, start).map((x) => x.rank),
    [1, 2, 2],
  )
  assert.deepEqual(totals(s.ledger), before)
  checkRealm(JSON.parse(JSON.stringify(s)))
  add(s, friend, true)
  assert.equal(rankWeek(s, start).length, 2)
  assert.equal(rankWeek(s, '2026-12-28').length, 1)
  assert.equal(weeklyScore(s, '2026-12-28'), 0)
  apply(s, { type: 'undo', id: 'tx-1' }, now)
  assert.equal(weeklyScore(s, start), 0)
  assert.throws(() => add(s, { ...friend, start: '2026-12-14' }))
})
