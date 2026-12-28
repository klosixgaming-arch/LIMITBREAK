import { useState } from 'react'
import { BookOpen, BookMarked, CalendarDays, ChevronRight, Clock, Plus, Trophy } from 'lucide-react'
import { shift, week } from '../engine.ts'
import { track } from '../engine.ts'
import { Bar, Dialog, Stat, type UI } from '../ui.tsx'
import {
  daily,
  duration,
  isReading,
  spent,
  statistics,
  targetName,
  units,
  type Learning,
} from './model.ts'
import { Log, Minutes, Running, send, WatchFace } from './shared.tsx'
import { BookEditor, Notes, ShelfList, Volume } from './books.tsx'
import { Study } from './study.tsx'
import './library.css'

const tabs = ['Books', 'Study', 'Notebook', 'History', 'Stats'] as const
type Tab = (typeof tabs)[number]
function current(l: Learning) {
  const books = l.books.filter((b) => !b.archived && b.shelf === 'Currently Reading')
  return (
    books.find(
      (b) => b.id === l.sessions.findLast((x) => books.some((y) => y.id === x.target))?.target,
    ) ?? books[0]
  )
}
export function LibraryLink(ui: UI) {
  const l = ui.save.learning,
    b = current(l)
  if (!ui.p.enabled.includes('knowledge') && !l.timer) return null
  return (
    <button className="training-link library-link" onClick={() => ui.go('Library')}>
      <span className="training-emblem">
        <BookOpen size={23} />
      </span>
      <span className="grow">
        <b>Royal library</b>
        <small>
          {l.timer ? (
            <>
              {targetName(l, l.timer.target)} · <WatchFace timer={l.timer} />
            </>
          ) : b ? (
            b.title + ' · ' + b.position + (b.total ? ' / ' + b.total : '') + ' ' + units(b)
          ) : (
            'Books, study & flashcards'
          )}
        </small>
      </span>
      <ChevronRight className="gold" size={18} />
    </button>
  )
}
function Challenge(ui: UI) {
  const l = ui.save.learning,
    year = +ui.today.slice(0, 4),
    target = l.challenges.find((x) => x.year === year)?.goal
  const [goal, set] = useState(target ?? 12),
    [editing, show] = useState(false)
  const n = l.books.filter((b) => b.finished?.date.startsWith(year + '-')).length
  return (
    <section className="panel stack">
      <div className="between">
        <h2>
          <Trophy size={18} />
          {year} challenge
        </h2>
        <button className="textbtn" onClick={() => show(true)}>
          {target ? 'Edit target' : 'Set target'}
        </button>
      </div>
      {target ? (
        <>
          <div className="between">
            <strong>
              {n} / {target} books
            </strong>
            <small>{n >= target ? 'Challenge complete' : target - n + ' to go'}</small>
          </div>
          <Bar label="Annual reading challenge" value={Math.min(1, n / target)} />
        </>
      ) : (
        <p>
          You’ve finished {n} {n === 1 ? 'book' : 'books'} this year. Set a personal target for the
          year.
        </p>
      )}
      {editing && (
        <Dialog title="Annual reading challenge" close={() => show(false)}>
          <div className="stack">
            <Minutes label="Books to finish" value={goal} set={set} max={10000} />
            <small>Books and audiobooks each count once. No penalty for falling short.</small>
            <button
              className="primary"
              disabled={!goal}
              onClick={async () => {
                if (await send(ui, { op: 'challenge', year, goal })) show(false)
              }}
            >
              Save challenge
            </button>
          </div>
        </Dialog>
      )}
    </section>
  )
}
function History(ui: UI) {
  const [q, find] = useState(''),
    [filter, choose] = useState('All sessions')
  const l = ui.save.learning
  const list = l.sessions
    .filter(
      (x) =>
        (filter === 'All sessions' || isReading(l, x.target) === (filter === 'Reading')) &&
        [targetName(l, x.target), x.note, x.date, x.chapter]
          .join(' ')
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .reverse()
  return (
    <section className="panel stack">
      <h2>
        <Clock size={20} />
        Session history
      </h2>
      <div className="dates">
        <input
          type="search"
          aria-label="Search sessions"
          placeholder="Title, date or note"
          value={q}
          onChange={(e) => find(e.target.value)}
        />
        <select aria-label="Session type" value={filter} onChange={(e) => choose(e.target.value)}>
          {['All sessions', 'Reading', 'Study'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      {!list.length && <p>No matching sessions.</p>}
      {list.map((x) => {
        const b = l.books.find((y) => y.id === x.target)
        return (
          <div key={x.id} className="entry">
            <div className="between">
              <strong>{targetName(l, x.target)}</strong>
              <span className="gold">{duration(x.seconds)}</span>
            </div>
            <small>
              {x.date} ·{' '}
              {b
                ? x.from + ' → ' + x.to + ' ' + units(b) + (x.chapter ? ' · ' + x.chapter : '')
                : 'Study'}
            </small>
            {x.note && <p className="pre">{x.note}</p>}
            {l.sessions.findLast((y) => y.target === x.target) === x && (
              <button
                className="textbtn loss"
                onClick={() => {
                  if (
                    confirm(
                      'Remove this session and reverse any time awards and linked bonuses it supported? For open books this also restores the prior position.',
                    )
                  )
                    send(ui, { op: 'removeSession', id: x.id })
                }}
              >
                Remove session
              </button>
            )}
          </div>
        )
      })}
    </section>
  )
}
function Stats(ui: UI) {
  const [period, choose] = useState('This year')
  const l = ui.save.learning,
    year = ui.today.slice(0, 4)
  const ranges: Record<string, string> = {
    'This week': week(ui.today),
    'This month': ui.today.slice(0, 7) + '-01',
    'This year': year + '-01-01',
    Lifetime: '',
  }
  const summary = statistics(l, ranges[period], ui.today)
  const dates = Array.from({ length: 7 }, (_, i) => shift(ui.today, i - 6))
  const last = dates.map((date) => ({
    date,
    read: daily(l, date, 'read'),
    study: daily(l, date, 'study'),
  }))
  const max = Math.max(60, ...last.map((x) => x.read + x.study))
  return (
    <div className="split training-split">
      <div className="stack">
        <section className="panel stack">
          <div className="between">
            <h2>Learning stats</h2>
            <select
              aria-label="Statistics period"
              value={period}
              onChange={(e) => choose(e.target.value)}
            >
              {Object.keys(ranges).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
          <div className="stats">
            <Stat label="Books finished" value={summary.books.length} />
            <Stat label="Pages read" value={summary.pages} />
            <Stat label="Reading & audio" value={duration(summary.read)} />
            <Stat label="Study time" value={duration(summary.study)} />
            <Stat label="Active days" value={summary.days} />
            <Stat label="Cards recalled" value={summary.known + ' / ' + summary.reviews.length} />
          </div>
          {l.subjects.map((x) => {
            const time = spent(summary.rows.filter((r) => r.target === x.id))
            return time ? (
              <div className="between" key={x.id}>
                <span>{x.name}</span>
                <strong>{duration(time)}</strong>
              </div>
            ) : null
          })}
          {summary.books.map((b) => (
            <div className="between" key={b.id}>
              <span>{b.title}</span>
              <small>{b.finished?.date}</small>
            </div>
          ))}
        </section>
        <Challenge {...ui} />
      </div>
      <section className="panel stack">
        <h2>
          <CalendarDays size={19} />
          Last seven days
        </h2>
        <div>
          <span className="azure">Reading & audio</span> · <span className="gold">Study</span>
        </div>
        {last.map((d) => (
          <div key={d.date}>
            <div className="between">
              <small>{d.date}</small>
              <small>
                {duration(d.read)} / {duration(d.study)}
              </small>
            </div>
            <div className="time-chart">
              <i style={{ width: (100 * d.read) / max + '%' }} />
              <i style={{ width: (100 * d.study) / max + '%' }} />
            </div>
          </div>
        ))}
        <small>
          Only detailed sessions contribute time and pages. Quick logs share XP without adding
          estimated minutes.
        </small>
        {!!l.challenges.length && (
          <>
            <h3>Annual challenges</h3>
            {l.challenges.map((c) => (
              <div className="between" key={c.year}>
                {c.year}
                <strong>
                  {l.books.filter((b) => b.finished?.date.startsWith(c.year + '-')).length} /{' '}
                  {c.goal}
                </strong>
              </div>
            ))}
          </>
        )}
      </section>
    </div>
  )
}
export function Library(props: UI) {
  const [writing, setWriting] = useState(false)
  const ui: UI = {
    ...props,
    run: async (c) => {
      setWriting(true)
      try {
        return await props.run(c)
      } finally {
        setWriting(false)
      }
    },
  }
  const l = ui.save.learning
  const [tab, select] = useState<Tab>(l.timer && !isReading(l, l.timer.target) ? 'Study' : 'Books'),
    [id, pick] = useState(l.timer?.target ?? ''),
    [sheet, show] = useState('')
  const b = l.books.find((x) => x.id === id),
    reading = current(l)
  const close = () => show('')
  const open = (target: string) => {
    pick(target)
    window.scrollTo(0, 0)
  }
  const go = (x: Tab, target = '') => {
    select(x)
    open(target)
  }
  const detail = !!id && (tab === 'Study' || !!b)
  const total = spent(l.sessions.filter((x) => x.date >= week(ui.today) && x.date <= ui.today))
  return (
    <div className="training library stack" inert={writing} aria-busy={writing}>
      {!detail && (
        <section className="training-banner library-banner">
          <span className="eyebrow">
            <BookMarked size={17} />
            Knowledge · Level {track(ui.t, 'knowledge').level}
          </span>
          <h1>Royal library</h1>
          <p>
            {l.books.filter((b) => !b.archived).length}{' '}
            {l.books.filter((b) => !b.archived).length === 1 ? 'volume' : 'volumes'} ·{' '}
            {duration(total)} this week
          </p>
          <button
            className="primary"
            onClick={() => (reading ? go('Books', reading.id) : show('new'))}
          >
            {reading ? (
              <>
                <BookOpen size={17} />
                Continue reading
              </>
            ) : (
              <>
                <Plus size={17} />
                Add a book
              </>
            )}
          </button>
        </section>
      )}
      <div className="booktabs">
        {tabs.map((x) => (
          <button key={x} aria-pressed={x === tab} onClick={() => go(x)}>
            {x}
          </button>
        ))}
      </div>
      <Running ui={ui} finish={() => show('timed')} />
      {tab === 'Books' &&
        (b ? (
          <Volume
            key={b.id}
            ui={ui}
            b={b}
            back={() => open('')}
            edit={() => show('book')}
            log={() => show('log')}
          />
        ) : (
          <>
            <Challenge {...ui} />
            <ShelfList ui={ui} open={open} add={() => show('new')} />
          </>
        ))}
      {tab === 'Notebook' && <Notes ui={ui} />}
      {tab === 'Study' && <Study ui={ui} id={id} open={open} log={() => show('log')} />}
      {tab === 'History' && <History {...ui} />}
      {tab === 'Stats' && <Stats {...ui} />}
      {(sheet === 'book' || sheet === 'new') && (
        <BookEditor
          ui={ui}
          close={close}
          book={sheet === 'book' ? b : undefined}
          open={(id) => go('Books', id)}
        />
      )}
      {(sheet === 'log' || (sheet === 'timed' && l.timer)) && (
        <Log
          ui={ui}
          id={sheet === 'timed' ? l.timer!.target : id}
          timed={sheet === 'timed'}
          close={close}
        />
      )}
    </div>
  )
}
