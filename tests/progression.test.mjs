import assert from 'node:assert/strict'
import test from 'node:test'
import { fresh, apply, totals, dailyBase, shift, risk, record } from '../src/engine.ts'
import { rules, earned, rates, requirement, missed, progress } from '../src/rules.ts'
import { createDraft, planRisk } from '../src/missions.ts'
const today = '2026-06-01'
const date = (n = 0) => new Date(shift(today, n) + 'T12:00:00')
function oldPlayer(level = 25, within = 50, mode = 'Balanced') {
  const s = fresh()
  Object.assign(s.profile, {
    created: true,
    mode,
    dayCap: rules[mode].dayCap,
    weekCap: rules[mode].weekCap,
  })
  const xp = Array.from({ length: level - 1 }, (_, i) => 120 + 80 * i).reduce(
    (a, b) => a + b,
    within,
  )
  s.ledger = [
    {
      kind: 'award',
      id: 'tx-1',
      xp,
      axp: xp,
      coins: Math.floor(xp / 5),
      skills: { Reading: xp },
      branch: 'knowledge',
      item: 'read',
      source: '2026-05-31/read',
      day: '2026-05-31',
      at: +date(-1),
    },
  ]
  return s
}
const log = (s, item = 'workout') =>
  apply(s, { type: 'log', item, source: today + '/' + item }, date())
const requireItem = (s, item, period = 'daily') =>
  apply(s, { type: 'commit', item, id: item, due: today, required: true, period }, date())
const tick = (s, n = 2) => apply(s, { type: 'tick' }, date(n))
test('new character thresholds, rates, and uncapped growth', () => {
  let xp = 0
  for (let n = 1; n <= 150; n++) {
    const p = progress(xp)
    assert.deepEqual([p.level, p.within, p.need], [n, 0, requirement(n)])
    assert.equal(progress(xp + p.need - 1).level, n)
    if (n > 4) assert.ok(p.need > 120 + (n - 1) * 80)
    if (n > 1) {
      assert.ok(rates(n).earn <= rates(n - 1).earn)
      assert.ok(missed('Hardcore', 'daily', n) >= missed('Hardcore', 'daily', n - 1))
    }
    xp += p.need
  }
  assert.deepEqual(
    [1, 10, 25, 50, 100].map((n) => earned(60, n, 0)),
    [60, 56, 51, 42, 42],
  )
})
test('old progress, saved coins, and XP stay intact through upgrades, level crossing and reversal', () => {
  const s = oldPlayer(25, 2030)
  const before = totals(s.ledger)
  assert.deepEqual(
    [before.character.level, before.character.within, before.character.need],
    [25, 2030, 2040],
  )
  log(s)
  const t = totals(s.ledger)
  assert.equal(t.character.level, 26)
  assert.equal(t.character.within, 3)
  assert.equal(t.character.need, requirement(26))
  assert.equal(t.gross - before.gross, 13)
  assert.equal(t.attrs.physical, 60)
  assert.equal(t.coins - before.coins, 2)
  assert.equal(t.skills['physical/Strength'] + t.skills['physical/Endurance'], 60)
  apply(s, { type: 'undo', id: 'tx-2' }, date())
  assert.deepEqual(totals(s.ledger).character, before.character)
  assert.equal(totals(s.ledger).coins, before.coins)
  assert.equal(dailyBase(s, today), 0)
  log(s)
  assert.deepEqual(totals(JSON.parse(JSON.stringify(s.ledger))), t)
})
test('standard daily play keeps full base value, repeated oversized claims taper until the next day', () => {
  const s = fresh()
  record(s, date(), 'read', 'a', 'award', 50)
  record(s, date(), 'read', 'b', 'award', 10)
  assert.equal(totals(s.ledger).xp, 60)
  record(s, date(), 'read', 'c', 'award', 2500)
  const third = s.ledger.at(-1)
  assert.equal(third.baseXP, 2500)
  assert.ok(third.xp < 60)
  record(s, date(), 'read', 'd', 'award', 2500)
  assert.ok(s.ledger.at(-1).xp < third.xp)
  assert.equal(earned(10, 90, 1e6), 1)
  assert.equal(earned(0, 90, 1e6), 0)
  record(s, date(1), 'read', 'e', 'award', 25)
  assert.equal(s.ledger.at(-1).xp, earned(25, totals(s.ledger.slice(0, -1)).character.level, 0))
})
test('high level losses respect disclosed terms, current mode, caps, rest and expiry exactly once', () => {
  for (const [mode, cost] of [
    ['Balanced', 20],
    ['Hardcore', 40],
    ['Casual', 0],
  ]) {
    const s = oldPlayer(50, 5, mode)
    requireItem(s, 'read')
    assert.equal(risk(s.commitments[0], s.profile, 50), cost)
    tick(s, 1)
    assert.equal(totals(s.ledger).lost, 0)
    tick(s)
    tick(s)
    assert.equal(totals(s.ledger).lost, cost)
    assert.equal(totals(s.ledger).character.level, cost ? 49 : 50)
    assert.equal(totals(s.ledger).coins, s.ledger[0].coins)
  }
  const old = oldPlayer(50)
  requireItem(old, 'read')
  old.commitments[0].loss = 10
  tick(old)
  assert.equal(totals(old.ledger).lost, 10)
  const s = oldPlayer(50)
  requireItem(s, 'read', 'weekly')
  requireItem(s, 'focus')
  tick(s)
  assert.equal(totals(s.ledger).lost, 70)
  const rest = oldPlayer(50)
  requireItem(rest, 'read')
  rest.profile.rests = [{ from: today, to: today }]
  tick(rest)
  assert.equal(totals(rest.ledger).lost, 0)
  assert.throws(() => requireItem(rest, 'workout'))
})
test('recurring daily obligations scale within the agreed ceiling independently of the weekly limit', () => {
  const s = oldPlayer(50, 500)
  s.profile.weekCap = 0
  apply(
    s,
    { type: 'publish', draft: { ...createDraft('Habit', today), title: 'Study', required: true } },
    date(),
  )
  const p = s.plans[0]
  assert.equal(planRisk(p, s.profile, 1), 10)
  assert.equal(planRisk(p, s.profile, 50), 20)
  tick(s, 4)
  assert.equal(totals(s.ledger).lost, 60)
  tick(s, 4)
  assert.equal(totals(s.ledger).lost, 60)
})
