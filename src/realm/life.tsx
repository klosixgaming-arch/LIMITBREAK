import { useAI, PhoneProgress } from '../phone/ai.tsx'
import { pcModel } from '../device.ts'
import { useEffect, useState } from 'react'
import { Brain, Heart, Wallet, Plus, CalendarDays, Wind, ChevronRight } from 'lucide-react'
import { Bar, Dialog, Stat, type UI } from '../ui.tsx'
import { active, shift } from '../engine.ts'
import { activity } from '../rules.ts'
import type { Draft } from '../missions.ts'
import {
  circles,
  creditFor,
  familyKinds,
  financeKinds,
  isFin,
  isMind,
  mindKinds,
  newLog,
  uid,
  type Kind,
  type Log,
} from './model.ts'
import { act, assist, cash, NumberBox, Picture, questFor, QuestSheet, Trend } from './shared.tsx'
import { Participants, FamilyNames, participantsLabel } from './participants.tsx'
import { canTag, memoriesFor, type FamilyTarget } from './model.ts'
import { Planner } from './planner.tsx'

const fields: Partial<Record<Kind, string[]>> = {
  Budget: ['Spent', 'Planned'],
  Savings: ['Saved', 'Goal'],
  Debt: ['Remaining', 'Starting debt'],
  'Net worth': ['Assets', 'Liabilities'],
  Business: ['Tasks completed', 'Total tasks'],
}
const display = (x: Log) =>
  x.kind === 'Net worth' ? x.amount - x.target : x.kind === 'Debt' ? x.target - x.amount : x.amount
const summary = (ui: UI, x: Log) =>
  x.kind === 'Check-in'
    ? 'Mood ' + x.mood + ' · Energy ' + x.energy + ' · Stress ' + x.stress
    : x.kind === 'Net worth'
      ? cash(ui, display(x))
      : x.kind === 'Business'
        ? x.amount + ' / ' + x.target + ' tasks'
        : fields[x.kind]
          ? cash(ui, x.amount) + ' / ' + cash(ui, x.target)
          : x.minutes
            ? x.minutes + ' min'
            : x.done
              ? 'Completed'
              : ''
