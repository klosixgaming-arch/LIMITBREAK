import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  apply,
  fresh,
  record,
  totals,
  track,
  day,
  shift,
  active,
  nutritionStatus,
  dailyBase,
} from '../src/engine.ts'
const start = '2026-06-01'
const date = (i = 0) => new Date(shift(start, i) + 'T12:00:00')
function setup(xp = 25) {
  const s = fresh()
  if (xp) record(s, date(), 'read', start + '/read', 'award', xp)
  return s
}
const log = (s, choice = 'Food', i = 0, cost = 10) =>
  apply(
    s,
    { type: 'nutrition', day: day(date(i)), ...nutritionStatus(s, day(date(i))), choice, cost },
    date(i),
  )
const undo = (s, id, i = 0) => apply(s, { type: 'undo', id }, date(i))
test('Food, Drink and Both share one voluntary loss, with no additional deductions or progression credits', () => {
  for (const mode of ['Balanced', 'Hardcore']) {
    for (const choice of ['Food', 'Drink', 'Both']) {
      const s = setup()
      s.profile.mode = mode
      const before = totals(s.ledger)
      log(s, choice)
      assert.throws(() => log(s, 'Drink'))
      const t = totals(s.ledger, true)
      assert.deepEqual([t.xp, t.lost, t.coins, t.gross, dailyBase(s, start)], [15, 10, 5, 25, 25])
      assert.deepEqual(t.attrs, before.attrs)
      assert.deepEqual(t.skills, before.skills)
      assert.equal(nutritionStatus(s, start).current.nutrition, choice)
      undo(s, 'tx-2')
      assert.throws(() => undo(s, 'tx-2'))
      assert.deepEqual(totals(s.ledger, true), before)
      log(s, 'Both')
      assert.equal(totals(s.ledger, true).xp, 15)
      assert.equal(active(s).filter((e) => e.kind === 'nutrition').length, 1)
      log(s, 'Drink', 1)
      assert.equal(totals(s.ledger, true).xp, 5)
    }
  }
})
test('protect level and balance, respect Casual and scheduled rest, reject stale price and day', () => {
  for (const [xp, cost] of [
    [0, 0],
    [1, 1],
    [500, 0],
    [501, 1],
    [502, 2],
  ]) {
    const s = setup(0)
    for(let left=xp,i=-9;left>0;left-=60,i++)record(s,date(i),'read',day(date(i))+'/read','award',Math.min(60,left))
    const before = totals(s.ledger)
    assert.equal(nutritionStatus(s, start).cost, cost)
    log(s, 'Food', 0, cost)
    const t = totals(s.ledger, true)
    assert.equal(t.xp, xp - cost)
    assert.equal(t.character.level, before.character.level)
  }
  const s = setup()
  s.profile.mode = 'Casual'
  assert.throws(() => log(s))
  log(s, 'Both', 0, 0)
  s.profile.mode = 'Hardcore'
  s.profile.rests = [{ from: shift(start, 1), to: shift(start, 2) }]
  log(s, 'Food', 1, 0)
  assert.throws(() => apply(s, { type: 'nutrition', day: start, choice: 'Food', cost: 2 }, date(3)))
  assert.throws(() => log(s, 'Bad', 3))
  assert.equal(totals(s.ledger, true).lost, 0)
})
test('daily cap constrains nutrition and daily misses even when the weekly cap is zero', () => {
  const s = setup(100)
  s.profile.dayCap = 11
  s.profile.weekCap = 0
  apply(
    s,
    { type: 'commit', item: 'focus', id: 'q', period: 'daily', due: start, required: true },
    date(),
  )
  log(s)
  apply(s, { type: 'tick' }, date(2))
  assert.equal(totals(s.ledger).lost, 20)
  log(s, 'Drink', 2, 1)
  log(s, 'Both', 3, 10)
  assert.equal(totals(s.ledger).lost, 31)
  undo(s, 'tx-2', 3)
  assert.equal(totals(s.ledger).lost, 21)
  log(s, 'Food', 4)
  assert.equal(totals(s.ledger).lost, 31)
  apply(s, { type: 'tick' }, date(80))
  assert.equal(totals(s.ledger).lost, 31)
})
test('a correction cannot farm XP after undoing the award that funded the check-in', () => {
  const s = setup()
  log(s)
  undo(s, 'tx-1')
  undo(s, 'tx-2')
  const t = totals(s.ledger, true)
  assert.deepEqual([t.gross, t.xp, t.lost, t.coins], [0, 0, 0, 0])
  assert.equal(dailyBase(s, start), 0)
})
test('a check-in does not block ordinary nutrition practice or create an automatic loss', () => {
  const s = setup()
  apply(
    s,
    { type: 'log', item: 'practice-physical-3', source: start + '/practice-physical-3' },
    date(),
  )
  assert.equal(totals(s.ledger).lost, 0)
  log(s)
  assert.equal(totals(s.ledger).skills['physical/Nutrition habits'], 9)
  assert.throws(() =>
    apply(s, { type: 'log', item: 'nutrition', source: start + '/nutrition' }, date()),
  )
})
test('a clipped award reversal absorbs each point once across multiple days', () => {
  const s = setup(10)
  record(s, date(), 'journal', start + '/journal', 'award', 3)
  log(s)
  log(s, 'Drink', 1, 3)
  undo(s, 'tx-1', 1)
  undo(s, 'tx-3', 1)
  undo(s, 'tx-4', 1)
  const t = totals(s.ledger, true)
  assert.equal(t.xp, 3)
  assert.equal(t.lost, 0)
})
function practice(s) {
  apply(
    s,
    { type: 'log', item: 'practice-physical-3', source: start + '/practice-physical-3' },
    date(),
  )
}
const balances = (s) => {
  const t = totals(s.ledger, true)
  return [t.xp, t.attrs.physical ?? 0, t.skills['physical/Nutrition habits'] ?? 0, t.coins]
}
test('One three-track check-in per day with matching undo and stale-price protection', () => {
  for (const mode of ['Hardcore', 'Balanced']) {
    for (const choice of ['Food', 'Drink', 'Both']) {
      const s = setup()
      s.profile.mode = mode
      const initial = nutritionStatus(s, start)
      practice(s)
      const before = totals(s.ledger)
      assert.throws(() => apply(s, { type: 'nutrition', day: start, choice, ...initial }, date()))
      log(s, choice)
      assert.deepEqual(balances(s), [25, 9, 9, 7])
      assert.throws(() => log(s))
      undo(s, 'tx-3')
      assert.deepEqual(totals(s.ledger, true), before)
    }
  }
})
test('An award reversal never creates Physical or Nutrition habits XP on refund', () => {
  const s = setup()
  practice(s)
  log(s)
  log(s, 'Drink', 1)
  undo(s, 'tx-2', 1)
  assert.deepEqual(balances(s), [5, 0, 0, 5])
  undo(s, 'tx-3', 1)
  undo(s, 'tx-4', 1)
  assert.deepEqual(balances(s), [25, 0, 0, 5])
})
test('Casual, planned rest and exhausted caps protect all balances', () => {
  for (const condition of ['casual', 'rest', 'limit']) {
    const s = setup()
    practice(s)
    if (condition === 'casual') s.profile.mode = 'Casual'
    if (condition === 'rest') s.profile.rests = [{ from: start, to: start }]
    if (condition === 'limit') s.profile.dayCap = 0
    log(s, 'Food', 0, 0)
    assert.deepEqual(balances(s), [35, 10, 10, 7])
  }
})
test('Untrained skills, independent level floors, old character-only entries and tampering', () => {
  const s = setup()
  record(s, date(), 'workout', start + '/workout', 'award', 60)
  const before = balances(s)
  log(s)
  assert.deepEqual(balances(s), [before[0] - 10, before[1] - 1, 0, before[3]])
  const e = s.ledger.at(-1)
  e.skills = { 'Nutrition habits': -1 }
  assert.throws(() => balances(s))
  e.skills = {}
  e.axp = -2
  assert.throws(() => balances(s))
  e.axp = 0
  e.xp = -2 // Preserve historical check-ins from before the new cap.
  assert.deepEqual(balances(s), [before[0] - 2, before[1], 0, before[3]])
  undo(s, e.id)
  assert.deepEqual(balances(s), before)
})
test('Exact level boundaries on each track allow the other track to change independently', () => {
  for (const skill of [true, false]) {
    const s = setup()
    practice(s)
    const row = s.ledger[1]
    const key = 'Nutrition habits'
    const target = track(totals(s.ledger), 'physical', skill ? key : undefined).need
    // Adjust a synthetic balance for the preview only.
    if (skill) row.skills[key] = target
    else row.axp = target
    const { physicalCost, skillCost } = nutritionStatus(s, start)
    assert.deepEqual([physicalCost, skillCost], skill ? [1, 0] : [0, 1])
  }
})
const healthy = (s, i = 0) =>
  apply(s, { type: 'log', item: 'healthy', source: day(date(i)) + '/healthy' }, date(i))
