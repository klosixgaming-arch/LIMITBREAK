import {
  branches,
  hygiene,
  catalog,
  keys,
  missed,
  tiers,
  tierLoss,
  penaltyCap,
  workoutLoss,
  type Tier,
  type Branch,
  type Period,
} from './rules.ts'
import {
  active,
  day,
  shift,
  record,
  totals,
  type Profile,
  type Save,
  type Entry,
} from './engine.ts'
export const categories = [
  'Daily',
  'Weekly',
  'Main',
  'Side',
  'Boss',
  'Custom challenge',
  'Seasonal',
] as const
export const kinds = ['Quest', 'Project', 'Habit'] as const
export const rhythms = ['Once', 'Daily', 'Weekly', 'Monthly', 'Selected days'] as const
export const priorities = ['High', 'Normal', 'Low'] as const
export const difficulties = ['Easy', 'Standard', 'Hard', 'Epic'] as const
export const routines = ['Anytime', 'Morning', 'Night'] as const
export type Kind = (typeof kinds)[number]
export type Priority = (typeof priorities)[number]
export type Task = {
  id: string
  title: string
  parent: string
  needs: string[]
  priority: Priority
  due: string
  minutes: number
  milestone: boolean
  notes: string
}
export type Draft = {
  weeklyTraining?: true
  tier?: Tier
  id: string
  kind: Kind
  category: (typeof categories)[number]
  title: string
  description: string
  notes: string
  image: string
  files: { name: string; data: string }[]
  branch: Branch
  skill: string
  link: string
  xp: number
  coins: number
  priority: Priority
  difficulty: (typeof difficulties)[number]
  tasks: Task[]
  rhythm: (typeof rhythms)[number]
  start: string
  due: string
  days: number[]
  end: string
  routine: (typeof routines)[number]
  avoid: boolean
  required: boolean
}
export type Run = {
  key: string
  due: string
  checks: string[]
  result: 'Open' | 'Completed' | 'Rest' | 'Missed' | 'Excused'
  at?: number
  tx?: string
  percent?: number
  base?: string
}
export type Plan = Draft & {
  revision: number
  status: 'Active' | 'Paused' | 'Archived'
  cursor: string
  runs: Run[]
  events: { at: number; message: string }[]
  terms: { grace: number; loss: number; dayCap: number; weekCap: number }
}
export type PlanAction =
  | { type: 'publish'; draft: Draft; revision?: number }
  | { type: 'check'; id: string; key: string; task: string; revision: number }
  | { type: 'finish'; id: string; key: string; revision: number }
  | { type: 'defer'; id: string; key: string; due?: string; revision: number }
  | { type: 'status'; id: string; status: Plan['status']; revision: number }
export const defaults = {
  Daily: 10,
  Weekly: 250,
  Main: 500,
  Side: 50,
  Boss: 1000,
  'Custom challenge': 100,
  Seasonal: 500,
}
export function createDraft(kind: Kind, today: string, branch: Branch = 'discipline'): Draft {
  const category = kind === 'Project' ? 'Main' : kind === 'Habit' ? 'Daily' : 'Side'
  return {
    id: crypto.randomUUID(),
    kind,
    category,
    title: '',
    description: '',
    notes: '',
    image: '',
    files: [],
    branch,
    skill: branches[branch][0],
    link: '',
    xp: defaults[category],
    coins: 0,
    priority: 'Normal',
    difficulty: 'Standard',
    tasks: [],
    rhythm: kind === 'Habit' ? 'Daily' : 'Once',
    start: today,
    due: '',
    end: '',
    days: [1, 2, 3, 4, 5],
    routine: 'Anytime',
    avoid: false,
    required: false,
  }
}
export function newTask(title = '', parent = ''): Task {
  return {
    id: crypto.randomUUID(),
    title,
    parent,
    needs: [],
    priority: 'Normal',
    due: '',
    minutes: 0,
    milestone: false,
    notes: '',
  }
}
export const period = (p: Draft): Period =>
  p.rhythm === 'Monthly' ||
  p.rhythm === 'Weekly' ||
  (p.rhythm === 'Once' && !['Daily', 'Side'].includes(p.category))
    ? 'weekly'
    : 'daily'
