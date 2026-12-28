import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply, day, fresh, totals, shift } from '../src/engine.ts'
import {
  weeklyDraft,
  createDraft,
  percentage,
  validatePlan,
  canRequire,
  expires,
} from '../src/missions.ts'
const start = '2028-03-08'
const at = (i) => new Date(shift(start, i) + 'T12:00:00')
const run = (s, c, i = 0) => apply(s, c, at(i))
const tick = (s, i) => run(s, { type: 'tick' }, i)
const quick = (s, i) => run(s, { type: 'log', item: 'workout', source: day(at(i)) + '/workout' }, i)
const setup = (mode = 'Balanced') => {
  const s = fresh()
  s.profile.mode = mode
  s.profile.grace = 0
  run(s, { type: 'publish', draft: weeklyDraft(start) })
  return s
}
test('only the constrained weekly goal can be required and only one can be active', () => {
  const s = setup(),
    p = s.plans[0]
  assert.equal(p.terms.grace, 24)
  assert.equal(
    canRequire({ ...createDraft('Habit', start, 'physical'), title: 'Training', required: true }),
    false,
  )
  for (const change of [
    { xp: 100 },
    { title: 'Run daily' },
    { rhythm: 'Daily' },
    { tier: 'Major' },
    { link: 'workout' },
    { skill: 'Nutrition habits' },
  ])
    assert.equal(canRequire({ ...p, ...change }), false)
  assert.throws(() => run(s, { type: 'publish', draft: weeklyDraft(start) }))
  for (const type of ['finish', 'check', 'defer'])
    assert.throws(() =>
      run(s, { type, id: p.id, revision: p.revision, key: start, due: shift(start, 10) }),
    )
  assert.throws(() =>
    run(s, {
      type: 'commit',
      item: 'workout',
      tier: 'Critical',
      required: true,
      due: start,
      period: 'daily',
      id: 'bad',
    }),
  )
})
test('3 distinct days auto-complete without extra XP. Undo and re-log update the week', () => {
  const s = setup(),
    p = s.plans[0],
    r = p.runs[0]
  for (const [i, n] of [
    [0, 33],
    [3, 67],
    [6, 100],
  ]) {
    quick(s, i)
    assert.equal(percentage(p, r), n)
  }
  assert.equal(r.result, 'Completed')
  assert.equal(totals(s.ledger, true).xp, 45)
  assert.equal(s.ledger.length, 3)
  run(s, { type: 'undo', id: 'tx-3' }, 6)
  assert.equal(r.result, 'Open')
  assert.equal(percentage(p, r), 67)
  quick(s, 6)
  tick(s, 8)
  assert.equal(totals(s.ledger, true).lost, 0)
  assert.equal(p.runs.length, 2)
  assert.deepEqual(p.runs[1].checks, [])
  validatePlan(structuredClone(p))
})
test('one Critical charge after grace, new-week workout stays separate, no replay', () => {
  const s = setup(),
    p = s.plans[0]
  for(let n=-9;n<0;n++)run(s,{type:'log',item:'journal',source:day(at(n))+'/journal'},n)
  quick(s, 1)
  quick(s, 5)
  quick(s, 7)
  assert.equal(p.runs[0].checks.length, 2)
  assert.equal(p.runs[1].checks.length, 1)
  const when = expires(p, p.runs[0])
  apply(s, { type: 'tick' }, new Date(when - 1))
  assert.equal(totals(s.ledger).lost, 0)
  apply(s, { type: 'tick' }, new Date(when))
  tick(s, 10)
  const losses = s.ledger.filter((e) => e.kind === 'penalty')
  assert.equal(losses.length, 1)
  assert.deepEqual(
    [losses[0].tier, losses[0].xp, losses[0].axp, losses[0].skills.Strength],
    ['Critical', -150, -75, -38],
  )
  assert.equal(totals(s.ledger, true).xp, 30)
})
test('midweek recovery, grace-time exemption, pause, Casual and a scheduled rest all protect XP', () => {
  for (const kind of ['rest', 'excuse', 'pause', 'Casual', 'grace']) {
    const s = setup(kind === 'Casual' ? 'Casual' : 'Balanced'),
      p = s.plans[0]
    quick(s, 1)
    const cmd = { id: p.id, key: start, revision: p.revision }
    if (kind === 'rest' || kind === 'grace') {
      const d = shift(start, kind === 'rest' ? 3 : 8)
      s.profile.rests = [{ from: d, to: d }]
    }
    if (kind === 'excuse') {
      tick(s, 7)
      run(s, { ...cmd, type: 'defer', revision: p.revision }, 7)
    }
    if (kind === 'pause') run(s, { ...cmd, type: 'status', status: 'Paused' }, 2)
    tick(s, 9)
    assert.equal(totals(s.ledger, true).lost, 0)
    assert.equal(s.ledger.filter((e) => e.kind === 'penalty').length, 0)
  }
})
test('the start day counts existing workouts, two same-day imports count once', () => {
  const s = fresh()
  quick(s, 0)
  run(s, { type: 'publish', draft: weeklyDraft(start) })
  const w = (i, h) => ({
    uuid: i + '-' + h,
    started: +at(i) + h * 3600000 - 60000,
    ended: +at(i) + h * 3600000,
    seconds: 60,
  })
  run(
    s,
    {
      type: 'training',
      action: { op: 'import', value: { workouts: [w(2, 1), w(2, 4)], days: [] } },
    },
    3,
  )
  assert.deepEqual(s.plans[0].runs[0].checks, [start, shift(start, 2)])
  quick(s, 4)
  assert.equal(s.plans[0].runs[0].result, 'Completed')
})
