import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  fresh,
  apply,
  totals,
  record,
  shift,
  remainingLoss,
  nutritionStatus,
} from '../src/engine.ts'
import { weeklyDraft, planRisk, createDraft } from '../src/missions.ts'
import { rules } from '../src/rules.ts'
const start = '2028-03-06',
  at = (n) => new Date(shift(start, n) + 'T12:00:00')
const tick = (s, n) => apply(s, { type: 'tick' }, at(n))
const room = (s, n, period) => remainingLoss(s, shift(start, n), s.profile, period)
function player(mode = 'Balanced') {
  const s = fresh()
  Object.assign(s.profile, { mode, dayCap: rules[mode].dayCap, weekCap: rules[mode].weekCap })
  for(let i=-8;i<0;i++)record(s,at(i),'read',shift(start,i)+'/read','award',60)
  return s
}
function goal(s) {
  apply(s, { type: 'publish', draft: weeklyDraft(start) }, at(0))
  return s.plans.at(-1)
}
function accept(s, item, period, n) {
  apply(
    s,
    {
      type: 'commit',
      item,
      period,
      tier: 'Critical',
      required: true,
      id: item,
      due: shift(start, n),
    },
    at(0),
  )
}
test('a daily loss and a weekly goal use independent budgets, including same-day settlement in either order', () => {
  for (const dailyFirst of [true, false]) {
    const s = player()
    if (dailyFirst) accept(s, 'study', 'daily', 6)
    else
      apply(
        s,
        {
          type: 'publish',
          draft: {
            ...createDraft('Quest', shift(start, 6)),
            tier: 'Critical',
            title: 'Study',
            required: true,
            due: shift(start, 6),
          },
        },
        at(0),
      )
    goal(s)
    tick(s, 8)
    assert.deepEqual(
      s.ledger
        .filter((e) => e.kind === 'penalty')
        .map((e) => e.xp)
        .sort((a, b) => a - b),
      [-150, -30],
    )
    assert.equal(room(s, 8, 'weekly'), 150)
    assert.equal(room(s, 8, 'daily'), 0)
    assert.equal(room(s, 9, 'daily'), 30)
    assert.equal(room(s, 14, 'weekly'), 300)
    assert.equal(nutritionStatus(s, shift(start, 8)).cost, 0)
    tick(s, 8)
    assert.equal(totals(s.ledger, true).lost, 180)
  }
})
test('weekly exhaustion does not reduce a daily commitment or check-in, and resets Monday', () => {
  const s = player()
  accept(s, 'read', 'weekly', 0)
  accept(s, 'focus', 'weekly', 1)
  accept(s, 'plan', 'weekly', 2)
  tick(s, 4)
  assert.equal(totals(s.ledger, true).lost, 300)
  assert.equal(room(s, 4, 'weekly'), 0)
  assert.equal(room(s, 4, 'daily'), 30)
  assert.equal(nutritionStatus(s, shift(start, 4)).cost, 10)
  assert.equal(room(s, 7, 'weekly'), 300)
})
test('pre-split defaults migrate once, paid losses remain historical and monthly repeats never change weekly workout price', () => {
  const s = player()
  const p = goal(s)
  const previous = structuredClone(s.ledger)
  delete s.profile.separateCaps
  s.profile.weekCap = 120
  Object.assign(p.terms, { weekCap: 120, loss: 600 })
  tick(s, 8)
  assert.deepEqual(s.ledger.slice(0, previous.length), previous)
  assert.equal(p.terms.weekCap, 300)
  assert.equal(s.profile.weekCap, 300)
  assert.equal(planRisk(p, s.profile, 99, 4), 150)
  assert.equal(s.ledger.at(-1).xp, -150)
  tick(s, 15)
  assert.equal(totals(s.ledger, true).lost, 300)
  s.profile.weekCap = 120
  tick(s, 22)
  assert.equal(totals(s.ledger, true).lost, 420)
})
test('custom limits, mode, balances and workout terms still constrain weekly losses', () => {
  for (const [mode, cap, expected] of [
    ['Balanced', 64, 64],
    ['Balanced', 0, 0],
    ['Hardcore', 300, 300],
    ['Casual', 0, 0],
  ]) {
    const s = player(mode)
    s.profile.weekCap = cap
    s.profile.dayCap = 0
    goal(s)
    tick(s, 8)
    assert.equal(totals(s.ledger, true).lost, expected)
  }
  const s = fresh()
  record(s, at(-1), 'read', shift(start, -1) + '/read', 'award', 45)
  goal(s)
  tick(s, 8)
  assert.equal(totals(s.ledger, true).xp, 0)
})
