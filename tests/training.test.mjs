import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, fresh, day, totals, active } from '../src/engine.ts'
import { library, starters, newLine } from '../src/training/library.ts'
import {
  asUnit,
  begin,
  checkTemplate,
  checkTraining,
  convert,
  elapsed,
  remaining,
  pause,
  records,
  stats,
  previous,
  slots,
  timeline,
} from '../src/training/model.ts'
import { percentage, createDraft } from '../src/missions.ts'
import { reviewHealth } from '../src/training/health.ts'
const now = +new Date('2026-03-07T09:00:00')
const date = day(new Date(now))
const workout = (id = 'bench-press', weight = 100, reps = 5, seconds = 0) => ({
  id: 'custom',
  name: 'Test session',
  goal: 'Strength',
  unit: 'lb',
  blocks: [{ exercise: id, sets: [{ weight, reps, seconds, rest: 60, done: true }] }],
})
const train = (s, action, at = now) => apply(s, { type: 'training', action }, new Date(at))
function save(s, base = workout(), at = now, slot = undefined) {
  const w = begin(base, base.unit, at - 60000, slot)
  w.blocks = base.blocks
  train(s, { op: 'session', value: w }, at - 60000)
  train(s, { op: 'finish', id: w.id, version: 1 }, at)
  return s.training.history.at(-1)
}
const apple = (uuid = 'w1', time = now) => ({
  uuid,
  started: time - 60000,
  ended: time,
  seconds: 60,
})
const imported = (s, ...workouts) =>
  train(s, { op: 'import', value: { workouts, days: [] } }, now + 86400000)
