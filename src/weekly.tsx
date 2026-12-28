import { useState } from 'react'
import { Dumbbell, ChevronRight, ShieldCheck } from 'lucide-react'
import {
  weeklyDraft,
  trainingDescription,
  recoveryWeek,
  currentRun,
  validDay,
  type Plan,
  type Run,
} from './missions.ts'
import { shift, week, resting, day } from './engine.ts'
import { workoutLoss } from './rules.ts'
import { Dialog, type UI } from './ui.tsx'
import { LossPreview } from './importance.tsx'

export function WeeklyLink({ ui }: { ui: UI }) {
  const plan = ui.save.plans.find((p) => p.weeklyTraining && p.status !== 'Archived')
  const run = plan && currentRun(plan)
  return (
    <button
      className="meal-link weekly-link"
      onClick={() => (plan ? ui.open('plan', plan.id) : ui.open('weeklyTraining'))}
    >
      <Dumbbell size={22} />
      <span className="grow">
        Weekly workout goal
        <small>
          {!plan
            ? '3 days · Critical · Review commitment'
            : plan.status === 'Paused'
              ? 'Paused · Review goal'
              : run
                ? run.checks.length + ' / 3 days · Due ' + run.due
                : (plan.runs.at(-1)?.result ?? 'Starts ' + plan.start)}
        </small>
      </span>
      <ChevronRight size={17} />
    </button>
  )
}
export function WeeklyGoal({ ui }: { ui: UI }) {
  const [draft] = useState(() => weeklyDraft(ui.today))
  const [start, setStart] = useState(ui.today)
  const [skill, choose] = useState('Strength')
  const [required, toggle] = useState(false)
  const { p } = ui
  const raw = workoutLoss(p.mode)
  const loss = Math.min(raw, p.weekCap)
  const grace = Math.max(24, p.grace)
  const valid = validDay(start) && start >= ui.today
  const due = valid ? shift(start, 6) : ''
  const expiry = valid
    ? day(new Date(+new Date(shift(start, 7) + 'T00:00:00') + grace * 3600000))
    : ''
  const covered = valid && (recoveryWeek(p, { key: start, due }) || resting(p, expiry))
  return (
    <Dialog title="Weekly workout goal" close={ui.close}>
      <div className="stack">
        <span className="eyebrow">Critical · Physical · Weekly</span>
        <h3>Train 3 days a week</h3>
        <p>{trainingDescription}</p>
        <label>
          First day
          <input
            type="date"
            min={ui.today}
            value={start}
            onChange={(e) => {
              setStart(e.target.value)
              toggle(false)
            }}
          />
        </label>
        <div className="options">
          <button
            onClick={() => {
              setStart(ui.today)
              toggle(false)
            }}
          >
            Start today
          </button>
          <button
            onClick={() => {
              setStart(shift(week(ui.today), 7))
              toggle(false)
            }}
          >
            Next Monday
          </button>
        </div>
        {valid && (
          <small>
            First week · {start} through {due}. Any three days count, including workouts already
            logged on your start date.
          </small>
        )}
        <label>
          Associated skill
          <select
            value={skill}
            onChange={(e) => {
              choose(e.target.value)
              toggle(false)
            }}
          >
            <option>Strength</option>
            <option>Endurance</option>
          </select>
        </label>
        <div className="note">
          {loss ? (
            <LossPreview loss={loss} maximum={loss} raw={raw} />
          ) : (
            <b>No XP loss with your current settings.</b>
          )}
          <p>
            One charge after {grace}h grace if you log fewer than three days. The workout price
            stays flat. Only your available XP and the remaining weekly cap of {p.weekCap} XP can
            reduce it.
          </p>
          {covered && <p>Planned rest protects your first week.</p>}
        </div>
        <p>
          Ill, injured or recovering? Excuse the week before grace ends, or pause for longer breaks.
          Planned rest overlapping the week also protects it.
        </p>
        <label className="toggle">
          <input type="checkbox" checked={required} onChange={(e) => toggle(e.target.checked)} />
          Make this weekly goal required
        </label>
        <button
          className="primary"
          disabled={!valid || !required}
          onClick={() => ui.run({ type: 'publish', draft: { ...draft, start, skill } })}
        >
          Accept Critical goal
        </button>
        <button className="secondary" onClick={ui.close}>
          Cancel
        </button>
      </div>
    </Dialog>
  )
}
export function WeeklyProgress({ ui, p, r }: { ui: UI; p: Plan; r: Run }) {
  const [confirm, set] = useState('')
  return (
    <section className="stack">
      <strong>
        {r.checks.length} / 3 training days · {r.key} – {r.due}
      </strong>
      <div className="week-marks">
        {Array.from({ length: 7 }, (_, i) => {
          const d = shift(r.key, i)
          return (
            <span
              key={d}
              className={r.checks.includes(d) ? 'trained' : ''}
              aria-label={d + (r.checks.includes(d) ? ' counted' : '')}
            >
              {new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' })}
              <b>{r.checks.includes(d) ? '✓' : Number(d.slice(-2))}</b>
            </span>
          )
        })}
      </div>
      {r.result === 'Open' && (
        <>
          {recoveryWeek(ui.p, r) && <small>Planned rest protects this week.</small>}
          {r.due >= ui.today ? (
            <button className="primary" onClick={() => ui.go('Training')}>
              Open Training hall
            </button>
          ) : (
            <p>
              Grace period. New workouts count toward the new week. You can still excuse this one.
            </p>
          )}
          {confirm === r.key ? (
            <div className="stack note">
              <p>
                Excuse {r.key} through {r.due} for illness, injury or recovery? No XP loss or streak
                reset. Your workouts stay logged.
              </p>
              <button
                className="secondary"
                onClick={() =>
                  ui.run({ type: 'defer', id: p.id, revision: p.revision, key: r.key })
                }
              >
                Confirm exemption
              </button>
              <button className="textbtn" onClick={() => set('')}>
                Cancel
              </button>
            </div>
          ) : (
            <button className="secondary" onClick={() => set(r.key)}>
              <ShieldCheck size={18} />
              Excuse this week
            </button>
          )}
          <small>For illness, injury or recovery. Pause below for a longer break.</small>
        </>
      )}
    </section>
  )
}
