import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, fresh, active, totals, day, shift, skillKey } from '../src/engine.ts'
import {
  blankBook,
  blankSubject,
  statistics,
  validISBN,
  cleanISBN,
  elapsed,
  checkLearning,
  uid,
} from '../src/knowledge/model.ts'
import { createDraft } from '../src/missions.ts'
const now = new Date('2026-12-27T14:00:00')
const today = day(now)
const run = (s, action, at = now) =>
  apply(s, { type: 'learning', action, revision: s.learning.revision }, at)
const valid = (s) => checkLearning(s.learning, new Map(active(s).map((x) => [x.id, x])))
const init = (options = {}) => {
  const s = fresh(),
    b = { ...blankBook(), title: 'Handbook', author: 'Pat Lee', total: 300, ...options }
  run(s, { op: 'book', book: b })
  return [s, b.id]
}
const session = (target, minutes, position = 0) => ({
  op: 'log',
  target,
  id: uid(),
  timed: false,
  seconds: minutes * 60,
  position,
  chapter: 'Intro',
  note: '',
})
const quick = (s, item) => apply(s, { type: 'log', item, source: today + '/' + item }, now)
test('ISBN checksums, cross-format duplicate identity and archive protection', () => {
  assert(validISBN(cleanISBN('0-306-40615-2')))
  assert(validISBN('9780306406157'))
  assert(!validISBN('9780306406158'))
  const [s, id] = init({ isbn: '0306406152' })
  run(s, { op: 'archive', id })
  for (const data of [
    { title: 'Handbook!', author: ' PAT Lee ', format: 'Audiobook' },
    { title: 'Variant', isbn: '9780306406157' },
  ])
    assert.throws(() => run(s, { op: 'book', book: { ...blankBook(), ...data } }))
  assert.throws(() => run(s, session(id, 20)))
  run(s, { op: 'archive', id })
  valid(s)
})
test('partial reading blocks, multiple sessions, linked quest and quick log share one base event', () => {
  const [s, id] = init()
  const d = createDraft('Quest', today, 'knowledge')
  Object.assign(d, { title: 'Reading goal', link: 'read', xp: 10 })
  apply(s, { type: 'publish', draft: d }, now)
  run(s, session(id, 12, 15))
  assert.equal(s.ledger.length, 0)
  const x = session(id, 8, 21)
  run(s, x)
  assert.equal(totals(s.ledger).xp, 35)
  assert.throws(() => quick(s, 'read'))
  assert.throws(() => run(s, x))
  run(s, { op: 'removeSession', id: x.id })
  assert.equal(totals(s.ledger).gross, 0)
  assert.equal(s.learning.books[0].position, 15)
  valid(s)
})
test('quick first, independent detailed time blocks and reversals', () => {
  const [s, id] = init()
  quick(s, 'read')
  const x = session(id, 60, 120)
  run(s, x)
  assert.equal(totals(s.ledger).xp, 72)
  assert.equal(totals(s.ledger).coins, 14)
  valid(s)
  run(s, { op: 'removeSession', id: x.id })
  assert.equal(totals(s.ledger).xp, 25)
  valid(s)
})
test('once per book across edits, reopening, rating, undo and legitimate correction', () => {
  const [s, id] = init()
  assert.throws(() => run(s, { op: 'finish', id }))
  assert.throws(() => quick(s, 'book'))
  run(s, session(id, 20, 290))
  run(s, { op: 'finish', id })
  const original = s.learning.books[0]
  assert.equal(original.position, 300)
  assert.throws(() => run(s, { op: 'finish', id }))
  assert.equal(totals(s.ledger).xp, 99)
  assert.throws(() => run(s, { op: 'book', book: { ...original, title: 'Another' } }))
  run(s, { op: 'book', book: { ...original, rating: 4, shelf: 'Currently Reading' } })
  run(s, { op: 'finish', id })
  assert.equal(totals(s.ledger).coins, 19)
  apply(s, { type: 'undo', id: original.finished.tx }, now)
  assert.equal(s.learning.books[0].position, 290)
  assert.equal(totals(s.ledger).xp, 25)
  run(s, { op: 'finish', id })
  assert.equal(totals(s.ledger).gross, 99)
  valid(s)
})
test('prior completion, challenge year and audiobook minutes do not inflate pages or XP', () => {
  const [s, id] = init({ format: 'Audiobook' })
  const b = { ...blankBook(), title: 'Past' }
  run(s, { op: 'book', book: b, past: '2025-01-01' })
  run(s, { op: 'challenge', goal: 15, year: 2026 })
  run(s, session(id, 20, 35))
  run(s, { op: 'finish', id })
  assert.equal(totals(s.ledger).xp, 99)
  const r = statistics(s.learning, '2026-01-01', today)
  assert.equal(r.pages, 0)
  assert.equal(r.books.length, 1)
  assert.equal(r.read, 1200)
  assert.equal(statistics(s.learning, '', today).books.length, 2)
  valid(s)
})
test('timer pause and resume after serialization, stale tab and repeated finish rejected', () => {
  const [s, id] = init()
  const at = (m) => new Date(+now + m * 60000)
  run(s, { op: 'start', target: id })
  assert.throws(() => run(s, { op: 'start', target: id }))
  assert.throws(() => run(s, session(id, 1)))
  run(s, { op: 'pause' }, at(12))
  const copy = structuredClone(s)
  assert.equal(elapsed(copy.learning.timer, +at(30)), 720)
  run(copy, { op: 'resume' }, at(30))
  assert.throws(() =>
    apply(copy, { type: 'learning', revision: 1, action: { op: 'discard' } }, at(31)),
  )
  const c = { ...session(id, 0, 40), timed: true }
  run(copy, c, at(38))
  assert.equal(copy.learning.sessions[0].seconds, 1200)
  assert.throws(() => run(copy, c, at(38)))
  valid(copy)
})
test('custom subject routes XP to chosen Knowledge skill and remains penalty free', () => {
  const s = fresh(),
    subject = { ...blankSubject(), name: 'Astronomy', skill: 'Science', due: today }
  run(s, { op: 'subject', subject })
  run(s, session(subject.id, 10))
  apply(s, { type: 'tick' }, new Date('2027-01-20T10:00:00'))
  const t = totals(s.ledger)
  assert.equal(t.skills[skillKey('knowledge', 'Science')], 20)
  assert.equal(t.attrs.knowledge, 20)
  assert.equal(active(s)[0].subject, subject.id)
  assert.equal(t.xp, 20)
  assert.equal(t.lost, 0)
  valid(s)
})
test('recall scheduling, missed questions stay due, correct questions advance without farming', () => {
  const s = fresh(),
    x = { ...blankSubject(), name: 'French' }
  run(s, { op: 'subject', subject: x })
  const card = { id: uid(), subject: x.id, front: 'Why?', back: 'Pourquoi?', due: today, box: 0 }
  run(s, { op: 'cards', cards: [card] })
  for (const known of [false, true]) run(s, { op: 'review', id: card.id, known })
  assert.equal(s.learning.cards[0].due, shift(today, 1))
  assert.throws(() => run(s, { op: 'review', id: card.id, known: true }))
  assert.equal(s.ledger.length, 0)
  assert.equal(statistics(s.learning, today, today).known, 1)
  run(s, { op: 'removeCard', id: card.id })
  assert.equal(s.learning.reviews.length, 2)
  valid(s)
})
test('invalid session time, cover format, out-of-range progress and missing completion award rejected', () => {
  const [s, id] = init()
  assert.throws(() => run(s, session(id, 20, 301)))
  assert.throws(() => run(s, session(id, 0)))
  assert.throws(() => run(s, session(id, 1441)))
  assert.throws(() =>
    run(s, { op: 'book', book: { ...s.learning.books[0], cover: 'javascript:alert(1)' } }),
  )
  run(s, session(id, 20))
  run(s, { op: 'finish', id })
  s.learning.books[0].finished.tx = 'tx-0'
  assert.throws(() => valid(s))
})
test('deleting an unstarted volume removes its notes and protects books with history', () => {
  const [s, id] = init()
  run(s, {
    op: 'note',
    note: { id: uid(), book: id, kind: 'Highlight', body: 'Passage', date: today, location: 'I' },
  })
  run(s, { op: 'deleteBook', id })
  assert.equal(s.learning.books.length, 0)
  assert.equal(s.learning.notes.length, 0)
  const [other, target] = init()
  run(other, session(target, 10))
  assert.throws(() => run(other, { op: 'deleteBook', id: target }))
  valid(other)
})
