import { useState } from 'react'
import { ChevronRight, Utensils, GlassWater, Check, Leaf } from 'lucide-react'
import {
  distribution,
  nutritionChoices,
  nutritionSkill,
  nutritionStatus,
  type NutritionChoice,
} from './engine.ts'
import { healthyEating, nutritionReward } from './rules.ts'
import { Dialog, type UI } from './ui.tsx'
export function NutritionAmounts({
  character,
  physical,
  skill,
}: {
  character: number
  physical: number
  skill: number
}) {
  return (
    <div className="check-costs">
      {Object.entries({ Character: character, Physical: physical, [nutritionSkill]: skill }).map(
        ([label, n]) => (
          <div className="between" key={label}>
            <strong>{label}</strong>
            <b className={n < 0 ? 'loss' : 'gold'}>
              {n < 0 ? '−' + Math.abs(n) : n > 0 ? '+' + n : 0} XP
            </b>
          </div>
        ),
      )}
    </div>
  )
}

export function NutritionLink({ ui }: { ui: UI }) {
  const { current } = nutritionStatus(ui.save, ui.today)
  const count = ui.save.realm.foods?.filter((x) => x.date === ui.today).length ?? 0
  return (
    <>
      <button className="meal-link" onClick={() => ui.go('Food log')}>
        <Utensils size={20} />
        <span className="grow">
          Food log
          <small>
            {count
              ? count + (count === 1 ? ' entry' : ' entries') + ' today · View diary'
              : 'Track meals, drinks & portions'}
          </small>
        </span>
        <ChevronRight size={18} />
      </button>
      <button className="food-link" onClick={() => ui.open('nutrition')}>
        <GlassWater size={20} />
        <span className="grow">
          Off-goal check-in
          <small>{current ? 'Checked in today · View XP' : 'Food or drink · Review XP cost'}</small>
        </span>
        {current && <Check size={18} />}
        <ChevronRight size={18} />
      </button>
    </>
  )
}

export function NutritionCheck({ ui }: { ui: UI }) {
  const [choice, pick] = useState<NutritionChoice>()
  const { current, cost, physicalCost, skillCost, reason } = nutritionStatus(ui.save, ui.today)
  return (
    <Dialog title="Off-goal check-in" close={ui.close}>
      <div className="stack">
        <span className="eyebrow">Nutrition check-in · Today</span>
        {current ? (
          <>
            <h3>{current.nutrition}</h3>
            <div className="note">
              <NutritionAmounts
                character={current.xp}
                physical={current.axp}
                skill={current.skills[nutritionSkill] ?? 0}
              />
            </div>
            <p>
              Today’s check-in is saved. Food and drinks share one daily XP adjustment. To change
              it, undo the entry first.
            </p>
            <button className="secondary" onClick={() => ui.open('undo', current.id)}>
              Undo check-in
            </button>
            <button className="primary" onClick={ui.close}>
              Done
            </button>
          </>
        ) : (
          <>
            <p>
              If a food or drink choice fell outside a goal you set for yourself, you can record it
              here. You decide what counts.
            </p>
            <div className="food-choices" role="group" aria-label="What would you like to log?">
              {nutritionChoices.map((x) => (
                <button key={x} aria-pressed={choice === x} onClick={() => pick(x)}>
                  <span>
                    {x !== 'Drink' && <Utensils size={20} />}
                    {x !== 'Food' && <GlassWater size={20} />}
                  </span>
                  {x}
                </button>
              ))}
            </div>
            <div className="note">
              <NutritionAmounts character={-cost} physical={-physicalCost} skill={-skillCost} />
              {reason && <p>{reason} · No XP loss.</p>}
              <p>One off-goal check-in per day. Levels, coins and streaks are protected.</p>
            </div>
            <small>Logging meals never costs XP. You can undo a check-in in XP history.</small>
            <button
              className="primary"
              disabled={!choice}
              onClick={() =>
                choice &&
                ui.run({ type: 'nutrition', day: ui.today, cost, physicalCost, skillCost, choice })
              }
            >
              Confirm check-in
            </button>
            <button className="secondary" onClick={ui.close}>
              Cancel
            </button>
          </>
        )}
      </div>
    </Dialog>
  )
}
export function DailyNutrition({ ui }: { ui: UI }) {
  const reward = ui.awards.find((e) => nutritionReward(e.item))
  const { cost, current } = nutritionStatus(ui.save, ui.today)
  return (
    <section className="daily-nutrition" aria-label="Today's nutrition check-ins">
      <div className="between">
        <span className="eyebrow">Today · Optional check-ins</span>
      </div>
      <div className="dates">
        <button className="meal-link" onClick={() => ui.open('healthy')}>
          {reward ? <Check size={18} /> : <Leaf size={18} />}
          <span className="grow">
            {reward && reward.item !== healthyEating.id ? 'Nutrition practice' : 'Healthy eating'}
            <small>
              {reward
                ? 'Saved · +' + reward.xp + ' XP'
                : '+' + ui.reward(healthyEating.xp) + ' XP · Once daily'}
            </small>
          </span>
        </button>
        <button className="food-link" onClick={() => ui.open('nutrition')}>
          {current ? <Check size={18} /> : <GlassWater size={18} />}
          <span className="grow">
            Off goal
            <small>
              {current
                ? 'Saved · ' + current.xp + ' XP'
                : (cost ? '−' + cost : '0') + ' XP · Review'}
            </small>
          </span>
        </button>
      </div>
      <small>Logging meals and drinks alone never changes XP.</small>
    </section>
  )
}

export function HealthyCheck({ ui }: { ui: UI }) {
  const reward = ui.awards.find((e) => nutritionReward(e.item))
  const { axp, skills } = distribution(
    ui.t,
    'physical',
    [nutritionSkill],
    healthyEating.xp,
    ui.trackUsed,
  )
  const prep = reward && reward.item !== healthyEating.id
  return (
    <Dialog title={prep ? 'Nutrition habits' : 'Healthy eating'} close={ui.close}>
      <div className="stack">
        <span className="eyebrow">Today · Daily reward</span>
        <p>
          {prep
            ? 'You already earned today’s reward through Nutrition habits practice.'
            : reward
              ? 'Your healthy eating check-in is saved.'
              : 'Did your eating today meet a nutrition goal you set for yourself? You decide what counts.'}
        </p>
        <div className="note">
          <NutritionAmounts
            character={reward?.xp ?? ui.reward(healthyEating.xp)}
            physical={reward?.axp ?? axp}
            skill={reward?.skills[nutritionSkill] ?? skills[nutritionSkill]}
          />
        </div>
        <small>
          One reward per day, shared with Nutrition habits practice. No meal details required.
        </small>
        {reward ? (
          <>
            <button className="secondary" onClick={() => ui.open('undo', reward.id)}>
              Undo reward
            </button>
            <button className="primary" onClick={ui.close}>
              Done
            </button>
          </>
        ) : (
          <>
            <button
              className="primary"
              onClick={() =>
                ui.run({
                  type: 'log',
                  item: healthyEating.id,
                  source: ui.today + '/' + healthyEating.id,
                })
              }
            >
              Confirm healthy eating
            </button>
            <button className="secondary" onClick={ui.close}>
              Cancel
            </button>
          </>
        )}
      </div>
    </Dialog>
  )
}
