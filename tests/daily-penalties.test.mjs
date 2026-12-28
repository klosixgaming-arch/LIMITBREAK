import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh, shift, apply } from '../src/engine.ts'
import { checkRealm } from '../src/realm/model.ts'
import { boardStats, expiresAt } from '../src/duties.ts'
const date = (n) => shift('2026-12-20', n)
const at = (n) => new Date(date(n) + 'T12:00:00')
const action = (s, n, a) =>
  apply(s, { type: 'realm', revision: s.realm.revision, action: a }, at(n))
const terms = (s, mode, n, d = n) => action(s, n, { op: 'dailyFive', date: date(d), mode })
const task = (s, n, i, mode = 'check') =>
  action(s, n, { op: 'duty', id: 'id' + i, title: 'Task ' + i, daily: true, mode, date: date(n) })
const check = (s, n, count) => {
  for (let i = 1; i <= count; i++) task(s, n, i)
}
const tick = (s, i) => apply(s, { type: 'tick' }, at(i))
const stats = (s) => boardStats(s.realm.board, '')
function funded(n = 1) {
  const s = fresh()
  for (let i = 1; i <= 6; i++) task(s, -n, i, 'add')
  for (let i = -n; i < 0; i++) check(s, i, 5)
  return s
}

test('shortfall from 0–6 checks, including grace boundary, offline restart and independent balances', () => {
  for (const mode of ['Balanced', 'Hardcore'])
    for (let n = 0; n <= 6; n++) {
      const s = funded()
      s.profile.mode = mode
      terms(s, 'require', 0)
      check(s, 0, n)
      const end = expiresAt(date(0), 24)
      apply(s, { type: 'tick' }, new Date(end - 1))
      assert.equal(stats(s).xp, n >= 5 ? 10 : 5)
      apply(s, { type: 'tick' }, new Date(end))
      assert.equal(stats(s).xp, n >= 5 ? 10 : n)
      assert.equal(stats(s).lost, Math.max(0, 5 - n))
      const copy = JSON.parse(JSON.stringify(s))
      tick(copy, 2)
      assert.deepEqual(copy, s)
      assert.equal(copy.ledger.length, 0)
      checkRealm(copy)
    }
})
test('opting in is forward only, no delayed debt and no negative balance across multiple skipped days', () => {
  const s = funded()
  tick(s, 8)
  assert.equal(stats(s).xp, 5)
  terms(s, 'require', 8)
  tick(s, 12)
  assert.equal(stats(s).history.size, 3)
  assert.equal(stats(s).xp, 0)
  check(s, 12, 5)
  tick(s, 13)
  assert.equal(stats(s).xp, 5)
  checkRealm(s)
  const t = fresh()
  terms(t, 'require', 0)
  for (let i = 1; i <= 5; i++) task(t, 1, i, 'add')
  check(t, 1, 5)
  tick(t, 2)
  assert.equal(stats(t).xp, 5)
  checkRealm(t)
})
test('rest, grace-day rest, manual excuses, pause and Casual protect the player', () => {
  for (const rest of [0, 2]) {
    const s = funded()
    s.profile.rests = [{ from: date(rest), to: date(rest) }]
    terms(s, 'require', 0)
    tick(s, 2)
    assert.equal(stats(s).history.get(date(0)).reason, 'Rest')
    assert.equal(stats(s).xp, 5)
    checkRealm(s)
  }
  const s = funded()
  terms(s, 'require', 0)
  terms(s, 'excuse', 1, 0)
  terms(s, 'excuse', 1)
  tick(s, 3)
  assert.equal(stats(s).xp, 5)
  terms(s, 'pause', 3)
  tick(s, 6)
  assert.equal(stats(s).history.size, 2)
  terms(s, 'require', 6)
  apply(s, { type: 'profile', profile: { ...s.profile, mode: 'Casual' } }, at(7))
  assert.throws(() => terms(s, 'require', 7))
  tick(s, 10)
  assert.equal(stats(s).xp, 5)
  checkRealm(s)
})
test('deductions can lower Daily Five level and settle atomically before the first task after midnight', () => {
  const s = funded(20)
  assert.equal(stats(s).level, 2)
  s.profile.grace = 0
  terms(s, 'require', 0)
  check(s, 0, 4)
  check(s, 1, 1)
  assert.equal(stats(s).xp, 99)
  assert.equal(stats(s).level, 1)
  assert.equal(stats(s).history.size, 1)
  checkRealm(s)
  const board = s.realm.board
  board.history[0].loss = 2
  assert.throws(() => checkRealm(s))
  board.history[0].loss = 1
  board.history.push({ ...board.history[0] })
  assert.throws(() => checkRealm(s))
})