test('Healthy eating awards 2 base per track once per local day, reverses, and cannot stack with meal prep', () => {
  const s = fresh()
  healthy(s)
  assert.deepEqual(balances(s), [2, 2, 2, 0])
  assert.equal(dailyBase(s, start), 2)
  assert.throws(() => healthy(s))
  assert.throws(() => practice(s))
  undo(s, 'tx-1')
  assert.deepEqual(balances(s), [0, 0, 0, 0])
  practice(s)
  assert.throws(() => healthy(s))
  healthy(s, 1)
  assert.deepEqual(balances(s), [12, 12, 12, 2])
  assert.throws(() =>
    apply(s, { type: 'log', item: 'healthy', source: start + '/healthy' }, date(2)),
  )
})
test('Healthy rewards respect diminishing returns, can coexist with mobility and never cause automatic loss', () => {
  const s = setup(2400)
  apply(
    s,
    { type: 'log', item: 'practice-physical-2', source: start + '/practice-physical-2' },
    date(),
  )
  healthy(s)
  const e = s.ledger.at(-1)
  assert.deepEqual([e.xp, e.axp, e.skills['Nutrition habits'], e.coins], [1, 1, 1, 0])
  assert.equal(totals(s.ledger, true).lost, 0)
})
test('Daily off-goal check-in has one cost for both categories and preserves all three floors', () => {
  const s = fresh()
  healthy(s)
  log(s, 'Both', 0, 2)
  assert.deepEqual(balances(s), [0, 1, 1, 0])
  assert.throws(() => log(s, 'Drink', 0, 0))
  undo(s, 'tx-2')
  assert.deepEqual(balances(s), [2, 2, 2, 0])
})
