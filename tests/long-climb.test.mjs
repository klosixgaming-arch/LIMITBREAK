import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, fresh, totals, shift, day } from '../src/engine.ts'
import { hygieneDraft } from '../src/missions.ts'
import { hygiene, earned, rules } from '../src/rules.ts'
const at = (n) => new Date(shift('2026-12-08', n) + 'T12:00:00')
const log = (s, item, n = 0) =>
  apply(s, { type: 'log', item, source: day(at(n)) + '/' + item }, at(n))
const tick = (s, n) => apply(s, { type: 'tick' }, at(n))
const balance = (s) => totals(s.ledger, true)
const item = 'hygiene-brush'
const accept = (s, id = item, options = {}) =>
  apply(s, { type: 'publish', draft: { ...hygieneDraft(id, day(at(0))), ...options } }, at(0))
const funded = () => {
  const s = fresh()
  for (let i = -5; i < 0; i++) {
    log(s, 'workout', i)
    log(s, item, i)
  }
  return s
}
test('34 separate standard workouts earn Level 2. Undo and replay restore the exact bar', () => {
  const s = fresh()
  for (let i = 0; i < 33; i++) log(s, 'workout', i)
  const a = balance(s)
  assert.deepEqual([a.character.level, a.character.need, a.xp], [1, 500, 495])
  log(s, 'workout', 33)
  const b = balance(s)
  assert.deepEqual(
    [b.character.level, b.character.need, b.character.within, b.coins],
    [2, 580, 10, 102],
  )
  apply(s, { type: 'undo', id: s.ledger.at(-1).id }, at(33))
  assert.equal(balance(s).character.level, 1)
  log(s, 'workout', 33)
  assert.equal(balance(s).xp, b.xp)
  assert.equal(earned(2500, 1, 0), 119)
  assert.equal(earned(500, 1, 0), 113)
})
test('Hygiene is optional, once per task and local day, reversible, pays no coins', () => {
  const s = fresh()
  for (const a of hygiene) {
    log(s, a.id)
    assert.throws(() => log(s, a.id))
  }
  const a = balance(s)
  assert.deepEqual([a.xp, a.attrs.physical, a.skills['physical/Hygiene'], a.coins], [6, 6, 6, 0])
  apply(s, { type: 'undo', id: 'tx-1' }, at(0))
  assert.equal(balance(s).xp, 5)
  log(s, item)
  tick(s, 10)
  assert.equal(balance(s).lost, 0)
  assert.equal(balance(s).xp, 6)
})
test('Required check-in settles its own day exactly once without bonus farming', () => {
  const s = funded()
  accept(s)
  assert.throws(() => accept(s))
  assert.throws(() => accept(s, 'hygiene-face', { xp: 500 }))
  const a = balance(s)
  log(s, item)
  assert.equal(s.plans[0].runs[0].result, 'Completed')
  assert.equal(balance(s).xp, a.xp + 1)
  tick(s, 2)
  log(s, item, 2)
  tick(s, 3)
  const b = balance(s)
  assert.equal(b.lost, 5)
  assert.equal(b.xp, a.xp + 2 - 5)
  assert.equal(b.attrs.physical, a.attrs.physical + 2 - 3)
  assert.equal(b.skills['physical/Hygiene'], a.skills['physical/Hygiene'] + 2 - 1)
  tick(s, 3)
  assert.equal(balance(s).lost, 5)
})
test('24 hour grace, monthly repeat, shared cap, Casual, Hardcore, rest and empty balance', () => {
  for (const [mode, loss] of [
    ['Balanced', 5],
    ['Hardcore', 10],
    ['Casual', 0],
  ]) {
    const s = funded()
    Object.assign(s.profile, { mode, dayCap: rules[mode].dayCap, weekCap: rules[mode].weekCap })
    accept(s)
    tick(s, 1)
    assert.equal(balance(s).lost, 0)
    tick(s, 2)
    assert.equal(balance(s).lost, loss)
    tick(s, 3)
    assert.equal(balance(s).lost, loss + Math.round(loss * 1.25))
  }
  const s = funded()
  s.profile.dayCap = 7
  accept(s)
  accept(s, 'hygiene-face')
  tick(s, 2)
  assert.equal(balance(s).lost, 7)
  const protectedSave = funded()
  accept(protectedSave)
  protectedSave.profile.rests = [{ from: day(at(0)), to: day(at(0)) }]
  tick(protectedSave, 2)
  assert.equal(balance(protectedSave).lost, 0)
  const empty = fresh()
  accept(empty)
  tick(empty, 2)
  assert.equal(balance(empty).xp, 0)
})
