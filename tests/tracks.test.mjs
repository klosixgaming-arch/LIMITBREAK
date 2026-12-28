import assert from 'node:assert/strict'
import test from 'node:test'
import { fresh, totals, record, track, subjectTrack, apply, day, shift } from '../src/engine.ts'
import { branches, progress, requirement, earned, priorPace } from '../src/rules.ts'
import { blankSubject, uid } from '../src/knowledge/model.ts'
const date = new Date('2026-06-01T12:00:00'),
  today = day(date)
const log = (s, item) => apply(s, { type: 'log', item, source: today + '/' + item }, date)
const old = (n, type) =>
  Array.from({ length: n - 1 }, (_, i) => requirement(i + 1, type, Infinity, priorPace)).reduce(
    (n, v) => n + v,
    0,
  )
function seed(s, branch, skill, xp, curve) {
  const d = shift(today, -s.ledger.length - 1)
  s.ledger.push({
    id: 'tx-' + (s.ledger.length + 1),
    kind: 'award',
    item: 'study',
    day: d,
    at: +new Date(d + 'T10:00:00'),
    source: d + '/study',
    branch,
    skills: { [skill]: xp },
    axp: xp,
    xp,
    coins: Math.floor(xp / 5),
    curve,
    ...(curve === 2 ? { baseXP: xp, earnRate: 100 } : {}),
  })
}
test('all seven attributes and every skill use their own level, with distinct requirements and rates', () => {
  for (const [b, names] of Object.entries(branches)) {
    const s = fresh()
    seed(s, b, names[0], old(80, 'skill') + 4)
    const t = totals(s.ledger)
    const high = track(t, b, names[0])
    assert.deepEqual([high.level, high.earn, high.within], [80, 84, 4])
    assert.equal(track(t, b, names[1]).earn, 100)
    assert.equal(track(t, b, names[1]).level, 1)
    assert.ok(track(t, b).earn < 100)
    for (const name of names) assert.equal(track(t, b, name).level, name === names[0] ? 80 : 1)
  }
  for (const type of ['attribute', 'skill']) {
    let xp = 0
    for (let n = 1; n < 100; n++) {
      const cost = requirement(n, type)
      assert.equal(progress(xp, type).level, n)
      assert.equal(progress(xp + cost - 1, type).level, n)
      if (n > 1) assert.ok(cost > requirement(n - 1, type))
      xp += cost
    }
    assert.equal(progress(xp, type).level, 100)
    assert.equal(progress(xp + 10000, type).max, true)
  }
  assert.deepEqual([earned(100, 80, 0, 'attribute'), earned(100, 80, 0, 'skill')], [76, 84])
})
test('mixed old and v2 entries retain current bars and advance at new prices after crossing', () => {
  const s = fresh()
  seed(s, 'knowledge', 'Reading', old(25, 'skill') - 10)
  seed(s, 'knowledge', 'Memory', old(25, 'attribute') - old(25, 'skill') + 2, 2)
  const before = totals(s.ledger)
  assert.equal(track(before, 'knowledge').need, requirement(24, 'attribute', Infinity, priorPace))
  assert.equal(
    track(before, 'knowledge', 'Reading').need,
    requirement(24, 'skill', Infinity, priorPace),
  )
  log(s, 'read')
  const t = totals(s.ledger, true)
  assert.equal(track(t, 'knowledge').need, 144)
  assert.equal(track(t, 'knowledge', 'Reading').need, 143)
  apply(s, { type: 'undo', id: 'tx-3' }, date)
  for (const skill of [undefined, 'Reading'])
    assert.deepEqual(
      track(totals(s.ledger, true), 'knowledge', skill),
      track(before, 'knowledge', skill),
    )
})
test('a workout splits once before applying local rates and only character XP mints coins', () => {
  const s = fresh()
  seed(s, 'physical', 'Strength', old(80, 'skill') + 10)
  seed(s, 'career', 'Animation', 125000)
  log(s, 'workout')
  const e = s.ledger.at(-1)
  assert.deepEqual(e.skills, { Strength: 25, Endurance: 30 })
  assert.equal(e.xp, 11)
  assert.equal(e.coins, 2)
  assert.equal(e.axp, 51)
  const copy = structuredClone(s)
  copy.ledger.at(-1).skills.Strength += 1
  assert.throws(() => totals(copy.ledger, true))
  apply(s, { type: 'undo', id: e.id }, date)
  assert.deepEqual(totals(s.ledger, true).skills, {
    'physical/Strength': old(80, 'skill') + 10,
    'physical/Endurance': 0,
    'career/Animation': 125000,
  })
})
test('eligible misses follow local levels without exceeding the approved character risk', () => {
  const s = fresh()
  seed(s, 'career', 'Animation', 160000)
  seed(s, 'knowledge', 'Reading', old(20, 'skill') + 2)
  apply(
    s,
    { type: 'commit', item: 'read', id: 'q', due: today, period: 'daily', required: true },
    date,
  )
  const later = new Date('2026-06-04T12:00:00')
  apply(s, { type: 'tick' }, later)
  apply(s, { type: 'tick' }, later)
  const e = s.ledger.at(-1)
  assert.deepEqual([e.xp, e.axp, e.skills.Reading], [-20, -11, -12])
  assert.equal(track(totals(s.ledger), 'knowledge', 'Reading').level, 19)
  assert.equal(s.ledger.length, 3)
})
test('custom study subjects have independent awards apart from their parent skill, including repeat sessions and undo', () => {
  const s = fresh()
  seed(s, 'knowledge', 'Science', old(80, 'skill') + 4)
  const subject = { ...blankSubject(), name: 'Astronomy', skill: 'Science' }
  const run = (action) =>
    apply(s, { type: 'learning', revision: s.learning.revision, action }, date)
  run({ op: 'subject', subject })
  run({
    op: 'log',
    target: subject.id,
    id: uid(),
    timed: false,
    seconds: 1200,
    position: 0,
    chapter: '',
    note: '',
  })
  assert.equal(s.ledger.length, 3)
  for (const e of s.ledger.slice(1)) {
    assert.deepEqual(e.skills, { Science: 17 })
    assert.equal(e.subjectXP, 20)
  }
  assert.equal(subjectTrack(totals(s.ledger, true), subject.id).within, 40)
  apply(s, { type: 'undo', id: 'tx-2' }, date)
  assert.equal(subjectTrack(totals(s.ledger, true), subject.id).within, 20)
})
