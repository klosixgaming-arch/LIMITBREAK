import { progress, earned, rates, requirement } from '../src/rules.ts'
const targets = [5, 10, 25, 50, 100]
for (const tasks of [[25, 30, 15, 20, 10], [60, 25, 15, 30, 30, 20, 10, 10], [500], [2500, 2500]]) {
  const dates = []
  let xp = 0,
    days = 0,
    goal = 0
  while (goal < targets.length) {
    days++
    let used = 0
    for (const task of tasks) {
      xp += earned(task, progress(xp).level, used)
      used += task
    }
    if (progress(xp).level >= targets[goal]) {
      dates.push(days)
      goal++
    }
  }
  console.log(tasks.join('+'), 'days to levels 5/10/25/50/100:', dates)
}
for (const n of [1, ...targets]) console.log(n, requirement(n), rates(n))