const cmd = (s, c) => apply(s, c, new Date(now))
const quick = (s) => cmd(s, { type: 'log', item: 'workout', source: date + '/workout' })
test('catalog, default templates, unique names, custom exercise and valid save', () => {
  const s = fresh()
  assert.equal(library.length, 103)
  assert.equal(new Set(library.map((e) => e.id)).size, library.length)
  assert.equal(starters.length, 8)
  starters.forEach((x) => checkTemplate(s.training, x))
  const exercise = { ...library[0], id: 'my-move', name: 'My move' }
  train(s, { op: 'exercise', value: exercise })
  assert.throws(() => train(s, { op: 'exercise', value: exercise }))
  checkTraining(s.training)
})
test('per-set volume, rep, timed and bodyweight totals never include unfinished work', () => {
  const w = workout()
  w.blocks[0].sets.push(
    { weight: 80, reps: 8, seconds: 0, rest: 45, done: true },
    { weight: 1000, reps: 12, seconds: 0, rest: 0, done: false },
  )
  w.blocks.push(...workout('push-up', 0, 12).blocks, ...workout('walking', 0, 0, 300).blocks)
  assert.deepEqual(stats(w, 'lb'), {
    volume: 1140,
    sets: 4,
    reps: 25,
    load: 100,
    seconds: 300,
    bestReps: 12,
    bestTime: 300,
  })
  assert.equal(stats(w, 'kg').volume, 517.1)
  assert.equal(stats(w, 'lb', 'walking').volume, 0)
  assert.equal(stats(w, 'lb', 'bench-press').sets, 2)
})
test('unit conversion, original set history, records and first tie date survive level changes', () => {
  const s = fresh(),
    a = save(s)
  const b = workout('bench-press', 50, 4)
  b.unit = 'kg'
  const w = save(s, b, now + 86400000)
  save(s, b, now + 172800000)
  assert.equal(records(s.training, 'bench-press', 'kg')[0].id, w.id)
  assert.equal(records(s.training, 'bench-press', 'kg')[1].id, a.id)
  assert.equal(previous(s.training, 'bench-press', 'lb')[0].weight, 110.23)
  assert.equal(asUnit(a, 'kg').blocks[0].sets[0].weight, 45.36)
  assert.equal(a.blocks[0].sets[0].weight, 100)
  assert.equal(convert(100, 'lb', 'kg'), 45.359237)
  assert.equal(timeline(s.training, 'bench-press', 'kg').length, 3)
})
test('session clock and rest countdown survive pause and resumed elapsed time', () => {
  const w = begin(workout(), 'lb', now)
  w.restEnd = now + 60000
  const p = pause(w, now + 12000)
  assert.equal(elapsed(p, now + 99000), 12)
  assert.equal(remaining(p, now + 99000), 48)
  const r = pause(p, now + 102000)
  assert.equal(elapsed(r, now + 130000), 40)
  assert.equal(remaining(r, now + 130000), 20)
  assert.equal(remaining(r, now + 300000), 0)
})
test('empty session, invalid weighted set, duplicate finish and stale edit are rejected', () => {
  const s = fresh(),
    w = begin(workout(), 'lb', now)
  train(s, { op: 'session', value: w })
  const end = { op: 'finish', id: w.id, version: 1 }
  assert.throws(() => train(s, end))
  assert.throws(() => train(s, { op: 'session', value: w }))
  assert.throws(() =>
    train(s, {
      op: 'session',
      value: { ...w, version: 2, blocks: workout('bench-press', 0).blocks },
    }),
  )
  assert.throws(() =>
    train(s, {
      op: 'session',
      value: { ...w, version: 2, blocks: workout('walking', 0, 0, 0).blocks },
    }),
  )
  train(s, { op: 'discard', id: w.id, version: 1 })
  assert.equal(totals(s.ledger).xp, 0)
  const a = save(s)
  assert.throws(() => train(s, { op: 'finish', id: a.id, version: 1 }))
  assert.equal(totals(s.ledger).xp, 15)
})
test('two distinct same-day sessions each earn XP once, quick shortcut cannot add another', () => {
  const s = fresh()
  save(s)
  save(s, workout(), now + 7200000)
  assert.throws(() => quick(s))
  const t = totals(s.ledger)
  assert.equal(t.xp, 30)
  assert.equal(t.coins, 6)
  assert.equal(t.attrs.physical, 120)
  assert.equal(t.skills['physical/Strength'], 60)
  assert.equal(t.skills['physical/Endurance'], 60)
})
test('quick log attaches to a detailed workout, corrections recalculate records and undo removes both', () => {
  const s = fresh()
  quick(s)
  const a = save(s)
  assert.equal(s.ledger.length, 1)
  train(s, { op: 'correct', value: { ...a, blocks: workout('bench-press', 200, 4).blocks } })
  assert.equal(records(s.training, 'bench-press', 'lb')[1].value, 800)
  assert.equal(totals(s.ledger).xp, 15)
  assert.throws(() => train(s, { op: 'correct', value: a }))
  cmd(s, { type: 'undo', id: a.tx })
  assert.equal(totals(s.ledger).xp, 0)
  assert.equal(totals(s.ledger).coins, 0)
  assert.equal(s.training.history.length, 0)
})
test('distinct and repeated HealthKit UUIDs, overlapping workouts, manual first and deleted imports', () => {
  const s = fresh()
  save(s)
  imported(s, apple(), apple('w2', now + 30000), apple('w3', now + 3600000))
  imported(s, apple('w3', now + 3600000))
  assert.equal(s.training.history.length, 2)
  assert.equal(totals(s.ledger).xp, 30)
  const importedSession = s.training.history.find((w) => w.external === 'w3')
  assert.equal(
    s.ledger.some((e) => e.source.includes('w3')),
    false,
  )
  train(s, { op: 'remove', id: importedSession.id }, now + 4000000)
  imported(s, apple('w3', now + 3600000))
  assert.equal(s.training.history.length, 1)
  assert.equal(totals(s.ledger).xp, 15)
})
test('import first, then manual detail preserves one award and records when disconnecting', () => {
  const s = fresh()
  imported(s, apple())
  const w = save(s)
  assert.equal(w.external, 'w1')
  assert.equal(w.origin, 'Manual')
  assert.equal(totals(s.ledger).xp, 15)
  train(s, { op: 'forgetHealth' })
  assert.equal(w.external, undefined)
  assert.equal(s.training.history.length, 1)
  assert.equal(totals(s.ledger).xp, 15)
})
test('HealthKit data access and fields gated by explicit read consent, availability and selected scopes', async () => {
  const calls = []
  const adapter = {
    available: async () => true,
    requestRead: async (types) => calls.push(types),
    read: async () => ({
      workouts: [apple()],
      days: [{ date, steps: 33, distanceMeters: 50, sleepMinutes: 200 }],
    }),
  }
  await assert.rejects(reviewHealth(adapter, ['steps'], false, now))
  await assert.rejects(reviewHealth(undefined, ['steps'], true, now))
  assert.equal(calls.length, 0)
  assert.deepEqual(await reviewHealth(adapter, ['steps'], true, now), {
    days: [{ date, steps: 33 }],
    workouts: [],
  })
  assert.deepEqual(calls, [['steps']])
  await assert.rejects(
    reviewHealth(
      { ...adapter, read: async () => ({ workouts: [apple('bad', now + 1)], days: [] }) },
      ['workouts'],
      true,
      now,
    ),
  )
  const s = fresh()
  train(s, { op: 'import', value: await reviewHealth(adapter, ['sleep', 'distance'], true, now) })
  assert.equal(s.ledger.length, 0)
  assert.equal(s.training.health[0].sleepMinutes, 200)
})
test('linked bonus counted once and reversed with session', () => {
  const s = fresh(),
    d = createDraft('Quest', date, 'physical')
  Object.assign(d, { title: 'Optional circuit', link: 'workout', xp: 10 })
  cmd(s, { type: 'publish', draft: d })
  const w = save(s)
  assert.equal(totals(s.ledger).xp, 25)
  train(s, { op: 'remove', id: w.id })
  assert.equal(totals(s.ledger).gross, 0)
  assert.equal(active(s).length, 0)
})
test('program dates cross DST, checklists mirror only real sessions, undo reverses claimed program bonus', () => {
  const s = fresh(),
    p = {
      id: 'plan1',
      name: 'Train for two weeks',
      start: date,
      weeks: 2,
      goal: 'Strength',
      split: [{ weekday: 6, template: starters[0].id }],
      archived: false,
    }
  train(s, { op: 'program', value: p, major: true })
  const plan = s.plans[0],
    r = plan.runs[0],
    dates = slots(p)
  assert.equal(dates[1].date, '2026-03-14')
  assert.throws(() =>
    cmd(s, { type: 'check', id: plan.id, key: r.key, revision: plan.revision, task: dates[0].key }),
  )
  const w = save(s, workout(), now, dates[0].key)
  assert.equal(percentage(plan, r), 50)
  assert.throws(() => save(s, workout(), now + 5000, dates[0].key))
  const then = now + 8 * 86400000
  save(s, workout(), then, dates[1].key)
  assert.equal(percentage(plan, r), 100)
  apply(s, { type: 'finish', id: plan.id, key: r.key, revision: plan.revision }, new Date(then))
  assert.equal(totals(s.ledger).xp, 128)
  train(s, { op: 'remove', id: w.id }, then)
  assert.equal(percentage(plan, r), 50)
  assert.equal(totals(s.ledger).xp, 15)
  apply(s, { type: 'tick' }, new Date(now + 120 * 86400000))
  assert.equal(totals(s.ledger).lost, 0)
})
test('private check-ins and skipped programs never generate XP or penalties', () => {
  const s = fresh(),
    value = {
      mass: 65,
      waist: 75,
      sleep: 6.25,
      water: 1000,
      photo: '',
      date,
      unit: 'kg',
      rehab: 'Recorded activity',
      recovery: 'Rest',
    }
  train(s, { op: 'checkin', value })
  train(s, { op: 'checkin', value: { ...value, sleep: 8 } })
  assert.equal(s.training.logs.length, 1)
  assert.equal(s.ledger.length, 0)
  assert.throws(() => train(s, { op: 'checkin', value: { ...value, sleep: 26 } }))
  train(s, { op: 'clearLog', date })
  assert.equal(s.training.logs.length, 0)
})
test('review excludes repeated UUIDs and overlapping sources, rejects summaries outside the selected window', async () => {
  const b = {
    available: async () => true,
    requestRead: async () => {},
    read: async () => ({
      workouts: [apple(), apple(), apple('watch'), apple('different', now - 600000)],
      days: [],
    }),
  }
  assert.equal((await reviewHealth(b, ['workouts'], true, now)).workouts.length, 2)
  await assert.rejects(
    reviewHealth(
      { ...b, read: async () => ({ days: [{ date: '2020-01-01', steps: 55 }] }) },
      ['steps'],
      true,
      now,
    ),
  )
})
test('overlapping manual detail crossing midnight shares the prior watch award', () => {
  const s = fresh(),
    time = +new Date('2026-03-07T23:59:50')
  imported(s, apple('watch', time))
  const w = save(s, workout(), time + 15000)
  assert.equal(w.date, date)
  assert.equal(totals(s.ledger).xp, 15)
  checkTraining(s.training)
})
test('corrupt session references and malformed rest, photo or set values cannot be restored', () => {
  const s = fresh()
  save(s)
  for (const change of [
    (w) => (w.blocks[0].sets[0].rest = -1),
    (w) => (w.slot = 'missing'),
    (w) => (w.blocks[0].sets[0].done = false),
    (w) => (w.duration = 5000),
  ]) {
    const t = structuredClone(s.training)
    change(t.history[0])
    assert.throws(() => checkTraining(t))
  }
  const log = {
    date,
    unit: 'lb',
    mass: 0,
    waist: 0,
    sleep: 8,
    water: 0,
    rehab: '',
    recovery: '',
    photo: 'data:text/html;base64,AAAA',
  }
  assert.throws(() => train(s, { op: 'checkin', value: log }))
})
test('rescheduling a session updates the quest once, preserves its identity and protects completed sessions', () => {
  const s = fresh()
  const p = {
    id: 'arc',
    name: 'Legs',
    start: date,
    weeks: 3,
    goal: 'Strength',
    split: [{ weekday: 6, template: starters[0].id }],
    archived: false,
  }
  train(s, { op: 'program', value: p, major: true })
  const key = slots(p)[0].key
  const move = { op: 'reschedule', key, date: '2026-03-08', template: starters[3].id }
  train(s, move)
  const changes = slots(s.training.programs[0])
  assert.equal(changes[0].key, key)
  assert.equal(changes[0].date, move.date)
  assert.deepEqual(changes.slice(1), slots(p).slice(1))
  const task = s.plans[0].tasks.find((x) => x.id === key)
  assert.equal(task.due, move.date)
  assert.equal(task.title, starters[3].name)
  assert.throws(() => save(s, workout(), now, key))
  save(s, workout(), now + 86400000, key)
  assert.throws(() => train(s, move))
  checkTraining(s.training)
})
