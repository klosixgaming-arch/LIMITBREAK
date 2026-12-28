import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, fresh, totals, pending, day, shift, streak, deadline } from '../src/engine.ts'
import { rank, progress, rules, catalog, practice, branches } from '../src/rules.ts'
const date = '2026-01-05'
const at = (n = 0, h = 12) => new Date(shift(date, n) + 'T' + String(h).padStart(2, '0') + ':00:00')
const log = (s, item, n = 0) =>
  apply(s, { type: 'log', source: day(at(n)) + '/' + item, item }, at(n))
const commit = (s, item = 'read', period = 'daily', required = true, n = 0) =>
  apply(
    s,
    { type: 'commit', id: 'q' + s.commitments.length, item, period, required, due: day(at(n)) },
    at(n),
  )
const tick = (s, n = 2) => apply(s, { type: 'tick' }, at(n))
const state = (mode = 'Balanced') => {
  const s = fresh()
  Object.assign(s.profile, { mode, dayCap: rules[mode].dayCap, weekCap: rules[mode].weekCap })
  for (const a of ['workout', 'journal', 'budget', 'create', 'family']) log(s, a, -1)
  return s
}
test('every base skill has a path to earn XP, daily practice limit is per attribute', () => {
  for (const [branch, names] of Object.entries(branches)) {
    for (const name of names)
      assert.ok(
        [...catalog, ...practice].some((a) => a.branch === branch && a.skills.includes(name)),
      )
  }
  const s = fresh()
  const choices = practice.filter((a) => a.branch === 'physical')
  log(s, choices[0].id)
  assert.throws(() => log(s, choices[1].id))
  log(s, practice.find((a) => a.branch === 'family').id)
  assert.equal(totals(s.ledger).xp, 20)
})
test('lowered custom cap, resuming after a long absence and automated recovery', () => {
  const s = state()
  s.profile.weekCap = 7
  s.profile.grace = 0
  commit(s, 'plan', 'weekly')
  tick(s, 28)
  assert.equal(totals(s.ledger).lost, 7)
  log(s, 'plan', 28)
  assert.equal(totals(s.ledger).xp, 83)
})
test('level curves, ranks, overflow and caps', () => {
  for (const [curve, need, next] of [
    ['character', 500, 580],
    ['attribute', 100, 109],
    ['skill', 100, 103],
  ]) {
    assert.equal(progress(need - 1, curve).level, 1)
    assert.equal(progress(need + next, curve).level, 3)
    assert.equal(progress(need + next, curve).within, 0)
    assert.equal(progress(1e7, curve).max, curve !== 'character')
  }
  assert.deepEqual([1, 10, 25, 40, 60, 80, 100].map(rank), [
    'Novice',
    'Apprentice',
    'Adept',
    'Veteran',
    'Elite',
    'Legend',
    'Master',
  ])
})
test('no double allocation, replay, or duplicate undo', () => {
  const s = fresh()
  log(s, 'workout')
  assert.throws(() => log(s, 'workout'))
  const t = totals(s.ledger)
  assert.equal(t.xp, 15)
  assert.equal(t.attrs.physical, 60)
  assert.equal(t.coins, 3)
  assert.deepEqual(t.skills, { 'physical/Strength': 30, 'physical/Endurance': 30 })
  apply(s, { type: 'undo', id: 'tx-1' }, at())
  assert.throws(() => apply(s, { type: 'undo', id: 'tx-1' }, at()))
  assert.equal(totals(s.ledger).coins, 0)
  log(s, 'workout')
  assert.deepEqual(totals(s.ledger), t)
})
for (const mode of ['Casual', 'Balanced', 'Hardcore'])
  for (const period of ['daily', 'weekly']) {
    test(mode + ' ' + period + ' grace and exact-once loss', () => {
      const s = state(mode)
      commit(s, 'read', period)
      const d = deadline(s.commitments[0])
      assert.equal(d, +at(2, 0))
      apply(s, { type: 'tick' }, new Date(d - 1))
      assert.equal(pending(s).length, 1)
      apply(s, { type: 'tick' }, new Date(d))
      tick(s, 40)
      tick(s, 41)
      const t = totals(s.ledger)
      assert.equal(t.lost, rules[mode][period])
      assert.equal(t.gross, 80)
      assert.equal(t.xp, 80 - t.lost)
      assert.equal(t.coins, 15)
      assert.equal(s.ledger.length, 6)
    })
  }
test('protected catalog, optional and rest exemptions', () => {
  const s = state()
  for (const a of catalog.filter((a) => !a.eligible)) assert.throws(() => commit(s, a.id))
  commit(s, 'plan', 'daily', false)
  tick(s)
  commit(s, 'read', 'weekly', true, 3)
  s.profile.rests = [{ from: shift(date, 3), to: shift(date, 3) }]
  tick(s, 8)
  assert.equal(totals(s.ledger).lost, 0)
})
test('reschedule, excuse, easier settings, zero floors', () => {
  const s = fresh()
  commit(s)
  apply(s, { type: 'reschedule', id: 'q0', due: shift(date, 3) }, at())
  tick(s)
  assert.equal(pending(s).length, 1)
  apply(s, { type: 'reschedule', id: 'q0' }, at(2))
  tick(s, 6)
  assert.equal(s.ledger.length, 0)
  commit(s, 'read', 'weekly', true, 7)
  tick(s, 10)
  assert.equal(totals(s.ledger).xp, 0)
  const c = state()
  commit(c)
  c.profile.mode = 'Casual'
  tick(c)
  assert.equal(totals(c.ledger).lost, 0)
  const d = state()
  commit(d)
  d.profile.mode = 'Hardcore'
  tick(d)
  assert.equal(totals(d.ledger).lost, 10)
})
test('caps aggregate simultaneous and sequential losses, reset Monday', () => {
  for (const mode of ['Balanced', 'Hardcore']) {
    const s = state(mode)
    s.profile.grace = 0
    for (let i = -36; i < -1; i++) log(s, 'workout', i)
    for (let i = 0; i < 7; i++) {
      for (const a of ['read', 'plan', 'study', 'focus']) commit(s, a, 'weekly', true, i)
      tick(s, i + 1)
      assert.equal(
        totals(s.ledger).lost,
        Math.min((i + 1) * 4 * rules[mode].weekly, rules[mode].weekCap) +
          (i === 6 ? 4 * rules[mode].weekly : 0),
      )
    }
  }
})
test('skill, attribute, character and streak regression, past awards retained', () => {
  const s = fresh()
  for(let n=-42;n< -4;n++)log(s,'plan',n)
 for (let n = -4; n < 0; n++) {
    commit(s, 'read', 'daily', true, n)
    log(s, 'read', n)
  }
  log(s, 'plan', -1)
  log(s, 'routine', -1)
  assert.equal(streak(s, 'read'), 4)
  assert.equal(progress(totals(s.ledger).xp).level, 2)
  commit(s)
  tick(s)
  const t = totals(s.ledger)
  assert.equal(streak(s, 'read'), 0)
  assert.equal(t.xp, 490)
  assert.equal(t.gross, 500)
  assert.equal(t.attrs.knowledge, 90)
  assert.equal(t.skills['knowledge/Reading'], 90)
  assert.equal(progress(t.xp).level, 1)
})
test('undo a completed commitment after grace, never negative', () => {
  const s = fresh()
  commit(s)
  log(s, 'read')
  tick(s)
  assert.equal(s.ledger.length, 1)
  apply(s, { type: 'undo', id: 'tx-1' }, at(3))
  tick(s, 4)
  assert.equal(s.ledger.length, 3)
  assert.equal(totals(s.ledger).xp, 0)
})