export const trainingTitle = 'Train 3 days a week'
export const trainingDescription =
  'Complete a workout on any three different days in each seven-day window. No extra quest XP. Individual sessions stay optional.'
export function weeklyDraft(start: string): Draft {
  return {
    ...createDraft('Quest', start, 'physical'),
    weeklyTraining: true,
    category: 'Weekly',
    title: trainingTitle,
    description: trainingDescription,
    tier: 'Critical',
    required: true,
    rhythm: 'Weekly',
    xp: 0,
    priority: 'High',
  }
}
function validWorkoutTarget(d: Draft) {
  return (
    d.weeklyTraining === true &&
    d.kind === 'Quest' &&
    d.category === 'Weekly' &&
    d.tier === 'Critical' &&
    d.title === trainingTitle &&
    d.description === trainingDescription &&
    d.rhythm === 'Weekly' &&
    d.branch === 'physical' &&
    ['Strength', 'Endurance'].includes(d.skill) &&
    d.link === '' &&
    d.xp === 0 &&
    d.coins === 0 &&
    d.tasks.length === 0 &&
    !d.avoid &&
    !d.end &&
    !d.due
  )
}
export function hygieneDraft(item: string, start: string): Draft {
  const a = hygiene.find((x) => x.id === item)
  if (!a) throw Error('Choose a hygiene task.')
  return {
    ...createDraft('Habit', start, 'physical'),
    title: a.label,
    link: item,
    skill: 'Hygiene',
    required: true,
    tier: 'Minor',
    xp: 0,
  }
}
export function hygieneHabit(d: Draft) {
  return (
    d.kind === 'Habit' &&
    d.branch === 'physical' &&
    d.skill === 'Hygiene' &&
    d.rhythm === 'Daily' &&
    d.category === 'Daily' &&
    !d.avoid &&
    !d.tasks.length &&
    d.coins === 0 &&
    d.xp === 0 &&
    hygiene.some((a) => a.id === d.link && a.label === d.title)
  )
}
export function canRequire(d: Draft) {
  if (hygieneHabit(d)) return true
  if (d.weeklyTraining) return validWorkoutTarget(d)
  // Free-form objectives can be mislabeled. Never allow an obvious protected outcome
  // to become required, even if the player chose a work or planning branch.
  const protectedGoal =
    /\b(work[ -]?outs?|exercise|training run|cardio|gym|push[ -]?ups?|reps|calories|weigh(?:t|[- ]in)|diet|meals?|food intake|eating|sleep|bedtime|insomnia|anxiety|mood|medication|medical|pain|illness|recovery|abstinence|relapse|smok\w*|sobriety|sober|alcohol|gambl\w*|trading|investments?|profit|losses?|net worth|marriage|relationship|parenting|date night|family time)\b/i
  if ([d.title, d.description, ...d.tasks.map((t) => t.title)].some((s) => protectedGoal.test(s)))
    return false
  return (
    !d.avoid &&
    (d.rhythm !== 'Once' || !!d.due) &&
    ['discipline', 'career', 'knowledge'].includes(d.branch) &&
    (!d.link || catalog.some((a) => a.id === d.link && a.eligible && a.branch === d.branch))
  )
}
export function planRisk(p: Plan, user: Profile, level = 1, prior = 0) {
  return p.required && canRequire(p)
    ? Math.min(
        p.terms.loss,
        p.weeklyTraining
          ? workoutLoss(user.mode)
          : p.tier
            ? tierLoss(user.mode, p.tier, level, prior)
            : missed(user.mode, period(p), level),
        penaltyCap(period(p), user, p.terms),
      )
    : 0
}
export const validDay = (v: string) =>
  typeof v === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(v) &&
  v >= '1900-01-01' &&
  v <= '2200-12-31' &&
  shift(v, 0) === v
