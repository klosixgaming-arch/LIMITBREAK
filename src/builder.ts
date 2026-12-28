import { branches, type Branch } from './rules.ts'
import { shift } from './engine.ts'
import {
  createDraft,
  newTask,
  priorities,
  validateDraft,
  type Draft,
  type Priority,
} from './missions.ts'
export type Milestone = {
  title: string
  firstAction: string
  secondAction: string
  priority: Priority
  hours: number
  dependsOn: number
}
export type Outline = { title: string; milestones: Milestone[] }
export function topic(goal: string): [Branch, number, string] {
  if (/game|playable|godot|unity|unreal|demo/i.test(goal))
    return ['career', 2, 'What should the player be able to do in the first playable version?']
  if (/animat|film|edit|video/i.test(goal))
    return [
      'career',
      /animat/i.test(goal) ? 1 : 0,
      'What format, audience and running time are you aiming for?',
    ]
  if (/learn|study|read|exam|book/i.test(goal))
    return [
      'knowledge',
      /read|book/i.test(goal) ? 0 : 5,
      'What do you already know, and how will you check your understanding?',
    ]
  if (/budget|sav(e|ing)|debt/i.test(goal))
    return ['financial', 0, 'What planning or educational task do you want to finish?']
  if (/family|son|daughter|wife/i.test(goal))
    return ['family', 2, 'What interests and time constraints should the plan respect?']
  return ['discipline', 1, 'What would a successful first version look like?']
}
function clean(x: unknown, max: number) {
  if (typeof x !== 'string' || !x.trim())
    throw Error('The draft was incomplete. Please generate again.')
  return x.trim().slice(0, max)
}
// Construct a new draft from allowlisted fields. Provider output cannot carry commands or rewards.
export function fromOutline(result: Outline, goal: string, today: string, hours: number): Draft {
  if (
    !Array.isArray(result.milestones) ||
    result.milestones.length < 2 ||
    result.milestones.length > 8 ||
    !(hours >= 1 && hours <= 80)
  )
    throw Error('Check the estimate and try again.')
  const [branch, index] = topic(goal)
  const d = createDraft('Project', today, branch)
  d.title = clean(result.title, 120)
  d.description = goal
  d.skill = branches[branch][index]
  const titles = new Set<string>()
  const roots: string[] = []
  let effort = 0
  for (const m of result.milestones) {
    if (
      !Number.isInteger(m.hours) ||
      m.hours < 1 ||
      m.hours > 80 ||
      !priorities.includes(m.priority)
    )
      throw Error('Invalid milestone estimates.')
    const title = clean(m.title, 150)
    if (titles.has(title.toLowerCase())) continue
    titles.add(title.toLowerCase())
    effort += m.hours
    const root = newTask(title)
    root.priority = m.priority
    root.milestone = true
    root.due = shift(today, Math.ceil((7 * effort) / hours))
    if (Number.isInteger(m.dependsOn) && m.dependsOn > 0 && m.dependsOn <= roots.length)
      root.needs = [roots[m.dependsOn - 1]]
    roots.push(root.id)
    const first = newTask(clean(m.firstAction, 180), root.id),
      second = newTask(clean(m.secondAction, 180), root.id)
    second.needs = [first.id]
    for (const child of [first, second]) {
      child.minutes = 30 * m.hours
      child.priority = root.priority
      child.due = root.due
    }
    d.tasks.push(root, first, second)
    d.due = root.due
  }
  if (roots.length < 2)
    throw Error('The model repeated the same milestone. Try a more specific request.')
  d.difficulty = effort > 30 ? 'Epic' : effort >= 12 ? 'Hard' : effort >= 4 ? 'Standard' : 'Easy'
  validateDraft(d)
  return d
}
export function manualOutline(goal: string): Outline {
  const game = topic(goal)[1] === 2 && topic(goal)[0] === 'career'
  const steps = game
    ? [
        [
          'Define the playable loop',
          'Choose a single player action and win condition',
          'Sketch one small level and its boundaries',
        ],
        [
          'Build a prototype',
          'Set up movement and interaction',
          'Add a goal, failure state and restart',
        ],
        [
          'Run a playtest',
          'Watch a first-time player try the demo',
          'Fix the most serious blocker and retest',
        ],
        ['Package the demo', 'Export a standalone build', 'Test the build from a clean folder'],
      ]
    : [
        [
          'Define the outcome',
          'Write one measurable finish condition',
          'List resources and constraints',
        ],
        [
          'Create a first version',
          'Choose the smallest useful deliverable',
          'Complete one focused work session',
        ],
        [
          'Review and deliver',
          'Compare the result to the finish condition',
          'Make one improvement and record the result',
        ],
      ]
  return {
    title: goal.slice(0, 120),
    milestones: steps.map(([title, firstAction, secondAction], i) => ({
      title,
      firstAction,
      secondAction,
      priority: i ? 'Normal' : 'High',
      hours: i === 1 ? 6 : 2,
      dependsOn: i,
    })),
  }
}
// Preserve explicitly requested additions even when a small model paraphrases or drops them.
export function applyRevision(original: Draft, request: string, hours: number, proposal: Draft) {
  const d = structuredClone(original)
  const extra = request
    .trim()
    .match(
      /\b(?:add|include|insert)\s+(?:a\s+|an\s+)?(?:new\s+)?(?:milestone|step|task)\s+(?:for\s+|about\s+|to\s+|on\s+|called\s+)?(.+)/i,
    )
  if (!extra) return proposal
  const title = extra[1].replace(/[.!]+$/, '').slice(0, 150)
  if (
    !title ||
    d.tasks.some((t) => t.milestone && t.title.toLowerCase().includes(title.toLowerCase()))
  )
    return d
  const task = newTask(title[0].toUpperCase() + title.slice(1))
  task.milestone = true
  task.minutes = 60
  task.priority = 'High'
  const roots = d.tasks.filter((t) => !t.parent)
  const final = roots.at(-1)
  const before = !!final && /before|prior to/i.test(request)
  const preceding = before ? roots.at(-2) : final
  if (preceding) task.needs = [preceding.id]
  task.due = d.due
  if (d.due) d.due = shift(d.due, Math.ceil(7 / hours))
  if (before) {
    final.needs = [...new Set([...final.needs, task.id])]
    for (const t of d.tasks) if (t === final || t.parent === final.id) t.due = d.due
  } else task.due = d.due
  const words = title.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []
  const actions = proposal.tasks
    .filter(
      (t) =>
        t.parent &&
        words.some((w) => t.title.toLowerCase().includes(w)) &&
        !d.tasks.some((x) => x.title === t.title),
    )
    .slice(0, 2)
  const children = actions.map((a) => ({
    ...newTask(a.title, task.id),
    minutes: 30,
    due: task.due,
    priority: task.priority,
  }))
  if (children.length) task.minutes = 0
  d.tasks.splice(before ? d.tasks.indexOf(final) : d.tasks.length, 0, task, ...children)
  validateDraft(d)
  return d
}
