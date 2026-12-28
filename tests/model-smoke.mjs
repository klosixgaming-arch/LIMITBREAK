import { generate } from '../server/planner.mjs'
console.time('generation')
const plan = await generate(
  'Goal: Create a playable demo of my haunted mansion game.\nPlayer constraints: Solo developer, four hours per week. Build a short escape room in Godot.',
)
console.log(JSON.stringify(plan, null, 2))
console.timeEnd('generation')
