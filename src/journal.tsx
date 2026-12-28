import { WeeklyLink, WeeklyProgress } from './weekly.tsx'
import { useState, useEffect } from 'react'
import {
  BadgeCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flag,
  Flame,
  FolderKanban,
  LockKeyhole,
  Map,
  Plus,
  Repeat2,
  Sparkles,
  Swords,
  Timer,
  Trophy,
} from 'lucide-react'
import { activity, names } from './rules.ts'
import { active, priorMisses, shift, week, resting, day } from './engine.ts'
import {
  currentRun,
  recoveryWeek,
  expires,
  nextTask,
  percentage,
  planRisk,
  planStreak,
  monthlyConsistency,
  requirements,
  scheduled,
  taskDone,
  type Plan,
  type Run,
} from './missions.ts'
import { Bar, Dialog, Glyph, Heading, tint, type UI } from './ui.tsx'
import { Fold } from './editor.tsx'

const completed = (p: Plan) => p.rhythm === 'Once' && p.runs.some((r) => r.result === 'Completed')
const last = (p: Plan) => p.runs.at(-1)
const format = (s: string) =>
  new Date(s + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
const priority = { High: 0, Normal: 1, Low: 2 }
export function ordered(ui: UI) {
  return ui.save.plans
    .slice()
    .sort(
      (a, b) =>
        Number(!!currentRun(b)) - Number(!!currentRun(a)) ||
        priority[a.priority] - priority[b.priority] ||
        (currentRun(a)?.due || 'z').localeCompare(currentRun(b)?.due || 'z') ||
        a.title.localeCompare(b.title),
    )
}
function taskTree(p: Plan, r: Run, ui: UI, parent = '', depth = 0): React.ReactNode {
  return p.tasks
    .filter((t) => t.parent === parent)
    .map((t) => {
      const group = p.tasks.some((x) => x.parent === t.id)
      const done = taskDone(p, r, t)
      const waiting = requirements(p, t).filter((id) => !r.checks.includes(id))
      const blocked = waiting.length > 0
      const lines = (
        <span className="grow">
          <strong>
            {t.milestone && <Flag size={14} />} {t.title}
          </strong>
          <small>
            {[t.priority, t.due, t.minutes ? t.minutes + ' min' : ''].filter(Boolean).join(' · ')}
          </small>
          {t.notes && <small className="pre">{t.notes}</small>}
          {blocked && (
            <small>
              Needs {waiting.map((id) => p.tasks.find((x) => x.id === id)?.title).join(', ')}
            </small>
          )}
        </span>
      )
      return (
        <div className={'quest-node' + (depth > 0 && depth < 4 ? ' indent' : '')} key={t.id}>
          {group ? (
            <div className="flex">
              {done ? <BadgeCheck className="gold" size={18} /> : <Flag size={17} />}
              {lines}
            </div>
          ) : (
            <button
              className="wide"
              aria-pressed={done}
              disabled={
                ui.save.training.programs.some((x) => x.quest === p.id) ||
                blocked ||
                p.status !== 'Active' ||
                r.result !== 'Open'
              }
              onClick={() =>
                ui.run({ type: 'check', id: p.id, revision: p.revision, key: r.key, task: t.id })
              }
            >
              {blocked ? (
                <LockKeyhole size={17} />
              ) : (
                <span className="check">{done && <Check size={15} />}</span>
              )}
              {lines}
            </button>
          )}
          {group && taskTree(p, r, ui, t.id, depth + 1)}
        </div>
      )
    })
}
export function PlanDetail({ ui, p }: { ui: UI; p: Plan }) {
  const [choice, pick] = useState(''),
    [due, setDue] = useState('')
  const open = p.runs.filter((r) => r.result === 'Open')
  const r = open.find((r) => r.key === choice) ?? currentRun(p)
  const displayed = r ?? last(p)
  const pc = percentage(p, displayed)
  const next = r && nextTask(p, r.checks)
  const prior = priorMisses(ui.save.ledger, r?.due ?? '', { planId: p.id })
  const risk = planRisk(p, ui.p, ui.level.level, prior)
  const month = monthlyConsistency(p, ui.today)
  const { streak, best, total } = planStreak(p)
  const base =
    r &&
    p.link &&
    active(ui.save).find(
      (e) =>
        e.kind === 'award' &&
        e.item === p.link &&
        e.day >= r.key &&
        !p.runs.some((x) => x.base === e.id),
    )
  const pending = r && p.link && !base
  const program = ui.save.training.programs.find((x) => x.quest === p.id)
  const version = { id: p.id, revision: p.revision }
  const status = (status: Plan['status']) => ui.run({ type: 'status', ...version, status })
  return (
    <Dialog title={p.title} close={ui.close}>
      <div className="stack detail" style={tint(p.branch)}>
        {p.image && <img className="cover" alt="Project cover" src={p.image} />}
        <div className="between">
          <span className="eyebrow">
            {p.tier && p.tier + ' · '}
            {p.category} · {p.kind}
          </span>
          {p.weeklyTraining ? (
            <b className="gold">3 days</b>
          ) : (
            <b className="gold">
              +
              {(!r && displayed?.tx
                ? ui.save.ledger.find((x) => x.id === displayed.tx)?.xp
                : undefined) ?? ui.reward(p.xp, pending ? activity(p.link).xp : 0)}{' '}
              XP
            </b>
          )}
        </div>
        <div className="flex">
          <Glyph b={p.branch} />
          <div>
            <strong>{p.skill}</strong>
            <small>
              {names[p.branch]} · {p.priority} priority · {p.difficulty}
            </small>
          </div>
        </div>
        {p.description && <p className="pre">{p.description}</p>}
        <div className="between">
          <b>
            {p.status === 'Active'
              ? r
                ? pc === 100
                  ? 'Ready to finish'
                  : 'In progress'
                : (displayed?.result ?? 'Scheduled')
              : p.status}
          </b>
          <strong>{pc}%</strong>
        </div>
        <Bar value={pc / 100} />
        <small>
          {p.tier && p.tier + ' importance · '}
          {p.rhythm} {p.kind === 'Habit' ? '· ' + p.routine : ''} ·{' '}
          {p.required ? 'Required' : 'Optional'} ·{' '}
          {p.weeklyTraining
            ? 'Workout history'
            : p.link
              ? 'Linked to ' + activity(p.link).label
              : 'Independent'}
          {p.coins ? ' · +' + p.coins + ' extra coins' : ''}
        </small>
        {p.rhythm !== 'Once' && (
          <small>
            This month · {month.completed} completed · {month.missed} missed
          </small>
        )}
        {p.rhythm !== 'Once' && (
          <div className="flex gold">
            <Flame size={18} />
            {ui.p.streaks && (
              <strong>
                {streak} streak · {best} best
              </strong>
            )}
            <span>{total} completed</span>
          </div>
        )}
        {p.kind === 'Habit' && best >= 3 && (
          <p className="flex gold">
            <Trophy size={19} />
            Consistency milestone · {[3, 7, 14, 30, 60, 100].filter((n) => n <= best).at(-1)} in a
            row
          </p>
        )}
        {open.length > 1 && (
          <label>
            Open occurrence
            <select
              value={r?.key}
              onChange={(e) => {
                pick(e.target.value)
                setDue('')
              }}
            >
              {open.map((x) => (
                <option key={x.key} value={x.key}>
                  {x.key} · due {x.due}
                </option>
              ))}
            </select>
          </label>
        )}
        {r && (
          <div className="note">
            {r.due
              ? 'Due ' + r.due + ' · Grace ends ' + new Date(expires(p, r)).toLocaleString()
              : 'No deadline'}
            <small>
              {risk &&
              !(p.weeklyTraining && recoveryWeek(ui.p, r)) &&
              !resting(ui.p, r.due) &&
              !resting(ui.p, r.key) &&
              !resting(ui.p, day(new Date(expires(p, r))))
                ? 'Up to −' +
                  risk +
                  (p.weeklyTraining ? ' XP · Weekly cap only' : ' XP for a miss at your level')
                : 'No XP penalty'}
            </small>
          </div>
        )}
        {p.status === 'Active' && next && (
          <div className="entry">
            <span className="eyebrow">Next action</span>
            <p>{next.title}</p>
          </div>
        )}
        {!!p.tasks.length && (
          <div>
            <h3>Objectives</h3>
            {taskTree(p, displayed ?? { result: 'Excused', checks: [], key: '', due: '' }, ui)}
          </div>
        )}
        {p.weeklyTraining && displayed && <WeeklyProgress ui={ui} p={p} r={displayed} />}
        {!p.weeklyTraining && p.status === 'Active' && r && (
          <>
            {pending && (
              <small>
                Log {activity(p.link).label} first. A single log can’t be reused for another
                occurrence of this plan.
              </small>
            )}
            <button
              className="primary"
              disabled={
                (!!p.tasks.length && pc < 100) ||
                (!!pending && ui.awards.some((e) => e.item === p.link))
              }
              onClick={() =>
                pending && p.link === 'family'
                  ? ui.open('familyTime', '', { ...version, key: r.key })
                  : pending
                    ? ui.run({
                        type: 'log',
                        item: p.link,
                        source: ui.today + '/' + p.link,
                        target: { ...version, key: r.key },
                      })
                    : ui.run({ type: 'finish', ...version, key: r.key })
              }
            >
              <Check size={18} />
              {pending
                ? 'Log activity & finish'
                : p.avoid
                  ? 'Record check-in'
                  : 'Complete ' + p.kind.toLowerCase()}
            </button>
            {!program && (
              <Fold title="Reschedule or excuse">
                <label>
                  New deadline
                  <input
                    type="date"
                    min={ui.today}
                    value={due}
                    onChange={(e) => setDue(e.target.value)}
                  />
                </label>
                <button
                  className="secondary"
                  disabled={!due || due < ui.today}
                  onClick={() => ui.run({ type: 'defer', ...version, key: r.key, due })}
                >
                  Move deadline
                </button>
                <button
                  className="secondary"
                  onClick={() => ui.run({ type: 'defer', ...version, key: r.key })}
                >
                  Excuse this occurrence
                </button>
              </Fold>
            )}
          </>
        )}
        {p.notes && <p className="pre">{p.notes}</p>}
        {p.files.map((f, i) => (
          <a className="gold" download={f.name} href={f.data} key={i}>
            Download {f.name}
          </a>
        ))}
        <Fold title="Progress history">
          {p.runs
            .filter((x) => x.result !== 'Open')
            .slice()
            .reverse()
            .map((x) => (
              <div key={x.key} className="between">
                <small>
                  {x.key} · {x.result} · {x.percent}%
                </small>
                {x.tx && (
                  <button className="textbtn" onClick={() => ui.open('undo', x.tx)}>
                    Undo
                  </button>
                )}
              </div>
            ))}
          {p.events
            .slice()
            .reverse()
            .map((e, i) => (
              <div className="entry" key={i}>
                <small>{new Date(e.at).toLocaleString()}</small>
                {e.message}
              </div>
            ))}
        </Fold>
        {program && (
          <button className="secondary" onClick={() => ui.go('Training')}>
            Open Training hall
          </button>
        )}
        {!p.weeklyTraining && !program && !completed(p) && (
          <button className="secondary" onClick={() => ui.open('editPlan', p.id)}>
            Edit {p.kind.toLowerCase()}
          </button>
        )}
        {!program && p.status === 'Active' && !completed(p) && (
          <button className="secondary" onClick={() => status('Paused')}>
            Pause
          </button>
        )}
        {!program && p.status !== 'Active' && (
          <button className="secondary" onClick={() => status('Active')}>
            Resume
          </button>
        )}
        {!program && p.status !== 'Archived' && (
          <button className="danger" onClick={() => status('Archived')}>
            Archive
          </button>
        )}
        {p.rhythm !== 'Once' && (
          <small>
            Pausing or archiving excuses unfinished occurrences. Resume to start again on the next
            scheduled date.
          </small>
        )}
      </div>
    </Dialog>
  )
}
export function QuestRow({ p, ui }: { p: Plan; ui: UI }) {
  const r = currentRun(p),
    pc = percentage(p, r ?? last(p))
  const status =
    p.status !== 'Active'
      ? p.status
      : r
        ? pc === 100
          ? 'Ready to finish'
          : r.due
            ? 'Due ' + format(r.due)
            : 'In progress'
        : (last(p)?.result ?? 'Starts ' + format(p.start))
  return (
    <button className="questrow" style={tint(p.branch)} onClick={() => ui.open('plan', p.id)}>
      {p.image ? (
        <img src={p.image} alt="" />
      ) : (
        <span className="glyph">
          <Glyph b={p.branch} size={21} />
        </span>
      )}
      <span className="grow">
        <small>
          {p.tier && p.tier + ' · '}
          {p.category} · {p.kind === 'Habit' ? p.routine : p.priority + ' priority'}
        </small>
        <strong>{p.title}</strong>
        <small>
          {status}
          {p.required ? ' · Required' : ''}
          {ui.p.streaks && p.kind === 'Habit' ? ' · ' + planStreak(p).streak + ' streak' : ''}
        </small>
        {(!!p.tasks.length || p.weeklyTraining) && <Bar value={pc / 100} />}
      </span>
      <span className="gold">
        {p.weeklyTraining ? (
          ((r ?? last(p))?.checks.length ?? 0) + '/3'
        ) : pc === 100 && !r ? (
          <Check size={18} />
        ) : p.tasks.length ? (
          pc + '%'
        ) : (
          '+' + ui.reward(p.xp) + ' XP'
        )}
      </span>
      <ChevronRight size={16} />
    </button>
  )
}
export function HomePlans(ui: UI) {
  const list = ordered(ui).filter(
    (p) => p.status === 'Active' && !completed(p) && (currentRun(p) || p.start > ui.today),
  )
  if (!list.length) return null
  return (
    <section className="panel homeplans">
      <Heading
        action={
          <button className="textbtn" onClick={() => ui.go('Quests')}>
            Quest log <ChevronRight size={16} />
          </button>
        }
      >
        <Swords size={20} />
        Active quests
      </Heading>
      {list.slice(0, 5).map((p) => (
        <QuestRow key={p.id} p={p} ui={ui} />
      ))}
    </section>
  )
}
function Calendar(ui: UI) {
  const [date, set] = useState(ui.today)
  const start = week(date)
  const items = (d: string) =>
    ordered(ui).filter(
      (p) =>
        p.status !== 'Archived' &&
        (p.runs.some((x) => x.due === d || x.key === d) ||
          p.tasks.some((t) => t.due === d) ||
          (p.status === 'Active' && d > ui.today && scheduled(p, d)) ||
          p.due === d),
    )
  const dates = Array.from({ length: 7 }, (_, i) => shift(start, i))
  const all = items(date)
  return (
    <section className="panel stack week">
      <div className="between">
        <button className="icon" aria-label="Previous week" onClick={() => set(shift(date, -7))}>
          <ChevronLeft />
        </button>
        <h2>
          {format(start)} – {format(dates[6])}
        </h2>
        <button className="icon" aria-label="Next week" onClick={() => set(shift(date, 7))}>
          <ChevronRight />
        </button>
      </div>
      <div className="dayselect">
        {dates.map((d, i) => (
          <button key={d} aria-pressed={d === date} onClick={() => set(d)}>
            <small>{['M', 'T', 'W', 'T', 'F', 'S', 'S'][i]}</small>
            {+d.slice(-2)}
            <i className={items(d).length ? 'marked' : ''} />
          </button>
        ))}
      </div>
      <div className="between">
        <strong>
          {date} {resting(ui.p, date) && ' · Rest'}
        </strong>
        <button className="textbtn" onClick={() => set(ui.today)}>
          Today
        </button>
      </div>
      {all.map((p) => (
        <div key={p.id}>
          <QuestRow p={p} ui={ui} />
          <small>
            {p.runs.find((x) => x.key === date || x.due === date)?.result ?? 'Scheduled'}{' '}
            {p.tasks.filter((t) => t.due === date).map((x) => ' · ' + x.title)}
          </small>
        </div>
      ))}
      {ui.openQuests
        .filter((q) => q.due === date)
        .map((q) => (
          <button key={q.id} className="secondary" onClick={() => ui.open('manage', q.id)}>
            {activity(q.item).label}
          </button>
        ))}
      {!all.length && !ui.openQuests.some((q) => q.due === date) && (
        <p>No deadlines or routines on this date.</p>
      )}
      <button
        className="secondary"
        onClick={() => ui.open('compose', 'Quest/' + date)}
        disabled={date < ui.today}
      >
        Plan for {format(date)}
      </button>
    </section>
  )
}
function GoalMap(ui: UI) {
  const list = ordered(ui).filter(
    (p) =>
      p.status !== 'Archived' &&
      (p.kind === 'Project' || p.category === 'Main' || p.category === 'Boss'),
  )
  return (
    <section className="panel stack">
      <h2>
        <Map size={21} />
        Goal map
      </h2>
      {!list.length && <p>Projects, Main and Boss quests appear here with their milestones.</p>}
      {list.map((p) => {
        const r = currentRun(p) ?? last(p)
        const milestones = p.tasks.some((x) => x.milestone)
          ? p.tasks.filter((x) => x.milestone)
          : p.tasks.filter((x) => !x.parent)
        return (
          <div key={p.id} style={tint(p.branch)}>
            <QuestRow p={p} ui={ui} />
            <div className="tree">
              {milestones.map((t) => (
                <div className="node" key={t.id}>
                  <strong>
                    {r && taskDone(p, r, t) && '✓ '}
                    {t.title}
                  </strong>
                  <small>{t.due || t.priority + ' priority'}</small>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </section>
  )
}
const tabs = ['All', 'Projects', 'Habits', 'Calendar', 'Map', 'History']
export function Journal({ ui, children }: { ui: UI; children: React.ReactNode }) {
  const [tab, setTab] = useState('All'),
    [query, find] = useState(''),
    [filter, setFilter] = useState('All types')
  const list = ordered(ui).filter((p) =>
    tab === 'All'
      ? p.status !== 'Archived' && !completed(p)
      : tab === 'Projects'
        ? p.kind === 'Project' && p.status !== 'Archived'
        : tab === 'Habits'
          ? p.kind === 'Habit' && p.status !== 'Archived'
          : true,
  )
  const results = list.filter(
    (p) =>
      (filter === 'All types' || p.category === filter) &&
      [p.title, p.description, p.skill, ...p.tasks.map((x) => x.title)]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase()),
  )
  const today = active(ui.save).filter(
    (e) => e.kind === 'award' && (e.quest || e.planId) && e.day === ui.today,
  ).length
  const open = ui.save.plans.filter((p) => p.status === 'Active' && currentRun(p)).length
  return (
    <div className="journal stack">
      <div className="journal-banner">
        <div>
          <span className="eyebrow">
            <Swords size={18} />
            Quest journal
          </span>
          <h1>Quests</h1>
          <p>
            {open + ui.openQuests.length} active · {today} finished today
          </p>
        </div>
        <button className="primary" onClick={() => ui.open('compose', 'Quest')}>
          <Plus size={18} />
          New quest
        </button>
      </div>
      <div className="journal-actions">
        <button onClick={() => ui.open('compose', 'Project')}>
          <FolderKanban />
          New project
        </button>
        <button onClick={() => ui.open('compose', 'Habit')}>
          <Repeat2 />
          New habit
        </button>
        <button onClick={() => ui.go('AI')}>
          <Sparkles />
          Quest Builder
        </button>
        <button onClick={() => ui.open('focusTimer')}>
          <Timer />
          Focus timer
        </button>
      </div>
      {ui.p.enabled.includes('physical') && tab === 'All' && <WeeklyLink ui={ui} />}
      <div className="booktabs">
        {tabs.map((x) => (
          <button
            key={x}
            aria-pressed={tab === x}
            onClick={() => {
              setTab(x)
              find('')
              setFilter('All types')
            }}
          >
            {x}
          </button>
        ))}
      </div>
      {tab === 'Calendar' ? (
        <Calendar {...ui} />
      ) : tab === 'Map' ? (
        <GoalMap {...ui} />
      ) : (
        <>
          {!!list.length && (
            <section className="panel">
              <div className="searchbar">
                <input
                  type="search"
                  placeholder="Search quests"
                  aria-label="Search quests"
                  value={query}
                  onChange={(e) => find(e.target.value)}
                />
                <select
                  aria-label="Quest category"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  {['All types', ...new Set(list.map((x) => x.category))].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </div>
              {results.map((p) => (
                <div key={p.id}>
                  <QuestRow p={p} ui={ui} />
                  {tab === 'History' &&
                    p.runs
                      .filter((r) => r.result !== 'Open')
                      .slice()
                      .reverse()
                      .map((r) => (
                        <small key={r.key}>
                          {r.key} · {r.result} · {r.percent}%
                        </small>
                      ))}
                </div>
              ))}
              {!results.length && <p>No matches. Try a different title or category.</p>}
            </section>
          )}
          {!list.length && tab !== 'All' && (
            <section className="panel stack">
              <h2>{tab}</h2>
              <p>
                {tab === 'History'
                  ? 'Your saved quests and their outcomes will appear here.'
                  : tab === 'Projects'
                    ? 'Create a project to map milestones and track dependent tasks.'
                    : 'Create a daily, weekly or custom routine to track each check-in.'}
              </p>
            </section>
          )}
          {tab === 'All' && children}
        </>
      )}
    </div>
  )
}
export function FocusTimer(ui: UI) {
  const [minutes, setMinutes] = useState(25),
    [end, setEnd] = useState(() => Number(localStorage.getItem('lb-focus') || 0)),
    [now, tick] = useState(Date.now())
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])
  const left = Math.max(0, Math.ceil((end - now) / 1000))
  const change = (value: number) => {
    setEnd(value)
    localStorage.setItem('lb-focus', String(value))
  }
  return (
    <Dialog title="Focus timer" close={ui.close}>
      <div className="stack">
        <h1>
          <Clock3 className="gold" />
          {end ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : minutes + ':00'}
        </h1>
        {!end ? (
          <>
            <label>
              Session minutes
              <input
                type="number"
                min={1}
                max={180}
                value={minutes || ''}
                onChange={(e) => setMinutes(+e.target.value)}
              />
            </label>
            <button
              className="primary"
              disabled={minutes < 1 || minutes > 180 || !Number.isInteger(minutes)}
              onClick={() => change(Date.now() + minutes * 60000)}
            >
              Start focus
            </button>
          </>
        ) : (
          <>
            <p>
              {left
                ? 'Close this sheet to keep working. The timer continues in the background.'
                : 'Session finished. Log your work when you’re ready.'}
            </p>
            {!left &&
              (ui.awards.some((e) => e.item === 'focus') ? (
                <small>Focus XP already earned today.</small>
              ) : (
                <button
                  className="primary"
                  onClick={async () => {
                    if (await ui.run({ type: 'log', item: 'focus', source: ui.today + '/focus' }))
                      change(0)
                  }}
                >
                  Log focus session
                </button>
              ))}
            <button className="secondary" onClick={() => change(0)}>
              Reset timer
            </button>
          </>
        )}
      </div>
    </Dialog>
  )
}
