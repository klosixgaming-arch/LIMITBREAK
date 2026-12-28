import test from 'node:test'
import assert from 'node:assert/strict'
import { benchmarks } from '../scripts/track-pace.mjs'
import { fresh, apply, totals, track, shift } from '../src/engine.ts'
import {
  branches,
  keys,
  earned,
  progress,
  priorPace,
  rates,
  referenceXP,
  trackBase,
  catalog,
  practice,
} from '../src/rules.ts'

test('all seven attributes, all skills and custom subjects meet the three-day targets', () => {
  const rows = benchmarks()
  assert.equal(rows.length, keys.length + Object.values(branches).flat().length + 1)
  for (const b of keys) {
    const actions = [...catalog, ...practice].filter((a) => a.branch === b).map(a=>({...a,xp:trackBase(a.id,a.xp)}))
    assert.ok(actions.some((a) => a.xp === referenceXP(b)))
    for (const name of branches[b])
      assert.ok(
        actions.some(
          (a) => a.skills.includes(name) && (name==='Hygiene'?a.xp*10:a.xp / a.skills.length) === referenceXP(b, name),
        ),
        b + '/' + name,
      )
  }
  for (const row of rows) {
    const [low, high] = row.name.includes('/') ? [5, 7] : [8, 10]
    assert.ok(row.years >= low && row.years <= high, JSON.stringify(row))
  }
})
test('Monday, Wednesday, Friday workouts progress through 100 without inactivity losses in Hardcore', () => {
  const s = fresh()
  s.profile.mode = 'Hardcore'
  const start = '2026-01-05'
  for (let i = 0; i < 1373; i++) {
    const date = shift(start, 7 * Math.floor(i / 3) + 2 * (i % 3))
    apply(
      s,
      { type: 'log', item: 'workout', source: date + '/workout' },
      new Date(date + 'T12:00:00'),
    )
    if ([986, 987, 1371, 1372].includes(i)) {
      const t = totals(s.ledger)
      if (i >= 1371) assert.equal(track(t, 'physical').level, i === 1372 ? 100 : 99)
      assert.equal(track(t, 'physical', 'Strength').level, i >= 987 ? 100 : 99)
      assert.equal(track(t, 'physical', 'Endurance').level, i >= 987 ? 100 : 99)
    }
  }
  apply(s, { type: 'tick' }, new Date('2040-01-01T12:00:00'))
  const t = totals(s.ledger, true)
  assert.equal(t.lost, 0)
  assert.equal(s.ledger.length, 1373)
  assert.equal(track(t, 'physical').level, 100)
  assert.equal(track(t, 'physical', 'Strength').level, 100)
})
test('a v3 history keeps all three bars, validates old prices, then crosses to v5 and can undo', () => {
  const s = fresh()
  let xp = 0,
    physical = 0,
    strength = 0
  for (let i = 0; i < 140; i++) {
    const d = shift('2025-03-03', i)
    const level = progress(xp,'character',1,priorPace).level
    const gain = earned(60, level, 0)
    const axp = earned(60, progress(physical, 'attribute', 1, priorPace).level, 0, 'attribute')
    const share = earned(30, progress(strength, 'skill', 1, priorPace).level, 0, 'skill')
    s.ledger.push({
      id: 'tx-' + (i + 1),
      kind: 'award',
      source: d + '/workout',
      item: 'workout',
      day: d,
      at: +new Date(d + 'T12:00:00'),
      curve: 3,
      baseXP: 60,
      earnRate: rates(level).earn,
      xp: gain,
      coins: Math.floor(gain / 5),
      branch: 'physical',
      axp,
      skills: { Strength: share, Endurance: share },
    })
    physical += axp
    strength += share
    xp += gain
  }
  const before = totals(s.ledger, true)
  const state = (t) => [
    t.character,
    track(t, 'physical'),
    track(t, 'physical', 'Strength'),
    t.coins,
  ]
  assert.equal(
    track(before, 'physical').within,
    progress(physical, 'attribute', 1, priorPace).within,
  )
  assert.equal(
    track(before, 'physical', 'Strength').need,
    progress(strength, 'skill', 1, priorPace).need,
  )
  const date = '2026-06-01'
  apply(
    s,
    { type: 'log', item: 'workout', source: date + '/workout' },
    new Date(date + 'T10:00:00'),
  )
  assert.equal(s.ledger.at(-1).curve, 5)
  totals(s.ledger, true)
  apply(s, { type: 'undo', id: s.ledger.at(-1).id }, new Date(date + 'T10:01:00'))
  assert.deepEqual(state(totals(JSON.parse(JSON.stringify(s.ledger)), true)), state(before))
})