const optionalDate = (v: string) => v === '' || validDay(v)
const int = (v: number, max = 10000) => Number.isSafeInteger(v) && v >= 0 && v <= max
const idOk = (v: string) => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(v)
function assert(ok: unknown, msg = 'Invalid quest data.'): asserts ok {
  if (!ok) throw Error(msg)
}
export function validateDraft(d: Draft) {
  assert(
    idOk(d.id) &&
      kinds.includes(d.kind) &&
      categories.includes(d.category) &&
      keys.includes(d.branch) &&
      branches[d.branch].includes(d.skill),
  )
  assert(
    typeof d.title === 'string' && d.title.trim() && d.title.length <= 120,
    'Enter a title of up to 120 characters.',
  )
  assert([d.description, d.notes].every((x) => typeof x === 'string' && x.length <= 10000))
  assert(
    d.weeklyTraining === undefined || (validWorkoutTarget(d) && d.required),
    'Use the weekly workout goal to commit to three training days.',
  )
  assert(d.link === '' || catalog.some((a) => a.id === d.link && a.branch === d.branch))
  assert(int(d.xp, 2500) && int(d.coins, 500), 'Use 0–2,500 XP and 0–500 extra coins.')
  assert(
    (d.tier === undefined || tiers.includes(d.tier)) &&
      priorities.includes(d.priority) &&
      difficulties.includes(d.difficulty) &&
      routines.includes(d.routine) &&
      rhythms.includes(d.rhythm),
  )
  assert(
    validDay(d.start) &&
      optionalDate(d.due) &&
      optionalDate(d.end) &&
      (!d.due || d.due >= d.start) &&
      (!d.end || d.end >= d.start),
    'Check your start, deadline and end dates.',
  )
  assert(
    Array.isArray(d.days) &&
      d.days.every((n) => int(n, 6)) &&
      (d.rhythm !== 'Selected days' || d.days.length),
    'Choose at least one weekday.',
  )
  assert(
    typeof d.avoid === 'boolean' &&
      typeof d.required === 'boolean' &&
      (!d.required || canRequire(d)),
    'Protected activities and undated quests must stay optional.',
  )
  assert(
    typeof d.image === 'string' &&
      (!d.image || /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(d.image)) &&
      d.image.length < 2000000,
  )
  assert(
    Array.isArray(d.files) &&
      d.files.length <= 5 &&
      d.files.every(
        (f) =>
          typeof f.name === 'string' &&
          typeof f.data === 'string' &&
          f.data.length <= 3000000 &&
          /^data:application\/octet-stream;base64,[a-zA-Z0-9+/=]+$/.test(f.data),
      ),
    'Use up to five attachments, 2 MB each.',
  )
  assert(Array.isArray(d.tasks) && d.tasks.length <= 300, 'Use up to 300 objectives per quest.')
  const ids = new Set(d.tasks.map((t) => t.id))
  assert(ids.size === d.tasks.length)
  for (const t of d.tasks) {
    assert(
      idOk(t.id) && typeof t.title === 'string' && t.title.trim() && t.title.length <= 200,
      'Give every task a title or remove empty tasks.',
    )
    assert(
      typeof t.notes === 'string' &&
        typeof t.milestone === 'boolean' &&
        priorities.includes(t.priority) &&
        int(t.minutes, 100000) &&
        optionalDate(t.due),
    )
    assert(
      Array.isArray(t.needs) &&
        t.needs.every((n) => ids.has(n)) &&
        (t.parent === '' || ids.has(t.parent)),
      'A task refers to a missing objective.',
    )
  }
  // Expand group dependencies to their leaves. An ancestor cannot depend on its own subtree.
  const visited = new Set<string>(),
    path = new Set<string>()
  function visit(t: Task) {
    if (visited.has(t.id)) return
    assert(!path.has(t.id), 'Remove circular task dependencies.')
    path.add(t.id)
    for (const x of d.tasks) if (x.parent === t.id || t.needs.includes(x.id)) visit(x)
    path.delete(t.id)
    visited.add(t.id)
  }
  d.tasks.forEach(visit)
  const leaves = leafTasks(d)
  const deps = new Map(leaves.map((t) => [t.id, requirements(d, t)]))
  path.clear()
  visited.clear()
  function leaf(id: string) {
    if (visited.has(id)) return
    assert(!path.has(id), 'Remove circular task dependencies.')
    path.add(id)
    deps.get(id)?.forEach(leaf)
    path.delete(id)
    visited.add(id)
  }
  leaves.forEach((t) => leaf(t.id))
}
export function validatePlan(p: Plan) {
  validateDraft(p)
  assert(
    ['Active', 'Paused', 'Archived'].includes(p.status) &&
      int(p.revision, Number.MAX_SAFE_INTEGER) &&
      optionalDate(p.cursor),
  )
  assert([p.terms.grace, p.terms.loss, p.terms.dayCap, p.terms.weekCap].every((x) => int(x, 10000)))
  assert(
    Array.isArray(p.events) &&
      p.events.every((e) => Number.isFinite(e.at) && typeof e.message === 'string'),
  )
  assert(Array.isArray(p.runs) && new Set(p.runs.map((r) => r.key)).size === p.runs.length)
  for (const r of p.runs)
    assert(
      validDay(r.key) &&
        optionalDate(r.due) &&
        Array.isArray(r.checks) &&
        r.checks.every(idOk) &&
        ['Open', 'Missed', 'Completed', 'Rest', 'Excused'].includes(r.result) &&
        (!r.at || Number.isFinite(r.at)) &&
        (r.percent === undefined || int(r.percent, 100)),
    )
}
export function descendants(p: Draft, parent: string): Task[] {
  return p.tasks.filter((t) => t.parent === parent).flatMap((t) => [t, ...descendants(p, t.id)])
}
export function leafTasks(p: Draft) {
  const groups = new Set(p.tasks.map((t) => t.parent))
  return p.tasks.filter((t) => !groups.has(t.id))
}
export function requirements(p: Draft, t: Task): string[] {
  const needs = new Set(t.needs)
  let current = t
  while (current.parent) {
    current = p.tasks.find((x) => x.id === current.parent)!
    current.needs.forEach((n) => needs.add(n))
  }
  const leaves = leafTasks(p)
  return [...needs].flatMap((id) =>
    leaves.filter((x) => x.id === id || descendants(p, id).includes(x)).map((x) => x.id),
  )
}
export function taskDone(p: Draft, r: Run, t: Task) {
  const children = descendants(p, t.id)
  return (children.length ? leafTasks(p).filter((x) => children.includes(x)) : [t]).every((x) =>
    r.checks.includes(x.id),
  )
}
export function percentage(p: Draft, r?: Run) {
  if (!r) return 0
  if (r.result === 'Completed') return 100
  if (r.percent !== undefined) return r.percent
  if (p.weeklyTraining) return Math.min(100, Math.round((r.checks.length * 100) / 3))
  const leaves = leafTasks(p)
  return leaves.length
    ? Math.floor((100 * leaves.filter((t) => r.checks.includes(t.id)).length) / leaves.length)
    : 0
}
export function nextTask(p: Draft, checks: string[]) {
  return leafTasks(p)
    .filter((t) => !checks.includes(t.id) && requirements(p, t).every((n) => checks.includes(n)))
    .sort(
      (a, b) =>
        priorities.indexOf(a.priority) - priorities.indexOf(b.priority) ||
        (a.due || 'z').localeCompare(b.due || 'z'),
    )[0]
}
export function scheduled(p: Draft, date: string) {
  if (date < p.start || (p.end && date > p.end)) return false
  if (p.rhythm === 'Once') return date === p.start
  if (p.rhythm === 'Daily') return true
  if (p.rhythm === 'Monthly') return date === p.start || date.endsWith('-01')
  const dow = (d: string) => new Date(d + 'T12:00:00').getDay()
  return p.rhythm === 'Weekly' ? dow(date) === dow(p.start) : p.days.includes(dow(date))
}
export function currentRun(p: Plan) {
  return p.runs.filter((r) => r.result === 'Open').sort((a, b) => a.due.localeCompare(b.due))[0]
}
export function monthlyConsistency(p: Plan, date: string) {
  let completed = 0,
    missed = 0
  for (const r of p.runs) {
    if (!(r.due || r.key).startsWith(date.slice(0, 7))) continue
    if (r.result === 'Completed') completed++
    if (r.result === 'Missed') missed++
  }
  return { completed, missed }
}
export function planStreak(p: Plan) {
  let streak = 0,
    best = 0,
    total = 0
  for (const r of p.runs) {
    if (r.result === 'Missed') streak = 0
    if (r.result === 'Completed') {
      streak++
      total++
      best = Math.max(streak, best)
    }
  }
  return { streak, best, total }
}
function event(p: Plan, now: Date, message: string) {
  p.events.push({ at: +now, message })
  p.revision++
}
function monthDue(p: Draft, key: string) {
  const d = new Date(key + 'T12:00:00')
  d.setMonth(d.getMonth() + 1, 0)
  const due = day(d)
  return p.end && p.end < due ? p.end : due
}
export function advance(p: Plan, date: string) {
  if (p.status !== 'Active') return
  const seen = new Set(p.runs.map((r) => r.key))
  while (p.cursor && p.cursor <= date) {
    const key = p.cursor
    if (scheduled(p, key) && !seen.has(key)) {
      const due =
        p.rhythm === 'Once'
          ? p.due
          : p.rhythm === 'Monthly'
            ? monthDue(p, key)
            : p.rhythm === 'Weekly'
              ? shift(key, 6)
              : key
      p.runs.push({ key, due, checks: [], result: 'Open' })
      p.revision++
    }
    p.cursor =
      p.rhythm === 'Once' || (p.end && key >= p.end)
        ? ''
        : shift(key, p.rhythm === 'Weekly' && scheduled(p, key) ? 7 : 1)
  }
}
export function expires(p: Plan, r: Run) {
  return r.due ? +new Date(shift(r.due, 1) + 'T00:00:00') + p.terms.grace * 3600000 : Infinity
}
export function closeRun(p: Plan, r: Run, now: Date, result: Run['result']) {
  r.percent = result === 'Completed' ? 100 : percentage(p, r)
  r.at = +now
  r.result = result
  event(p, now, result + ' · ' + r.key)
}
// Workout awards are the single source of truth, including quick logs and approved imports.
export function workoutDays(entries: Entry[], r: Run) {
  return [
    ...new Set(
      entries
        .filter(
          (e) => e.kind === 'award' && e.item === 'workout' && e.day >= r.key && e.day <= r.due,
        )
        .map((e) => e.day),
    ),
  ]
    .sort()
    .slice(0, 3)
}
export function syncWorkoutGoal(s: Save, p: Plan, now: Date) {
  if (!p.weeklyTraining) return
  const entries = active(s)
  for (const r of p.runs) {
    if (r.result !== 'Open' && r.result !== 'Completed') continue
    const dates = workoutDays(entries, r)
    if (dates.join() !== r.checks.join()) {
      r.checks = dates
      p.revision++
    }
    if (dates.length === 3 && r.result === 'Open') closeRun(p, r, now, 'Completed')
    else if (dates.length < 3 && r.result === 'Completed') {
      r.result = 'Open'
      delete r.percent
      delete r.at
      if (p.status !== 'Active') closeRun(p, r, now, 'Excused')
      else event(p, now, 'Workout reversed · ' + r.key)
    }
  }
}
export function recoveryWeek(user: Profile, r: Pick<Run, 'key' | 'due'>) {
  return user.rests.some((x) => x.from <= r.due && x.to >= r.key)
}
export function reverseRun(s: Save, e: Entry) {
  const p = s.plans.find((x) => x.id === e.planId)
  const r = p?.runs.find((x) => x.tx === e.id)
  if (!p || !r) throw Error('Quest completion not found.')
  r.result = 'Open'
  delete r.at
  delete r.percent
  delete r.tx
  delete r.base
  r.checks = r.checks.filter((id) => p.tasks.some((t) => t.id === id))
  event(p, new Date(s.ledger.at(-1)!.at), 'Completion reversed · ' + r.key)
}
export function planCommand(s: Save, c: PlanAction, now: Date) {
  const today = day(now)
  if (c.type === 'publish') {
    const d = c.draft
    validateDraft(d)
    const old = s.plans.find((x) => x.id === d.id)
    if (d.link.startsWith('hygiene-')) {
      assert(!d.xp && !d.coins, 'Hygiene earns 1 XP per item. Set the extra XP and coins to zero.')
      assert(
        !s.plans.some((x) => x.id !== d.id && x.status !== 'Archived' && x.link === d.link),
        'This hygiene task already has a habit.',
      )
    }
    assert(
      !old?.weeklyTraining && !(old && d.weeklyTraining),
      'Pause or archive the weekly workout goal instead.',
    )
    if (d.weeklyTraining)
      assert(
        !s.plans.some((x) => x.weeklyTraining && x.status !== 'Archived'),
        'You already have a weekly workout goal.',
      )
    assert(old?.revision === c.revision, 'This plan changed. Reopen it before editing.')
    assert(
      !s.plans.some(
        (x) =>
          x.id !== d.id &&
          (x.status !== 'Archived' ||
            x.runs.some(
              (r) => r.result === 'Completed' && r.at && day(new Date(r.at)) === today,
            )) &&
          x.title.toLowerCase().trim() === d.title.toLowerCase().trim(),
      ),
      'A quest already uses that title.',
    )
    assert(old || d.start >= today, 'Choose today or a later start.')
    assert(!old || old.start === d.start, 'The start date is fixed once accepted.')
    assert(
      !old ||
        old.rhythm === d.rhythm ||
        !old.runs.length ||
        (old.rhythm !== 'Once' && d.rhythm !== 'Once'),
      'One-time quests cannot be converted after starting.',
    )
    assert(
      !old || old.rhythm !== 'Once' || !old.runs.some((r) => r.result === 'Completed'),
      'Undo completion before editing this quest.',
    )
    const user = s.profile
    const p: Plan = {
      ...structuredClone(d),
      title: d.title.trim(),
      terms: {
        grace: d.weeklyTraining ? Math.max(24, user.grace) : user.grace,
        loss: d.weeklyTraining
          ? workoutLoss(user.mode)
          : d.required
            ? d.tier
              ? tierLoss(
                  user.mode,
                  d.tier,
                  d.rhythm === 'Once' ? totals(s.ledger).character.level : Infinity,
                  d.rhythm === 'Once' ? 0 : 4,
                )
              : missed(
                  user.mode,
                  period(d),
                  d.rhythm === 'Once' ? totals(s.ledger).character.level : Infinity,
                )
            : 0,
        dayCap: user.dayCap,
        weekCap: user.weekCap,
      },
      status: old?.status ?? 'Active',
      events: old?.events ?? [],
      revision: old?.revision ?? 0,
      cursor: old ? old.cursor : d.start,
      runs: old?.runs ?? [],
    }
    if (old && d.rhythm !== 'Once') p.cursor = d.start > today ? d.start : today
    if (old && d.rhythm === 'Once' && !old.runs.length) p.cursor = d.start
    for (const r of p.runs)
      if (r.result === 'Open') {
        if (d.rhythm === 'Once') r.due = d.due
        r.checks = r.checks.filter((id) => leafTasks(d).some((t) => t.id === id))
        assert(
          leafTasks(d).every(
            (t) =>
              !r.checks.includes(t.id) || requirements(d, t).every((n) => r.checks.includes(n)),
          ),
          'Uncheck dependent tasks before changing their prerequisites.',
        )
        assert(
          expires(p, r) > +now,
          'Reschedule this occurrence before shortening its grace period.',
        )
      }
    event(p, now, old ? 'Edited plan' : 'Accepted ' + d.kind.toLowerCase())
    advance(p, today)
    if (old) s.plans[s.plans.indexOf(old)] = p
    else s.plans.push(p)
    syncWorkoutGoal(s, p, now)
    return
  }
  const p = s.plans.find((x) => x.id === c.id)
  assert(p && p.revision === c.revision, 'This quest changed. Refresh and try again.')
  if (c.type === 'status') {
    if (p.weeklyTraining && c.status !== 'Archived')
      assert(
        !s.plans.some((x) => x.id !== p.id && x.weeklyTraining && x.status !== 'Archived'),
        'Another weekly workout goal is active.',
      )
    if (c.status !== 'Active')
      for (const r of p.runs)
        if (r.result === 'Open' && p.rhythm !== 'Once') closeRun(p, r, now, 'Excused')
    if (c.status === 'Active') {
      if (p.rhythm !== 'Once') p.cursor = p.start > today ? p.start : today
      else {
        if (!p.runs.length && p.start < today) {
          p.start = today
          p.cursor = today
          if (p.due && p.due < today) p.due = today
        }
        for (const r of p.runs)
          if (r.result === 'Open' && r.due && r.due < today) {
            r.due = today
            p.due = today
          }
      }
    }
    p.status = c.status
    event(p, now, c.status)
    advance(p, today)
    syncWorkoutGoal(s, p, now)
    return
  }
  const r = p.runs.find((x) => x.key === c.key)
  assert(p.status === 'Active' && r?.result === 'Open', 'This occurrence is closed.')
  if (p.weeklyTraining) {
    assert(c.type === 'defer' && !c.due, 'Progress comes from your logged workouts.')
    closeRun(p, r, now, 'Excused')
    return
  }
  if (c.type === 'defer') {
    if (!c.due) closeRun(p, r, now, 'Excused')
    else {
      assert(validDay(c.due) && c.due >= today, 'Choose a future deadline.')
      r.due = c.due
      if (p.rhythm === 'Once') p.due = c.due
      event(p, now, 'Moved deadline to ' + c.due)
    }
    return
  }
  if (c.type === 'check') {
    const t = leafTasks(p).find((t) => t.id === c.task)
    assert(t, 'Choose a checklist item.')
    const done = r.checks.includes(t.id)
    if (done)
      assert(
        !leafTasks(p).some((x) => r.checks.includes(x.id) && requirements(p, x).includes(t.id)),
        'Uncheck dependent tasks first.',
      )
    else
      assert(
        requirements(p, t).every((id) => r.checks.includes(id)),
        'Finish the prerequisites first.',
      )
    r.checks = done ? r.checks.filter((id) => id !== t.id) : [...r.checks, t.id]
    event(p, now, (done ? 'Reopened ' : 'Checked ') + t.title + ' · ' + percentage(p, r) + '%')
    return
  }
  assert(!p.tasks.length || percentage(p, r) === 100, 'Finish every objective first.')
  const source = 'plan/' + p.id + '/' + r.key
  assert(!active(s).some((e) => e.source === source), 'Already completed.')
  assert(
    !active(s).some(
      (e) =>
        e.kind === 'award' &&
        e.day === today &&
        e.planId &&
        e.planId !== p.id &&
        e.label?.trim().toLowerCase() === p.title.trim().toLowerCase(),
    ),
    'Already completed a quest with this title today.',
  )
  if (p.link) {
    const base = active(s).find(
      (e) =>
        e.kind === 'award' &&
        e.item === p.link &&
        e.day >= r.key &&
        !p.runs.some((x) => x.base === e.id),
    )
    assert(base, 'Log the linked activity for this occurrence first.')
    r.base = base.id
  }
  record(s, now, 'plan', source, 'award', p.xp, undefined, undefined, p, r.key)
  r.tx = s.ledger.at(-1)!.id
  closeRun(p, r, now, 'Completed')
}
