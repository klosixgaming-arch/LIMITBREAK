export const branches = {
  physical: ['Strength', 'Endurance', 'Mobility', 'Nutrition habits', 'Recovery', 'Hygiene'],
  mental: [
    'Emotional awareness',
    'Stress management',
    'Mindfulness',
    'Self-reflection',
    'Healthy boundaries',
  ],
  knowledge: ['Reading', 'Memory', 'Languages', 'History', 'Science', 'Specialized knowledge'],
  discipline: ['Consistency', 'Time management', 'Focus', 'Routine building', 'Self-control'],
  financial: ['Budgeting', 'Saving', 'Investing knowledge', 'Entrepreneurship', 'Debt management'],
  career: [
    'Video editing',
    'Animation',
    'Game development',
    'Communication',
    'Leadership',
    'Entrepreneurship',
  ],
  family: ['Marriage', 'Fatherhood', 'Family time'],
}
export type Branch = keyof typeof branches
export const keys = Object.keys(branches) as Branch[]
export const names: Record<Branch, string> = {
  physical: 'Physical',
  mental: 'Mental',
  knowledge: 'Knowledge',
  discipline: 'Discipline',
  financial: 'Financial',
  career: 'Career',
  family: 'Family',
}
export const colors: Record<Branch, string> = {
  physical: '#59d5a1',
  mental: '#ba98ff',
  knowledge: '#70b4ff',
  discipline: '#e3b968',
  financial: '#46d4c9',
  career: '#ff985b',
  family: '#fa8cab',
}

