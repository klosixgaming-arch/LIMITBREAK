import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, totals, fresh, day } from '../src/engine.ts'
import { newLog, memoriesFor, checkRealm } from '../src/realm/model.ts'
import { createDraft } from '../src/missions.ts'
const now = new Date('2026-12-26T11:00:00')
const date = day(now)
const entry = (kind, title, patch = {}) => ({ ...newLog(kind, date), title, ...patch })
function action(s, action) {
  apply(s, { type: 'realm', revision: s.realm.revision, action }, now)
  checkRealm(s)
}
const save = (s, value, credit = false, options = {}) =>
  action(s, { op: 'entry', value, credit, ...options })
test('Family time has one identical award with zero, one or many participants, even after more memories', () => {
  for (const count of [0, 1, 2, 8, 40]) {
    const s = fresh()
    const newMembers = Array.from({ length: count }, (_, i) => entry('Profile', 'Guest ' + i))
    const memory = entry('Memory', 'Group day', { participants: newMembers.map((p) => p.id) })
    save(s, memory, true, { newMembers })
    save(s, entry('Memory', 'Second event', { participants: memory.participants }), true)
    const t = totals(s.ledger, true)
    assert.deepEqual(
      [s.ledger.length, t.xp, t.coins, t.attrs.family, t.skills['family/Family time']],
      [1, 15, 3, 15, 15],
    )
    assert.ok(!JSON.stringify(s.ledger).includes('Guest'))
    for (const p of newMembers) assert.equal(memoriesFor(s.realm.logs, p.id).length, 2)
  }
})
test('Cross-circle links survive conversion, rename and restore. Removing a person preserves shared history and XP', () => {
  const s = fresh(),
    a = entry('Profile', 'A', { circle: 'Marriage' }),
    b = entry('Profile', 'B', { circle: 'Fatherhood' })
  const plan = entry('Bucket list', 'Trail', { participants: [a.id, b.id] })
  save(s, plan, false, { newMembers: [a, b] })
  assert.equal(memoriesFor(s.realm.logs, b.id).length, 0)
  save(s, { ...plan, kind: 'Memory' }, true)
  save(s, { ...a, title: 'C' })
  const clone = JSON.parse(JSON.stringify(s))
  checkRealm(clone)
  assert.equal(memoriesFor(clone.realm.logs, a.id)[0].title, 'Trail')
  action(clone, { op: 'remove', id: a.id })
  assert.deepEqual(memoriesFor(clone.realm.logs, b.id)[0].participants, [b.id])
  assert.equal(totals(clone.ledger, true).xp, 15)
  action(clone, { op: 'remove', id: plan.id })
  assert.equal(memoriesFor(clone.realm.logs, b.id).length, 0)
  assert.equal(totals(clone.ledger, true).xp, 0)
})
test('Old memory can be tagged without retroactive credit. Invalid links fail on write and restore', () => {
  const s = fresh(),
    a = entry('Profile', 'A'),
    mem = entry('Memory', 'A walk')
  save(s, mem)
  save(s, a)
  save(s, { ...mem, participants: [a.id] })
  assert.equal(totals(s.ledger, true).xp, 0)
  for (const bad of [[mem.id], ['missing'], [a.id, a.id], false, 'string', null]) {
    assert.throws(() => save(s, { ...mem, participants: bad }))
    const clone = structuredClone(s)
    clone.realm.logs[0].participants = bad
    assert.throws(() => checkRealm(clone))
  }
  assert.throws(() =>
    save(s, entry('Journal', 'Personal', { notes: 'Note', participants: [a.id] })),
  )
})
test('A family memory can satisfy a linked quest once and undo restores the quest', () => {
  const s = fresh()
  const draft = {
    ...createDraft('Quest', date, 'family'),
    title: 'Park day',
    skill: 'Family time',
    required: false,
    link: 'family',
    xp: 0,
  }
  apply(s, { type: 'publish', draft }, now)
  const p = s.plans[0]
  const target = { id: p.id, key: p.runs[0].key, revision: p.revision }
  const person = entry('Profile', 'Friend')
  const m = entry('Memory', 'Park', { participants: [person.id] })
  save(s, m, true, { target, newMembers: [person] })
  assert.equal(p.runs[0].result, 'Completed')
  assert.equal(totals(s.ledger, true).xp, 15)
  action(s, { op: 'remove', id: m.id })
  assert.equal(p.runs[0].result, 'Open')
  assert.equal(totals(s.ledger, true).xp, 0)
})
