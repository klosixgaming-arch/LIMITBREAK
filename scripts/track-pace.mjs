import { activity, branches, keys, referenceXP, subjectReference, earned } from '../src/rules.ts'
import { distribution, track, subjectTrack, skillKey, totals } from '../src/engine.ts'
import { pathToFileURL } from 'node:url'
const year = 365.2425 / 7
const start = () => ({ ...totals([]), attrs: {}, skills: {}, subjects: {} })
function simulate(name, state, session) {
  const goals = [10, 25, 50, 75, 100]
  const days = []
  for (let n = 1; n <= 5000; n++) {
    session()
    while (goals.length && state().level >= goals[0]) {
      days.push(n)
      goals.shift()
    }
    if (!goals.length) return { name, days, years: n / (3 * year) }
  }
  throw Error('No progress for ' + name)
}
export function benchmarks() {
  const result = []
  for (const b of keys) {
    for (const skill of [undefined, ...branches[b]]) {
      const balances = start(),
        standard = referenceXP(b, skill)
      const list = skill ? [skill] : [branches[b][0]]
      result.push(
        simulate(
          b + (skill ? '/' + skill : ''),
          () => track(balances, b, skill),
          () => {
            const gain = distribution(balances, b, list, standard, 0)
            balances.attrs[b] = (balances.attrs[b] ?? 0) + gain.axp
            const k = skillKey(b, list[0])
            balances.skills[k] = (balances.skills[k] ?? 0) + gain.skills[list[0]]
          },
        ),
      )
    }
  }
  const t = start(),
    state = () => subjectTrack(t, 'custom')
  result.push(
    simulate('knowledge/custom', state, () => {
      t.subjects['subject/custom'] =
        (t.subjects['subject/custom'] ?? 0) + earned(subjectReference, state().level, 0, 'skill')
    }),
  )
  return result
}
export function training() {
  const t = start(),
    a = activity('workout')
  return simulate(
    'Physical',
    () => track(t, 'physical'),
    () => {
      const gain = distribution(t, a.branch, a.skills, a.xp, 0)
      t.attrs.physical = (t.attrs.physical ?? 0) + gain.axp
      for (const name of a.skills) {
        const k = skillKey(a.branch, name)
        t.skills[k] = (t.skills[k] ?? 0) + gain.skills[name]
      }
    },
  )
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log('Three sessions each week. Counts at 10, 25, 50, 75 and 100.')
  for (const { name, days, years } of benchmarks())
    console.log(name, days.join(', '), years.toFixed(2), 'years')
  console.log('Workout split', training())
}
