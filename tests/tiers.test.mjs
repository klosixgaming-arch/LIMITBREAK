import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply, fresh, record, totals, priorMisses } from '../src/engine.ts'
import { createDraft, monthlyConsistency, planRisk, validatePlan } from '../src/missions.ts'
import { tiers, tierLoss } from '../src/rules.ts'
const start = '2028-01-29'
const time = (d) => new Date(d + 'T12:00:00')
function setup(mode = 'Balanced') {
  const s = fresh()
  Object.assign(s.profile, { mode, grace: 24, dayCap: 500, weekCap: 2000 })
  record(s, time(start), 'read', start + '/read', 'award', 500)
  // Exercise high-cost commitments on a pre-v5 balance.
  Object.assign(s.ledger[0],{curve:4,xp:500,coins:100})
  return s
}
function publish(s, changes = {}) {
  const draft = {
    ...createDraft('Habit', start, 'knowledge'),
    tier: 'Standard',
    title: 'Study geography',
    required: true,
    ...changes,
  }
  apply(s, { type: 'publish', draft }, time(start))
  return s.plans.at(-1)
}
const tick = (s, d) => apply(s, { type: 'tick' }, time(d))
test('tier pricing, exact-once deductions, proportional track deductions and no coin loss', () => {
  for (const mode of ['Balanced', 'Hardcore', 'Casual']) {
    for (const [i, tier] of tiers.entries()) {
      const s = setup(mode)
      const before = totals(s.ledger, true)
      const plan = publish(s, { tier })
      const loss = [5, 15, 30, 75, 150][i] * (mode === 'Casual' ? 0 : mode === 'Balanced' ? 1 : 2)
      assert.equal(planRisk(plan, s.profile, before.character.level), loss)
      tick(s, '2028-01-30')
      assert.equal(s.ledger.length, 1)
      tick(s, '2028-01-31')
      tick(s, '2028-01-31')
      const after = totals(s.ledger, true)
      assert.deepEqual(
        [
          before.xp - after.xp,
          before.attrs.knowledge - after.attrs.knowledge,
          before.skills['knowledge/Reading'] - after.skills['knowledge/Reading'],
          before.coins - after.coins,
        ],
        [loss, Math.round(loss / 2), Math.round(loss / 4), 0],
      )
      assert.equal(s.ledger.length, 2)
      assert.equal(after.lost, loss)
      if (loss) assert.equal(s.ledger[1].tier, tier)
    }
  }
  assert.equal(tierLoss('Balanced', 'Critical', 50, 9), 600)
  assert.equal(tierLoss('Hardcore', 'Critical', 50, 20), 1200)
})
test('repeat escalation by due month, even when grace crosses months and device is offline', () => {
  const s = setup()
  const p = publish(s, { tier: 'Minor' })
  tick(s, '2028-02-08')
  const rows = s.ledger.slice(1)
  assert.deepEqual(
    rows.map((e) => e.missNumber),
    [1, 2, 3, 1, 2, 3, 4, 5, 6],
  )
  assert.deepEqual(
    rows.map((e) => -e.xp),
    [5, 6, 8, 5, 6, 8, 9, 10, 10],
  )
  assert.deepEqual(monthlyConsistency(p, start), { completed: 0, missed: 3 })
  assert.deepEqual(monthlyConsistency(p, '2028-02-08'), { completed: 0, missed: 6 })
  assert.equal(priorMisses(rows, start, { planId: 'different' }), 0)
  assert.equal(totals(s.ledger, true).gross, 500)
})
test('monthly checklists respect short first months, leap day, end dates, completed history and rest', () => {
  const s = setup()
  const p = publish(s, { rhythm: 'Monthly', end: '2028-03-12' })
  apply(s, { type: 'finish', id: p.id, revision: p.revision, key: start }, time(start))
  s.profile.rests = [{ from: '2028-02-29', to: '2028-02-29' }]
  tick(s, '2028-04-10')
  assert.deepEqual(
    p.runs.map((r) => [r.key, r.due, r.result]),
    [
      [start, '2028-01-31', 'Completed'],
      ['2028-02-01', '2028-02-29', 'Rest'],
      ['2028-03-01', '2028-03-12', 'Missed'],
    ],
  )
  validatePlan(JSON.parse(JSON.stringify(p)))
  assert.deepEqual(monthlyConsistency(p, start), { completed: 1, missed: 0 })
  assert.deepEqual(monthlyConsistency(p, '2028-02-10'), { completed: 0, missed: 0 })
  assert.equal(totals(s.ledger, true).lost, 15)
})
test('quick commitments share original caps, lower limits, protections, and split only the paid loss', () => {
  const s = setup()
  s.profile.dayCap = 30
  const commit = (item, tier = 'Critical') =>
    apply(
      s,
      { type: 'commit', item, period: 'daily', id: item, tier, required: true, due: '2028-01-30' },
      time(start),
    )
  for (const item of ['family', 'workout', 'journal']) assert.throws(() => commit(item))
  assert.throws(() => commit('read', 'Unknown'))
  commit('read')
  s.profile.dayCap = 500
  tick(s, '2028-02-01')
  assert.deepEqual([s.ledger[1].xp, s.ledger[1].axp, s.ledger[1].skills.Reading], [-30, -15, -8])
  assert.equal(totals(s.ledger, true).lost, 30)
  const v = setup()
  publish(v, { tier: 'Critical' })
  v.profile.dayCap = 7
  tick(v, '2028-02-01')
  assert.equal(totals(v.ledger, true).lost, 14)
  assert.equal(v.ledger.at(-1).xp, -7)
})
test('optional and protected quests stay safe at Critical importance and invalid tiers fail', () => {
  const s = setup()
  assert.throws(() => publish(s, { tier: 'Unknown' }))
  for (const title of ['Family time', 'Gym workout', 'Recovery', 'Sleep'])
    assert.throws(() => publish(s, { tier: 'Critical', title }))
  publish(s, { tier: 'Critical', required: false })
  tick(s, '2028-02-02')
  assert.equal(totals(s.ledger, true).lost, 0)
})
