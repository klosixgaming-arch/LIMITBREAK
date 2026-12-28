import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply, fresh, record, nutritionStatus } from '../src/engine.ts'
import { foodDay, summary } from '../src/food.ts'
import { checkRealm } from '../src/realm/model.ts'
const date = '2026-07-04',
  now = new Date(date + 'T15:40:00')
const entry = {
  id: 'a',
  name: 'Oats',
  meal: 'Breakfast',
  time: '08:30',
  kind: 'Food',
  date,
  servings: 1.5,
  portion: '1 bowl',
  kcal: 215,
  protein: 7.1,
  carbs: 27,
  fat: 0,
  notes: '',
}
const run = (s, action, revision = s.realm.revision) =>
  apply(s, { type: 'realm', revision, action }, now)
const save = (s, value) => run(s, { op: 'food', value })
test('Amounts scale by servings. Unknown, zero and partial values remain distinct', () => {
  const list = [
    entry,
    {
      ...entry,
      id: 'b',
      kind: 'Drink',
      name: 'Tea',
      time: '08:00',
      kcal: 0,
      protein: undefined,
      carbs: undefined,
      fat: 0,
    },
    { ...entry, id: 'c', date: '2026-07-03' },
  ]
  const meals = foodDay(list, date)
  assert.deepEqual(
    meals.map((x) => x.name),
    ['Tea', 'Oats'],
  )
  assert.deepEqual(
    summary(meals).map((x) => [x.count, x.value]),
    [
      [2, 322.5],
      [1, 10.65],
      [1, 40.5],
      [2, 0],
    ],
  )
  assert.ok(summary([]).every((x) => x.value === undefined))
})
test('Old saves, adding, moving, stale edits, restoring and deleting keep XP and check-ins separate', () => {
  const s = fresh()
  checkRealm(s)
  record(s, now, 'read', date + '/read', 'award', 25)
  const before = structuredClone(s.ledger)
  save(s, entry)
  assert.deepEqual(s.ledger, before)
  assert.equal(nutritionStatus(s, date).current, undefined)
  apply(
    s,
    { type: 'nutrition', choice: 'Drink', physicalCost: 0, skillCost: 0, cost: 10, day: date },
    now,
  )
  const after = structuredClone(s.ledger)
  save(s, { ...entry, servings: 2, date: '2026-07-03' })
  assert.throws(() => run(s, { op: 'food', value: entry }, 1))
  checkRealm(JSON.parse(JSON.stringify(s)))
  assert.equal(s.realm.foods.length, 1)
  assert.equal(foodDay(s.realm.foods, date).length, 0)
  run(s, { op: 'removeFood', id: 'a' })
  assert.throws(() => run(s, { op: 'removeFood', id: 'a' }))
  assert.deepEqual(s.realm.foods, [])
  assert.deepEqual(s.ledger, after)
})
test('Invalid food data rejected during entry and restore', () => {
  const s = fresh()
  for (const bad of [
    { servings: 0 },
    { servings: NaN },
    { protein: -1 },
    { kcal: Infinity },
    { fat: null },
    { name: ' ' },
    { date: '2026-02-31' },
    { time: '24:02' },
    { meal: 'x' },
    { kind: 'y' },
    { notes: 'x'.repeat(501) },
  ]) {
    const x = { ...entry, ...bad }
    assert.throws(() => save(s, x))
    assert.throws(() => checkRealm({ ...s, realm: { ...s.realm, foods: [x] } }))
  }
  assert.throws(() => save(s, { ...entry, date: '2026-07-05' }))
  assert.throws(() => checkRealm({ ...s, realm: { ...s.realm, foods: [entry, entry] } }))
  assert.equal(s.realm.revision, 0)
})
