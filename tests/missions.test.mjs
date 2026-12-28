import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, apply, totals, active, shift, day } from '../src/engine.ts'
import {
  createDraft,
  newTask,
  validateDraft,
  validatePlan,
  currentRun,
  percentage,
  nextTask,
  planStreak,
  planRisk,
  canRequire,
  scheduled,
  categories,
} from '../src/missions.ts'
import { fromOutline, manualOutline } from '../src/builder.ts'
const start = '2026-03-02'
const clock = (n = 0) => new Date(shift(start, n) + 'T12:00:00')
const tick = (s, n) => apply(s, { type: 'tick' }, clock(n))
const log = (s, item, n = 0) =>
  apply(s, { type: 'log', item, source: shift(start, n) + '/' + item }, clock(n))
const make = (kind = 'Quest', patch = {}) => ({
  ...createDraft(kind, start),
  title: 'Build momentum',
  ...patch,
})
function accept(s, d) {
  apply(s, { type: 'publish', draft: d }, clock())
  return s.plans.at(-1)
}
function command(s, p, type, patch = {}, n = 0) {
  apply(s, { type, id: p.id, revision: p.revision, key: currentRun(p)?.key, ...patch }, clock(n))
}
test('all seven categories accept independent reward terms and reject duplicate completion', () => {
  for (const category of categories) {
    const s = fresh(),
      p = accept(s, make('Quest', { category, xp: 125, coins: 17 }))
    command(s, p, 'finish')
    assert.equal(totals(s.ledger).xp, 91)
    assert.equal(totals(s.ledger).coins, 35)
    assert.equal(totals(s.ledger).skills['discipline/Consistency'], 125)
    assert.throws(() => command(s, p, 'finish'))
    assert.equal(percentage(p, p.runs[0]), 100)
    validatePlan(p)
  }
})
test('nested leaf percentages, blocked dependencies, stale edits, reopen and reversal', () => {
  const s = fresh(),
    a = newTask('Design'),
    b = newTask('Layout', a.id),
    c = newTask('Key', a.id),
    d = newTask('Release')
  d.needs = [a.id]
  const p = accept(s, make('Project', { tasks: [a, b, c, d] })),
    r = currentRun(p)
  assert.throws(() => command(s, p, 'check', { task: d.id }))
  assert.throws(() => command(s, p, 'finish'))
  const rev = p.revision
  command(s, p, 'check', { task: b.id })
  assert.throws(() => command(s, p, 'check', { task: b.id, revision: rev }))
  assert.equal(percentage(p, r), 33)
  assert.equal(nextTask(p, r.checks).id, c.id)
  command(s, p, 'check', { task: c.id })
  assert.equal(percentage(p, r), 66)
  command(s, p, 'check', { task: d.id })
  assert.throws(() => command(s, p, 'check', { task: b.id }))
  command(s, p, 'finish')
  assert.equal(totals(s.ledger).gross, 113)
  apply(s, { type: 'undo', id: r.tx }, clock())
  assert.equal(totals(s.ledger).gross, 0)
  command(s, p, 'check', { task: d.id })
  assert.equal(percentage(p, r), 66)
  assert.equal(totals(s.ledger).coins, 0)
})
test('dependency cycles including groups and their descendants are rejected', () => {
  const a = newTask('a'),
    b = newTask('b', a.id),
    c = newTask('c')
  const d = make('Project', { tasks: [a, b, c] })
  a.needs = [c.id]
  c.needs = [b.id]
  assert.throws(() => validateDraft(d), /circular/)
  c.needs = []
  b.needs = [a.id]
  assert.throws(() => validateDraft(d), /circular/)
  b.needs = []
  a.parent = b.id
  assert.throws(() => validateDraft(d), /circular/)
})
test('linked log with explicit bonus, ledger undo, re-log, and no duplicate base award', () => {
  const s = fresh(),
    p = accept(s, make('Habit', { link: 'focus', xp: 5, coins: 2 }))
  log(s, 'focus')
  assert.equal(totals(s.ledger).xp, 35)
  assert.equal(totals(s.ledger).coins, 9)
  assert.equal(currentRun(p), undefined)
  assert.throws(() => log(s, 'focus'))
  apply(s, { type: 'undo', id: s.ledger[0].id }, clock())
  assert.equal(totals(s.ledger).xp, 0)
  assert.equal(active(s).length, 0)
  log(s, 'focus')
  assert.equal(totals(s.ledger).gross, 35)
  tick(s, 1)
  assert.throws(() => command(s, p, 'finish', {}, 1))
  log(s, 'focus', 1)
  assert.equal(planStreak(p).streak, 2)
})
test('linked activity logged before checklist completion earns one base plus a single bonus', () => {
  const s = fresh(),
    t = newTask('Take notes')
  const p = accept(
    s,
    make('Quest', { link: 'read', branch: 'knowledge', skill: 'Reading', xp: 0, tasks: [t] }),
  )
  log(s, 'read')
  command(s, p, 'check', { task: t.id })
  command(s, p, 'finish')
  assert.equal(totals(s.ledger).xp, 25)
  assert.equal(totals(s.ledger).coins, 5)
})
test('custom weekdays, dates spanning DST, rest and grace, pause and resume', () => {
  const s = fresh()
  s.profile.grace = 0
  log(s, 'workout')
  const p = accept(s, make('Habit', { rhythm: 'Selected days', days: [1, 3, 5], required: true }))
  command(s, p, 'finish')
  s.profile.rests = [{ from: shift(start, 2), to: shift(start, 2) }]
  tick(s, 4)
  command(s, p, 'finish', {}, 4)
  assert.equal(planStreak(p).streak, 2)
  assert.equal(p.runs[1].result, 'Rest')
  tick(s, 8)
  assert.equal(planStreak(p).streak, 0)
  assert.equal(totals(s.ledger).lost, 10)
  command(s, p, 'status', { status: 'Paused' }, 8)
  tick(s, 16)
  command(s, p, 'status', { status: 'Active' }, 16)
  assert.equal(currentRun(p).key, shift(start, 16))
  assert.equal(totals(s.ledger).lost, 10)
})
test('optional habits produce history without negative XP, avoid mode cannot be required', () => {
  const s = fresh()
  log(s, 'workout')
  const p = accept(s, make('Habit', { avoid: true }))
  tick(s, 6)
  tick(s, 6)
  assert.equal(totals(s.ledger).lost, 0)
  assert.equal(p.runs.length, 7)
  assert.equal(p.runs.filter((x) => x.result === 'Open').length, 2)
  assert.throws(() => validateDraft({ ...p, required: true }))
  for (const branch of ['physical', 'family', 'financial', 'mental'])
    assert.equal(canRequire({ ...p, avoid: false, branch }), false)
  for (const link of ['workout', 'journal', 'budget', 'family', 'routine'])
    assert.equal(canRequire({ ...p, avoid: false, link }), false)
})
test('shared caps across phase 1 commitments and recurring quests, no replay on repeated reconciling', () => {
  const s = fresh()
  log(s, 'focus')
  for (let i = 0; i < 4; i++) accept(s, make('Habit', { title: 'Study ' + i, required: true }))
  apply(
    s,
    { type: 'commit', item: 'study', id: 'study', period: 'daily', due: start, required: true },
    clock(),
  )
  tick(s, 2)
  tick(s, 2)
  assert.equal(totals(s.ledger).lost, 30)
  assert.equal(s.ledger.length, 6)
  assert.equal(new Set(s.ledger.map((e) => e.source)).size, 6)
})
test('weekly recurrence, archive, rescheduling and excusing preserve earned progression', () => {
  const s = fresh()
  log(s, 'focus')
  const p = accept(s, make('Quest', { rhythm: 'Weekly', required: true }))
  assert.equal(planRisk(p, s.profile), 25)
  assert.equal(currentRun(p).due, shift(start, 6))
  command(s, p, 'defer', { due: shift(start, 8) })
  tick(s, 9)
  assert.equal(totals(s.ledger).lost, 0)
  tick(s, 10)
  assert.equal(totals(s.ledger).lost, 25)
  command(s, p, 'defer', {}, 10)
  command(s, p, 'status', { status: 'Archived' }, 10)
  tick(s, 30)
  assert.equal(totals(s.ledger).xp, 5)
  command(s, p, 'status', { status: 'Active' }, 30)
  tick(s, 35)
  assert.ok(scheduled(p, currentRun(p).key))
})
test('every generated draft requires publishing, strips model reward and command fields', () => {
  const outline = manualOutline('Game demo')
  const draft = fromOutline(
    { ...outline, required: true, xp: 99999, coins: 99999, commands: ['finish'] },
    'Game demo',
    start,
    4,
  )
  assert.equal(draft.xp, 500)
  assert.equal(draft.required, false)
  assert.equal(draft.coins, 0)
  assert.ok(!('commands' in draft))
  assert.ok(draft.tasks.length >= 9)
  assert.ok(draft.due > start)
  assert.ok(nextTask(draft, []))
  assert.throws(() => fromOutline({ title: 'Bad', milestones: [] }, 'Bad', start, 5))
  assert.throws(() => fromOutline({ ...outline, milestones: [{ hours: -1 }, {}] }, 'Bad', start, 5))
})
test('editing future terms never rewrites closed rewards', () => {
  const s = fresh(),
    p = accept(s, make('Habit'))
  command(s, p, 'finish')
  apply(
    s,
    { type: 'publish', draft: { ...p, xp: 15, title: 'Renamed' }, revision: p.revision },
    clock(),
  )
  assert.equal(s.ledger[0].label, 'Build momentum')
  tick(s, 1)
  command(s, s.plans[0], 'finish', {}, 1)
  assert.equal(totals(s.ledger).xp, 25)
  assert.throws(() =>
    apply(s, { type: 'publish', draft: { ...p }, revision: p.revision }, clock(1)),
  )
})
test('explicitly named protected outcomes stay exempt even with a discipline label', () => {
  for (const title of [
    'Complete a workout',
    'Manage sleep',
    'Track daily weight',
    'Avoid alcohol',
    'Improve mood',
    'Hit a trading profit',
    'Family time',
  ]) {
    const d = make('Habit', { title, required: true })
    assert(!canRequire(d))
    assert.throws(() => validateDraft(d))
  }
})
test('selected occurrence wins when two linked days overlap', () => {
  const s = fresh()
  const p = accept(s, make('Habit', { link: 'focus', xp: 0 }))
  tick(s, 1)
  const key = shift(start, 1)
  apply(
    s,
    {
      type: 'log',
      item: 'focus',
      source: key + '/focus',
      target: { id: p.id, key, revision: p.revision },
    },
    clock(1),
  )
  assert.equal(p.runs[0].result, 'Open')
  assert.equal(p.runs[1].result, 'Completed')
})
test('targeted revision preserves earlier goals and only changes the review copy', async () => {
  const { applyRevision } = await import('../src/builder.ts')
  const d = fromOutline(manualOutline('Make a game'), 'Make a game', start, 4)
  const previous = d.tasks.length
  const result = applyRevision(
    d,
    'Add a milestone for narration before delivery',
    4,
    fromOutline(manualOutline('Record dialogue'), 'Record dialogue', start, 4),
  )
  assert.equal(result.title, d.title)
  assert.equal(d.tasks.length, previous)
  assert(result.tasks.some((t) => t.title.includes('Narration')))
  assert(d.tasks.every((t) => result.tasks.some((x) => x.id === t.id)))
  assert(result.due > d.due)
})
