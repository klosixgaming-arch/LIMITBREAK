import test from 'node:test'
import assert from 'node:assert/strict'
import { retain } from '../src/checkpoints.ts'
const point = (day, n = 0) => ({
  date: '2026-10-' + String(day).padStart(2, '0'),
  at: day * 100 + n,
  id: day + '/' + n,
})
test('The last two saves and the latest point per earlier active day survive rotation', () => {
  let history = []
  for (const d of [1, 3, 4, 9, 17, 25]) {
    for (let n = 0; n < 20; n++) history = retain(history, point(d, n))
  }
  assert.deepEqual(
    history.map((x) => x.id),
    ['25/19', '25/18', '17/19', '9/19', '4/19'],
  )
  assert.deepEqual(
    retain(history, point(26)).map((x) => x.id),
    ['26/0', '25/19', '17/19', '9/19'],
  )
})
test('Refreshing the same revision or shifting the clock never creates an unbounded recovery history', () => {
  let history = [point(15)]
  for (let i = 0; i < 40; i++) history = retain(history, point(15))
  assert.equal(history.length, 1)
  for (let i = 1; i < 500; i++) {
    history = retain(history, point(1 + ((i * 7) % 21), i))
    assert(history.length <= 5)
    assert.equal(new Set(history.map((x) => x.id)).size, history.length)
  }
})
