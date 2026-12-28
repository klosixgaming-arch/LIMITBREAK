import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply, day, fresh, totals, shift } from '../src/engine.ts'
import { checkRealm } from '../src/realm/model.ts'
import { boardStats } from '../src/duties.ts'
const date = (i) => shift('2026-12-27', i)
const time = (i) => new Date(date(i) + 'T12:00:00')
const act = (s, a, i = 0) =>
  apply(s, { type: 'realm', revision: s.realm.revision, action: a }, time(i))
const job = (s, mode, n, i = 0, daily = true, title = 'Task ' + n) =>
  act(s, { op: 'duty', mode, date: date(i), id: 't' + n, daily, title }, i)
const stats = (s, i = 0) => boardStats(s.realm.board, date(i))
test('Daily Five XP requires five distinct checks, no double credit and reversible level', () => {
  const s = fresh()
  for (let i = 1; i <= 6; i++) job(s, 'add', i)
  assert.throws(() => job(s, 'add', 7, 0, true, ' task    2 '))
  for (let i = 1; i <= 4; i++) job(s, 'check', i)
  assert.equal(stats(s).xp, 0)
  assert.throws(() => job(s, 'check', 3))
  job(s, 'check', 5)
  assert.equal(stats(s).xp, 5)
  job(s, 'check', 6)
  job(s, 'undo', 6)
  assert.equal(stats(s).xp, 5)
  job(s, 'undo', 5)
  assert.equal(stats(s).xp, 0)
  job(s, 'check', 5)
  for (let i = 1; i < 20; i++) {
    assert.equal(stats(s, i).done.size, 0)
    for (let t = 1; t <= 5; t++) job(s, 'check', t, i)
  }
  assert.equal(stats(s, 19).level, 2)
  assert.equal(stats(s, 19).within, 0)
  assert.equal(stats(s, 19).need, 103)
  assert.equal(totals(s.ledger).xp, 0)
  assert.equal(totals(s.ledger).coins, 0)
  job(s, 'undo', 1, 19)
  assert.equal(stats(s, 19).level, 1)
  assert.equal(stats(s, 19).xp, 95)
  checkRealm(s)
  s.realm.board.checks.push(s.realm.board.checks[0])
  assert.throws(() => checkRealm(s))
})
test('previous wins keep 10 XP but unfinished days and new wins earn 5', () => {
  const s = fresh()
  for (let n = 1; n <= 6; n++) job(s, 'add', n)
  for (let n = 1; n <= 5; n++) job(s, 'check', n)
  for (let n = 1; n <= 4; n++) job(s, 'check', n, 1)
  delete s.realm.board.legacyDays
  assert.equal(stats(s).xp, 10)
  job(s, 'check', 5, 1)
  const restored = JSON.parse(JSON.stringify(s))
  checkRealm(restored)
  assert.equal(stats(restored, 1).xp, 15)
  assert.equal(stats(restored, 1).awards.get(date(0)), 10)
  assert.equal(stats(restored, 1).awards.get(date(1)), 5)
  job(restored, 'undo', 5, 1)
  assert.equal(stats(restored, 1).xp, 10)
  job(s, 'undo', 5)
  job(s, 'check', 5)
  assert.equal(stats(s).xp, 10)
  checkRealm(s)
})
test('midnight, incomplete errands, stable history and stale requests', () => {
  const s = fresh()
  job(s, 'add', 1, 0, false)
  job(s, 'add', 2, 0, false)
  job(s, 'add', 3)
  job(s, 'check', 1)
  job(s, 'check', 3)
  assert.throws(() => job(s, 'remove', 3))
  assert.deepEqual(
    stats(s, 1).tasks.map((t) => t.id),
    ['t2', 't3'],
  )
  job(s, 'edit', 3, 1, true, 'Trash')
  job(s, 'remove', 2, 1)
  assert.equal(stats(s, 1).tasks.length, 1)
  assert.equal(stats(s, 1).days.get(date(0))[0].title, 'Task 3')
  assert.throws(() => act(s, { op: 'duty', mode: 'check', date: date(0), id: 't3' }, 1))
  checkRealm(s)
})
const devotion = (s, practice, mode = 'create', i = 0) =>
  act(s, { op: 'devotion', date: date(i), practice, mode, notes: 'Private' })
test('faith defaults off, shares one daily reward, toggle retains entries, undo last reverses reward', () => {
  const s = fresh()
  const prayer = 'Daily prayer',
    church = 'Church attendance'
  assert.throws(() => devotion(s, prayer))
  s.profile.faith = true
  devotion(s, prayer)
  devotion(s, church)
  devotion(s, prayer, 'edit')
  assert.throws(() => devotion(s, prayer))
  assert.equal(totals(s.ledger).xp, 15)
  assert.equal(s.ledger.length, 1)
  s.profile.faith = false
  apply(s, { type: 'tick' }, time(20))
  assert.equal(s.realm.devotions.length, 2)
  assert.equal(s.ledger.length, 1)
  checkRealm(s)
  s.profile.faith = true
  devotion(s, prayer, 'remove')
  assert.equal(totals(s.ledger).xp, 15)
  checkRealm(s)
  devotion(s, church, 'remove')
  assert.equal(totals(s.ledger).xp, 0)
  checkRealm(s)
})
test('existing Sanctuary award, a past date and disabled Mental grant no extra XP', () => {
  const s = fresh()
  s.profile.faith = true
  apply(s, { type: 'log', item: 'reflect', source: date(0) + '/reflect' }, time(0))
  devotion(s, 'Daily prayer')
  devotion(s, 'Sacred reading', 'create', -1)
  assert.equal(s.ledger.length, 1)
  devotion(s, 'Daily prayer', 'remove')
  assert.equal(s.ledger.length, 1)
  s.profile.enabled = ['physical']
  devotion(s, 'Community service')
  assert.equal(s.ledger.length, 1)
  checkRealm(s)
  s.realm.devotions[0].practice = 'Unknown'
  assert.throws(() => checkRealm(s))
})
