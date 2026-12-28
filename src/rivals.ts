import { active, week, type Save } from './engine.ts'
import { validDay } from './missions.ts'

export type Rival = { name: string; score: number; start: string }
const normalize = (name: string) => name.trim().normalize('NFC').toLowerCase()
export const samePlayer = (a: string, b: string) => normalize(a) === normalize(b)
export function validRival(x: Rival) {
  return (
    !!x &&
    typeof x.name === 'string' &&
    x.name === x.name.trim() &&
    /^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._'’-]{0,23}$/u.test(x.name) &&
    validDay(x.start) &&
    week(x.start) === x.start &&
    Number.isSafeInteger(x.score) &&
    Math.abs(x.score) <= 999999999
  )
}
export function scoreCode(r: Rival) {
  if (!validRival(r))
    throw Error('Use a nickname starting with a letter or number, up to 24 characters.')
  return ['LB1', r.start, r.score, r.name].join(':')
}
export function parseScore(value: string, today: string) {
  const code =
    value
      .split(/\r?\n/)
      .map((x) => x.trim())
      .find((x) => x.startsWith('LB1:')) ?? ''
  const [, start, points, name] = code.split(':')
  const r = { start, score: Number(points), name }
  if (!validRival(r) || scoreCode(r) !== code) throw Error('Paste a complete LB1 score code.')
  if (start !== week(today))
    throw Error('This score is for a different week. Ask for a fresh code.')
  return r
}
// Count live awards and losses by their original activity date so correcting last week's
// entries cannot earn points in the current competition.
export function weeklyScore(s: Save, today: string) {
  const start = week(today)
  return active(s).reduce(
    (n, e) =>
      e.day >= start && e.day <= today && ['award', 'penalty', 'nutrition'].includes(e.kind)
        ? n + e.xp
        : n,
    0,
  )
}
export function rankWeek(s: Save, today: string) {
  const start = week(today)
  const others = (s.realm.rivals ?? [])
    .filter((x) => x.start === start)
    .map((r) => ({ ...r, self: false }))
  const rows = [{ name: 'You', start, self: true, score: weeklyScore(s, today) }, ...others].sort(
    (a, b) => b.score - a.score,
  )
  let rank = 1
  return rows.map((row, i) => {
    if (i && rows[i - 1].score !== row.score) rank = i + 1
    return { ...row, rank }
  })
}