export function FamilyTime({ ui, target }: { ui: UI; target?: FamilyTarget }) {
  const [entry] = useState(() => ({ ...newLog('Memory', ui.today), title: 'Family time' }))
  return <LogSheet ui={ui} initial={entry} close={ui.close} quick target={target} />
}
function LogSheet({
  quick = false,
  target,
  ui,
  initial,
  close,
  quest,
  edit,
}: {
  ui: UI
  initial: Log
  close: () => void
  quick?: boolean
  target?: FamilyTarget
  quest?: (x: Log) => void
  edit?: (x: Log) => void
}) {
  const [added, setAdded] = useState<Log[]>([])
  const [nickname, name] = useState('')
  const [x, set] = useState(initial),
    [revision] = useState(ui.save.realm.revision),
    [credit, toggle] = useState(true),
    [waiting, busy] = useState(false)
  const patch = (d: Partial<Log>) => set({ ...x, ...d })
  const old = ui.save.realm.logs.find((y) => y.id === x.id),
    k = x.kind,
    labels = fields[k],
    family = !isFin(k) && !isMind(k)
  const item = creditFor(x),
    eligible =
      !!item &&
      x.date === ui.today &&
      (!old || old.kind !== k) &&
      !active(ui.save).some((e) => e.source === ui.today + '/' + item)
  const credited = old && active(ui.save).some((e) => e.personal === old.id)
  const linked = k === 'Profile' ? memoriesFor(ui.save.realm.logs, x.id) : []
  const dirty = x.title !== initial.title || x.notes !== initial.notes
  const update = async () => {
    busy(true)
    if (
      await act(
        ui,
        {
          op: 'entry',
          value: {
            ...x,
            title:
              x.title.trim() ||
              (['Check-in', 'Breathing', 'Meditation', 'Net worth'].includes(k) ? k : ''),
          },
          target,
          newMembers: added.filter((p) => x.participants?.includes(p.id)),
          credit: eligible && credit,
        },
        revision,
      )
    )
      close()
    busy(false)
  }
  return (
    <Dialog title={quick ? 'Family time' : k} close={close}>
      <div className="stack">
        {family && !quick && <span className="eyebrow">{x.circle}</span>}
        {quick && (
          <label>
            Save memory in
            <select
              value={x.circle}
              onChange={(e) => patch({ circle: e.target.value as Log['circle'] })}
            >
              {circles.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        )}
        {canTag(k) && (
          <>
            <Participants
              members={[...ui.save.realm.logs.filter((p) => p.kind === 'Profile'), ...added]}
              selected={x.participants ?? []}
              change={(participants) => patch({ participants })}
              nickname={nickname}
              name={name}
              add={(p) => setAdded([...added, p])}
              today={ui.today}
              circle={x.circle}
            />
            {k === 'Memory' && (
              <small>
                {eligible
                  ? 'Family time earns XP once per day, regardless of group size.'
                  : credited
                    ? 'This memory already earned XP. Changing participants keeps your reward.'
                    : x.date === ui.today
                      ? 'No extra XP for another memory today.'
                      : 'Past memories earn no XP.'}
              </small>
            )}
          </>
        )}
        {k === 'Profile' && (
          <p>
            Use a nickname, interests and preferences. Skip identifying information about children.
          </p>
        )}
        {!quick && k !== 'Profile' && (
          <label>
            {k === 'Wellness goal' ? 'Target date' : 'Date'}
            <input
              type="date"
              disabled={credited && old?.kind === k}
              value={x.date}
              onChange={(e) => patch({ date: e.target.value })}
            />
          </label>
        )}
        {k !== 'Check-in' && (
          <label>
            {k === 'Profile' ? 'Nickname' : k === 'Budget' ? 'Category' : 'Title'}
            <input
              value={x.title}
              placeholder={k}
              maxLength={160}
              onChange={(e) => patch({ title: e.target.value })}
            />
          </label>
        )}
        {k === 'Check-in' && (
          <>
            {(['mood', 'energy', 'stress'] as const).map((metric) => (
              <div key={metric}>
                <strong className="metric">{metric}</strong>
                <div className="ratings">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      aria-label={metric + ' ' + n}
                      aria-pressed={x[metric] === n}
                      onClick={() => patch({ [metric]: n })}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <small>1 is low, 5 is high. Every response earns the same participation credit.</small>
          </>
        )}
        {['Meditation', 'Breathing'].includes(k) && (
          <NumberBox
            whole
            label="Minutes"
            value={x.minutes}
            set={(minutes) => patch({ minutes })}
          />
        )}
        {labels && (
          <div className="dates">
            <NumberBox
              label={labels[0]}
              value={x.amount}
              whole={k === 'Business'}
              set={(amount) => patch({ amount })}
            />
            <NumberBox
              label={labels[1]}
              value={x.target}
              whole={k === 'Business'}
              set={(target) => patch({ target })}
            />
          </div>
        )}
        {k === 'Budget' && <small>One category per month. Update the spending total here.</small>}
        {k === 'Net worth' && <strong>Net worth · {cash(ui, x.amount - x.target)}</strong>}
        <label>
          {k === 'Journal'
            ? 'Journal entry'
            : k === 'Profile'
              ? 'Interests and preferences'
              : 'Notes'}
          <textarea
            rows={['Journal', 'Memory', 'Reflection'].includes(k) ? 7 : 3}
            maxLength={16000}
            value={x.notes}
            onChange={(e) => patch({ notes: e.target.value })}
          />
        </label>
        {k === 'Memory' && <Picture src={x.photo} set={(photo) => patch({ photo })} />}
        {['Wellness goal', 'Business', 'Education', 'Financial milestone'].includes(k) && (
          <label className="toggle">
            <input
              type="checkbox"
              checked={x.done}
              onChange={(e) => patch({ done: e.target.checked })}
            />
            Mark complete
          </label>
        )}
        {eligible && !quick && (
          <label className="toggle">
            <input type="checkbox" checked={credit} onChange={(e) => toggle(e.target.checked)} />
            {isFin(k)
              ? 'I completed a constructive budget review or lesson'
              : k === 'Memory'
                ? 'We spent time together today'
                : 'Log participation'}{' '}
            · +{ui.reward(activity(item).xp)} XP once today
          </label>
        )}
        {isFin(k) && (
          <small>
            Only constructive reviews and education qualify for XP. Balances, income and losses have
            no XP value.
          </small>
        )}
        {quick && !eligible && <p>Reopen Family time to check today's activity.</p>}
        <button
          className="primary"
          disabled={waiting || !x.date || !!nickname.trim() || (quick && !eligible)}
          onClick={update}
        >
          {quick ? 'Save family time · +' + ui.reward(activity('family').xp) + ' XP' : 'Save entry'}
        </button>
        {k === 'Profile' && old && edit && (
          <section className="stack">
            <h3>Shared memories · {linked.length}</h3>
            {dirty && <small>Save profile changes before opening memories.</small>}
            {!linked.length && (
              <small>Select this person when saving family time to see memories here.</small>
            )}
            <button
              className="secondary"
              disabled={dirty}
              onClick={() =>
                edit({ ...newLog('Memory', ui.today), circle: x.circle, participants: [x.id] })
              }
            >
              Add memory together
            </button>
            {linked.map((m) => (
              <button className="inscription" disabled={dirty} key={m.id} onClick={() => edit(m)}>
                <small>
                  {m.date} · {m.circle}
                </small>
                <span className="between">
                  <strong>{m.title}</strong>
                  <ChevronRight size={15} />
                </span>
              </button>
            ))}
          </section>
        )}
        {added.length > 0 && k !== 'Memory' && (
          <small>Save the new profiles before converting this plan.</small>
        )}
        {old && ['Plan', 'Bucket list'].includes(k) && (
          <button
            className="secondary"
            disabled={!!nickname.trim() || added.length > 0}
            onClick={() => edit?.({ ...x, kind: 'Memory', date: ui.today })}
          >
            Record as memory
          </button>
        )}
        {old && ['Savings', 'Debt', 'Net worth'].includes(k) && (
          <button className="secondary" onClick={() => edit?.({ ...x, id: uid(), date: ui.today })}>
            New snapshot
          </button>
        )}
        {old && ['Plan', 'Bucket list', 'Business', 'Education', 'Wellness goal'].includes(k) && (
          <button className="secondary" onClick={() => quest?.(x)}>
            {k === 'Business' ? 'Build project' : 'Make optional quest'}
          </button>
        )}
        {old && (
          <button
            className="danger"
            onClick={async () => {
              if (
                confirm(
                  k === 'Profile'
                    ? 'Delete this profile? Shared memories, other participants and XP will stay.'
                    : 'Remove this record and reverse any XP awarded through it?',
                ) &&
                (await act(ui, { op: 'remove', id: x.id }, revision))
              )
                close()
            }}
          >
            Delete entry
          </button>
        )}
      </div>
    </Dialog>
  )
}
function Breath({ finish }: { finish: (minutes: number) => void }) {
  const [now, tick] = useState(0),
    [start, begin] = useState(0),
    [minutes, set] = useState(1)
  useEffect(() => {
    if (!start) return
    const t = setInterval(() => tick(Date.now()), 250)
    return () => clearInterval(t)
  }, [start])
  const spent = start ? Math.floor((now - start) / 1000) : 0,
    left = Math.max(0, minutes * 60 - spent)
  return (
    <section className="panel stack">
      <h2>
        <Wind />
        Guided breathing
      </h2>
      <p>Follow the optional cue at a comfortable pace. Stop whenever you want.</p>
      {!start ? (
        <>
          <label>
            Duration
            <select value={minutes} onChange={(e) => set(+e.target.value)}>
              {[1, 2, 3, 5, 10].map((n) => (
                <option key={n} value={n}>
                  {n} min
                </option>
              ))}
            </select>
          </label>
          <button
            className="primary"
            onClick={() => {
              const t = Date.now()
              tick(t)
              begin(t)
            }}
          >
            Begin breathing
          </button>
        </>
      ) : (
        <>
          <div className={'breathe' + (left ? ' live' : '')}>
            <b>{!left ? 'Complete' : spent % 8 < 4 ? 'Breathe in' : 'Breathe out'}</b>
            <small>{left}s</small>
          </div>
          {!left && (
            <button
              className="primary"
              onClick={() => {
                begin(0)
                finish(minutes)
              }}
            >
              Review session
            </button>
          )}
          <button className="secondary" onClick={() => begin(0)}>
            Stop
          </button>
        </>
      )}
    </section>
  )
}
export function DraftIdeas({
  mode,
  context,
  select,
}: {
  mode: 'reflect' | 'fitness' | 'review'
  context: string
  select?: (text: string) => void
}) {
  const [result, show] = useState<{ front: string; back: string }[]>([]),
    [pending, wait] = useState(false),
    [error, warn] = useState(''),
    [allowed, allow] = useState(false)
  if (!useAI()) return null
  return (
    <details className="panel">
      <summary>
        {mode === 'reflect'
          ? 'Reflection prompts'
          : mode === 'fitness'
            ? 'Fitness assistant'
            : 'AI life review'}
      </summary>
      <div className="stack">
        <p>Only this text is used by the local model. Check the draft before using it.</p>
        <small className="pre">{context}</small>
        <label className="toggle">
          <input type="checkbox" checked={allowed} onChange={(e) => allow(e.target.checked)} />
          Allow local AI
        </label>
        <button
          className="secondary"
          disabled={!allowed || pending}
          onClick={async () => {
            wait(true)
            warn('')
            try {
              show(await assist(mode, context))
            } catch (e) {
              warn(
                !pcModel && e instanceof Error
                  ? e.message
                  : 'Local AI is unavailable. Check your local model.',
              )
            } finally {
              wait(false)
            }
          }}
        >
          {pending ? 'Preparing…' : 'Generate draft'}
        </button>
        {pending && <PhoneProgress />}
        {error && <p>{error}</p>}
        {result.map((x, i) => (
          <div key={i} className="entry">
            <strong>{x.front}</strong>
            <p>{x.back}</p>
            {select && (
              <button className="textbtn" onClick={() => select(x.front + '\n' + x.back)}>
                Use prompt
              </button>
            )}
          </div>
        ))}
      </div>
    </details>
  )
}
function Money({ ui, logs, edit }: { ui: UI; logs: Log[]; edit: (x: Log) => void }) {
  const [month, set] = useState(ui.today.slice(0, 7)),
    [name, choose] = useState('')
  const rows = logs.filter((x) => x.kind === 'Budget' && x.date.startsWith(month))
  const sum = (k: 'target' | 'amount') => rows.reduce((n, x) => n + x[k], 0)
  const snapshots = logs.filter((x) => ['Savings', 'Debt', 'Net worth'].includes(x.kind))
  const series = (x: Log) => (x.kind === 'Net worth' ? x.kind : x.kind + ' · ' + x.title)
  const labels = [...new Set(snapshots.map(series))],
    current = labels.includes(name) ? name : labels[0]
  const points = snapshots
    .filter((x) => series(x) === current)
    .sort((a, b) => a.date.localeCompare(b.date))
  return (
    <>
      <section className="panel stack">
        <h2>Monthly budget</h2>
        <label>
          Budget month
          <input
            type="month"
            value={month}
            onChange={(e) => set(e.target.value || ui.today.slice(0, 7))}
          />
        </label>
        <div className="stats">
          <Stat label="Planned" value={cash(ui, sum('target'))} />
          <Stat label="Spent" value={cash(ui, sum('amount'))} />
        </div>
        <strong>Remaining · {cash(ui, sum('target') - sum('amount'))}</strong>
        {rows.map((x) => (
          <button key={x.id} className="between wide" onClick={() => edit(x)}>
            <span>{x.title}</span>
            <small>{summary(ui, x)}</small>
          </button>
        ))}
        <button
          className="secondary"
          onClick={() =>
            edit(newLog('Budget', month === ui.today.slice(0, 7) ? ui.today : month + '-01'))
          }
        >
          Add category
        </button>
      </section>
      {current && (
        <section className="panel stack">
          <h2>Progress history</h2>
          <select
            aria-label="Financial history"
            value={current}
            onChange={(e) => choose(e.target.value)}
          >
            {labels.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <Trend
            data={points.map((x) => ({
              label: x.date,
              n: x.amount - (x.kind === 'Net worth' ? x.target : 0),
              text: cash(ui, x.amount - (x.kind === 'Net worth' ? x.target : 0)),
            }))}
          />
          <button
            className="secondary"
            onClick={() => edit({ ...points.at(-1)!, id: uid(), date: ui.today })}
          >
            New snapshot
          </button>
        </section>
      )}
    </>
  )
}
export function Life(ui: UI) {
  const mind = ui.page === 'Sanctuary',
    finance = ui.page === 'Treasury',
    family = !mind && !finance
  const types: readonly Kind[] = mind ? mindKinds : finance ? financeKinds : familyKinds
  const [circle, switchTo] = useState<Log['circle']>(
      () =>
        ui.save.realm.logs
          .filter((x) => ['Plan', 'Important date'].includes(x.kind) && x.date >= ui.today)
          .sort((a, b) => a.date.localeCompare(b.date))[0]?.circle ?? 'Marriage',
    ),
    [tab, go] = useState('Records'),
    [filter, choose] = useState('All'),
    [q, search] = useState(''),
    [entry, edit] = useState<Log>(),
    [draft, setDraft] = useState<Draft>(),
    [metric, select] = useState<'mood' | 'energy' | 'stress'>('mood')
  const logs = ui.save.realm.logs.filter(
    (x) => types.includes(x.kind) && (!family || x.circle === circle),
  )
  const people = new Map(
    ui.save.realm.logs.filter((x) => x.kind === 'Profile').map((x) => [x.id, x]),
  )
  function add(k: Kind) {
    const old = k === 'Check-in' && logs.find((x) => x.kind === k && x.date === ui.today)
    edit(old || { ...newLog(k, ui.today), circle })
  }
  const rows = logs
    .filter(
      (x) =>
        (filter === 'All' || x.kind === filter) &&
        [x.date, x.title, x.notes, participantsLabel(x, people)]
          .join(' ')
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .sort((a, b) => b.date.localeCompare(a.date))
  const mental = logs
    .filter((x) => x.kind === 'Check-in' && x.date >= shift(ui.today, -29))
    .sort((a, b) => a.date.localeCompare(b.date))
  const quest = (x: Log) => {
    setDraft(questFor(ui, x))
    edit(undefined)
  }
  const Icon = mind ? Brain : finance ? Wallet : Heart
  const upcoming = logs
    .filter((x) => ['Plan', 'Important date'].includes(x.kind) && x.date >= ui.today)
    .sort((a, b) => a.date.localeCompare(b.date))
  return (
    <div className={'realm stack ' + ui.page}>
      <section className="realm-head">
        <span className="eyebrow">
          <Icon size={18} />
          {mind ? 'Mental' : finance ? 'Financial' : 'Family and relationships'}
        </span>
        <h1>{mind ? 'Sanctuary' : finance ? 'Treasury' : 'Hearth'}</h1>
        <p>
          {mind
            ? 'Keep a private journal and notice patterns in your days.'
            : finance
              ? 'Plan by month and compare snapshots over time.'
              : 'Plan time together and keep your favorite memories.'}
        </p>
      </section>
      {family && (
        <div className="choices">
          {circles.map((x) => (
            <button
              key={x}
              aria-pressed={circle === x}
              onClick={() => {
                switchTo(x)
                search('')
                choose('All')
              }}
            >
              {x}
            </button>
          ))}
        </div>
      )}
      {family && (
        <div className="booktabs">
          {['Records', 'Planner', 'Album', 'Calendar'].map((x) => (
            <button key={x} aria-pressed={x === tab} onClick={() => go(x)}>
              {x}
            </button>
          ))}
        </div>
      )}
      {tab === 'Planner' ? (
        <Planner key={circle} ui={ui} circle={circle} select={edit} quest={quest} />
      ) : tab === 'Album' ? (
        <section className="panel stack">
          <h2>Memory album</h2>
          <button className="secondary" onClick={() => add('Memory')}>
            Add memory
          </button>
          <div className="album">
            {logs
              .filter((x) => x.kind === 'Memory')
              .map((x) => (
                <button className="inscription" key={x.id} onClick={() => edit(x)}>
                  {x.photo && <img className="realm-photo" alt="" src={x.photo} />}
                  <strong>{x.title}</strong>
                  <small>{x.date}</small>
                  <FamilyNames x={x} people={people} />
                </button>
              ))}
          </div>
        </section>
      ) : tab === 'Calendar' ? (
        <section className="panel stack">
          <h2>
            <CalendarDays />
            Upcoming
          </h2>
          <button className="secondary" onClick={() => add('Plan')}>
            Make a plan
          </button>
          {!upcoming.length && <p>No upcoming plans.</p>}
          {upcoming.map((x) => (
            <button className="inscription" key={x.id} onClick={() => edit(x)}>
              {x.date} · {x.title}
            </button>
          ))}
        </section>
      ) : (
        <>
          <div className="choices">
            {types.map((k) => (
              <button key={k} onClick={() => add(k)}>
                <Plus size={14} />
                {k}
              </button>
            ))}
          </div>
          <div className="split training-split">
            <div className="stack">
              {mind && (
                <>
                  <section className="panel stack">
                    <h2>Last 30 days</h2>
                    <div className="choices">
                      {(['mood', 'energy', 'stress'] as const).map((x) => (
                        <button
                          className="metric"
                          key={x}
                          aria-pressed={x === metric}
                          onClick={() => select(x)}
                        >
                          {x}
                        </button>
                      ))}
                    </div>
                    {mental.length ? (
                      <Trend
                        limit={5}
                        data={mental.map((x) => ({
                          label: x.date,
                          n: x[metric],
                          text: x[metric] + ' / 5',
                        }))}
                      />
                    ) : (
                      <p>Save a daily check-in to start a trend.</p>
                    )}
                    <small>
                      These are your own ratings. They have no effect on penalties or how much XP
                      you earn.
                    </small>
                  </section>
                  <Breath
                    finish={(minutes) => edit({ ...newLog('Breathing', ui.today), minutes })}
                  />
                  <DraftIdeas
                    mode="reflect"
                    context="Offer two reflective prompts about everyday boundaries, attention and what went well today."
                    select={(text) =>
                      edit({
                        ...newLog('Reflection', ui.today),
                        title: 'Daily reflection',
                        notes: text + '\n',
                      })
                    }
                  />
                </>
              )}
              {finance && <Money ui={ui} logs={logs} edit={edit} />}
              {family && (
                <section className="panel stack">
                  <h2>{circle}</h2>
                  <p>
                    {circle === 'Marriage'
                      ? 'Date nights, shared hobbies, thoughtful gestures and anniversaries.'
                      : circle === 'Fatherhood'
                        ? 'Outings, games, learning activities and childhood milestones.'
                        : 'Traditions, vacations and adventures for everyone.'}
                  </p>
                  <button className="primary" onClick={() => go('Planner')}>
                    Plan an activity
                  </button>
                  <button
                    className="secondary"
                    onClick={() =>
                      edit({ ...newLog('Memory', ui.today), title: 'Family time', circle })
                    }
                  >
                    Log family time
                  </button>
                  <div className="between">
                    <h3>Family members</h3>
                    <button className="textbtn" onClick={() => add('Profile')}>
                      Add member
                    </button>
                  </div>
                  {people.size > 0 ? (
                    <div className="kin-people">
                      {Array.from(people.values(), (person) => (
                        <button key={person.id} onClick={() => edit(person)}>
                          <span className="kin-initial">{Array.from(person.title.trim())[0]}</span>
                          <span>
                            {person.title}
                            <small>{person.circle}</small>
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <small>
                      Add a nickname to link memories across all three sections. Profiles are
                      optional.
                    </small>
                  )}
                </section>
              )}
            </div>
            <section className="panel stack">
              <h2>
                {mind ? 'Journal & history' : finance ? 'Financial records' : 'Plans & memories'}
              </h2>
              <div className="dates">
                <input
                  type="search"
                  aria-label="Search records"
                  placeholder="Search"
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
                <select
                  aria-label="Filter records"
                  value={filter}
                  onChange={(e) => choose(e.target.value)}
                >
                  {['All', ...types].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </div>
              {!rows.length && <p>No records here yet. Choose a category above to begin.</p>}
              {rows.map((x) => (
                <button className="inscription" key={x.id} onClick={() => edit(x)}>
                  <small>
                    {x.date} · {x.kind}
                  </small>
                  <span className="between">
                    <strong>{x.title}</strong>
                    <ChevronRight size={15} />
                  </span>
                  <span>{summary(ui, x)}</span>
                  <FamilyNames x={x} people={people} />
                  {['Savings', 'Debt', 'Business'].includes(x.kind) && x.target > 0 && (
                    <Bar value={Math.max(0, Math.min(1, display(x) / x.target))} />
                  )}
                </button>
              ))}
            </section>
          </div>
        </>
      )}
      <small>Stored on this device. Protect your save with a passphrase in Settings.</small>
      {entry && (
        <LogSheet
          key={entry.id + entry.kind}
          ui={ui}
          initial={entry}
          edit={edit}
          close={() => edit(undefined)}
          quest={quest}
        />
      )}
      {draft && <QuestSheet ui={ui} initial={draft} close={() => setDraft(undefined)} />}
    </div>
  )
}