export const rules = {
  character: { base: 500, classicBase: 120, step: 80, cap: Infinity },
  attribute: {
    base: 100,
    step: 9,
    reference: 60,
    cap: 100,
    steps: [
      { after: 10, extra: 2 },
      { after: 40, extra: 3 },
    ],
    levelsPerTier: 10,
    tiers: 9,
    rewardDrop: 3,
    lossIncrease: 10,
  },
  skill: {
    base: 100,
    step: 3,
    reference: 30,
    cap: 100,
    steps: [{ after: 40, extra: 1 }],
    levelsPerTier: 10,
    tiers: 9,
    rewardDrop: 2,
    lossIncrease: 8,
  },
  climb: {
    steps: [
      { after: 4, extra: 20 },
      { after: 19, extra: 20 },
    ],
    levelsPerTier: 5,
    tiers: 10,
    rewardDrop: 3,
    lossIncrease: 10,
    dailyFull: 60,
    trackFull: 600,
  },
  healthyReward: 2,
  nutritionLoss: 10,
  nutritionTrackLoss: 1,
  perCoin: 5,
  grace: 24,
  Casual: { daily: 0, weekly: 0, dayCap: 0, weekCap: 0 },
  Balanced: { daily: 10, weekly: 25, dayCap: 30, weekCap: 300 },
  Hardcore: { daily: 20, weekly: 50, dayCap: 60, weekCap: 300 },
}
export type Mode = 'Casual' | 'Balanced' | 'Hardcore'
export type Period = 'daily' | 'weekly'
export type Limits = { dayCap: number; weekCap: number }
export function penaltyCap(interval: Period, current: Limits, accepted: Limits = current) {
  const key = interval === 'weekly' ? 'weekCap' : 'dayCap'
  return Math.min(current[key], accepted[key])
}
// The weekly workout contract has a flat cost even at higher levels or after repeat misses.
export const workoutLoss = (mode: Mode) => tierLoss(mode, 'Critical', 1)
export const modes: Mode[] = ['Casual', 'Balanced', 'Hardcore']
export type Activity = {
  id: string
  label: string
  branch: Branch
  skills: string[]
  xp: number
  eligible: boolean
}
function make(
  id: string,
  label: string,
  branch: Branch,
  xp: number,
  skillIndexes: number[],
  eligible = false,
): Activity {
  return { id, label, branch, xp, skills: skillIndexes.map((i) => branches[branch][i]), eligible }
}
export const hygiene = [
  ['brush', 'Brush teeth'],
  ['face', 'Wash face'],
  ['shower', 'Take a shower'],
  ['clothes', 'Change clothes'],
  ['floss', 'Floss teeth'],
  ['deodorant', 'Apply deodorant'],
].map(([id, label]) => make('hygiene-' + id, label, 'physical', 1, [5], true))
export function trackBase(item: string, base: number) {
  return item === 'workout' ? referenceXP('physical') : base
}
export const catalog = [
  make('workout', 'Complete a workout', 'physical', 15, [0, 1]),
  make('read', 'Read for 20 minutes', 'knowledge', 25, [0], true),
  make('journal', 'Write a journal entry', 'mental', 15, [3]),
  make('focus', 'Finish a focus session', 'discipline', 30, [2], true),
  make('budget', 'Review your budget', 'financial', 15, [0]),
  make('create', 'Work on a game project', 'career', 30, [2], true),
  make('family', 'Spend time with family', 'family', 15, [2]),
  make('plan', 'Plan tomorrow’s priorities', 'discipline', 10, [1], true),
  make('study', 'Review study notes', 'knowledge', 20, [1], true),
  make('routine', 'Follow your routine', 'discipline', 10, [3]),
  make('reflect', 'Practice mindfulness', 'mental', 15, [2]),
  ...hygiene,
]
export const practice = keys.flatMap((b) =>
  branches[b].flatMap((name, i) =>
    catalog.some((a) => a.branch === b && a.skills.includes(name))
      ? []
      : [make('practice-' + b + '-' + i, 'Practice · ' + name, b, 10, [i])],
  ),
)
export const healthyEating = make(
  'healthy',
  'Healthy eating check-in',
  'physical',
  rules.healthyReward,
  [3],
)
export const nutritionPractice = 'practice-physical-3'
export function nutritionReward(item: string) {
  return item === healthyEating.id || item === nutritionPractice
}
const bookReward = make('book', 'Complete a book', 'knowledge', 150, [0])
export function activity(id: string) {
  if (id === 'coins') return make('coins', 'Limit Coins', 'discipline', 0, [0])
  if (id === healthyEating.id) return healthyEating
  if (id === 'book') return bookReward
  const item = catalog.find((a) => a.id === id) ?? practice.find((a) => a.id === id)
  if (!item) throw Error('Unknown activity')
  return item
}
export function rank(level: number) {
  return ['Novice', 'Apprentice', 'Adept', 'Veteran', 'Elite', 'Legend', 'Master'][
    [10, 25, 40, 60, 80, 100].filter((x) => level >= x).length
  ]
}
export type Track = 'character' | 'attribute' | 'skill'
const curve = (type: Track) => (type === 'character' ? rules.climb : rules[type])
export function rates(level: number, type: Track = 'character') {
  const c = curve(type)
  const tier = Math.min(c.tiers, Math.floor(level / c.levelsPerTier))
  return { earn: 100 - tier * c.rewardDrop, loss: 100 + tier * c.lossIncrease }
}
export function missed(mode: Mode, period: Period, level: number, type: Track = 'character') {
  return Math.round((rules[mode][period] * rates(level, type).loss) / 100)
}
// Marginal rewards taper smoothly above the daily allowance. Never penalize a rest day.
export function earned(
  base: number,
  level: number,
  used: number,
  type: Track = 'character',
  classic = false,
) {
  if (base <= 0) return 0
  const full = type === 'character' && !classic ? rules.climb.dailyFull : rules.climb.trackFull
  const effective = (n: number) => (n <= full ? n : full + full * ((n - full) / n))
  return Math.max(
    1,
    Math.round(((effective(used + base) - effective(used)) * rates(level, type).earn) / 100),
  )
}
// Version 4 is tuned for three standard sessions per week. These are fixed
// benchmarks, independent of the size of a player-configured quest reward.
const reference: Record<Branch, number> = {
  physical: 60,
  knowledge: 25,
  mental: 15,
  discipline: 30,
  career: 30,
  financial: 15,
  family: 15,
}
const shares: Record<string, number> = {
  'physical/Strength': 30,
  'physical/Endurance': 30,
  'knowledge/Reading': 25,
  'knowledge/Memory': 20,
  'mental/Self-reflection': 15,
  'mental/Mindfulness': 15,
  'discipline/Focus': 30,
  'career/Game development': 30,
  'financial/Budgeting': 15,
  'family/Family time': 15,
}
export function referenceXP(b: Branch, skill?: string) {
  return skill ? (shares[b + '/' + skill] ?? 10) : reference[b]
}
export const subjectReference = 20
export type Pace = { standard: number; oldThrough: number }
export const priorPace: Pace = { standard: 0, oldThrough: Infinity }
export function requirement(
  level: number,
  type: 'character' | 'attribute' | 'skill' = 'character',
  legacyThrough = 1,
  pace?: Pace,
) {
  if (type !== 'character' && pace && level <= pace.oldThrough) {
    // Versions 1–2 used a linear curve. Version 3 added two increases.
    const attr = type === 'attribute'
    const extra =
      level <= legacyThrough
        ? 0
        : (attr ? 6 : 2) * (Math.max(0, level - 10) + Math.max(0, level - 40))
    return 100 + (attr ? 30 : 15) * (level - 1) + extra
  }
  const { base, step } = rules[type]
  const price =
    type === 'character' && level <= (pace?.oldThrough ?? 0) ? rules.character.classicBase : base
  let need = price + step * (level - 1)
  if (type !== 'character' || level > legacyThrough)
    for (const { after, extra } of curve(type).steps) need += extra * Math.max(0, level - after)
  return type === 'character' || !pace
    ? need
    : Math.round((need * pace.standard) / rules[type].reference)
}
export function progress(
  xp: number,
  type: 'character' | 'attribute' | 'skill' = 'character',
  legacyThrough = 1,
  pace?: Pace,
) {
  const { cap } = rules[type]
  let level = 1,
    within = xp
  let need = requirement(level, type, legacyThrough, pace)
  while (level < cap && within >= need) {
    within -= need
    need = requirement(++level, type, legacyThrough, pace)
  }
  return {
    level,
    // Max-level bars display as full even at the exact level threshold.
    aboveFloor: within,
    within: level === cap ? need : within,
    need,
    ratio: level === cap ? 1 : within / need,
    rank: rank(level),
    max: level === cap,
  }
}
export const tiers = ['Minor', 'Standard', 'Important', 'Major', 'Critical'] as const
export type Tier = (typeof tiers)[number]
const tierPrices: Record<Tier, number> = {
  Minor: 5,
  Standard: 15,
  Important: 30,
  Major: 75,
  Critical: 150,
}
export function tierLoss(mode: Mode, tier: Tier, level: number, prior = 0) {
  const base = tierPrices[tier] * (mode === 'Casual' ? 0 : mode === 'Hardcore' ? 2 : 1)
  return Math.round(((base * rates(level).loss) / 100) * (1 + Math.min(prior, 4) / 4))
}
export function sharesOfLoss(cost: number) {
  return { attribute: Math.round(cost / 2), skill: Math.round(cost / 4) }
}
