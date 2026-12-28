import { useState } from 'react'
import {
  Sun,
  Church,
  BookOpen,
  Heart,
  Users,
  HandHeart,
  Flame,
  ChevronRight,
  Check,
} from 'lucide-react'
import { week, shift, active } from './engine.ts'
import { practices, type Practice, type Devotion } from './realm/model.ts'
import { Dialog, Intro, type UI } from './ui.tsx'
import './routines.css'

const symbols = [Sun, Church, Users, BookOpen, Heart, HandHeart, Flame]
export function FaithLink({ ui }: { ui: UI }) {
  const today = ui.save.realm.devotions?.filter((x) => x.date === ui.today).length ?? 0
  return (
    <button
      className="routine-link faith"
      onClick={() => ui.go('Faith & Religion')}
      aria-label="Faith & Religion"
    >
      <Sun />
      <span className="grow">
        Faith &amp; Religion
        <small>{today ? today + ' logged today' : 'Prayer, worship & service'}</small>
      </span>
      <ChevronRight size={18} />
    </button>
  )
}
export function Faith(ui: UI) {
  const [selected, set] = useState<Devotion>()
  const [confirm, ask] = useState(false)
  const [busy, wait] = useState(false)
  const [limit, more] = useState(12)
  const rows = [...(ui.save.realm.devotions ?? [])].sort((a, b) => b.date.localeCompare(a.date))
  const today = ui.today
  const days = new Set(rows.map((x) => x.date))
  const count = [...days].filter((d) => d >= week(today) && d <= today).length
  const credit =
    ui.p.enabled.includes('mental') &&
    !days.has(today) &&
    !ui.awards.some((e) => e.item === 'reflect')
  const existing = rows.find((x) => x.practice === selected?.practice && x.date === selected?.date)
  const linked =
    selected &&
    rows.filter((x) => x.date === selected.date).length === 1 &&
    active(ui.save).some((e) => e.id === existing?.tx)
  function open(practice: Practice) {
    set(
      rows.find((x) => x.practice === practice && x.date === today) ?? {
        date: today,
        practice,
        notes: '',
      },
    )
  }
  function close() {
    set(undefined)
    ask(false)
  }
  async function send(mode: 'create' | 'edit' | 'remove') {
    if (!selected || busy) return
    wait(true)
    try {
      if (
        await ui.run({
          type: 'realm',
          revision: ui.save.realm.revision,
          action: {
            op: 'devotion',
            mode,
            date: selected.date,
            practice: selected.practice,
            notes: selected.notes,
          },
        })
      )
        close()
    } finally {
      wait(false)
    }
  }
  if (!ui.p.faith)
    return (
      <div className="stack">
        <p>This optional section is hidden.</p>
        <button className="secondary" onClick={() => ui.go('Home')}>
          Home
        </button>
      </div>
    )
  return (
    <div className="rituals stack">
      <button className="textbtn" onClick={() => ui.go('Home')}>
        Home
      </button>
      <Intro title="Faith & Religion">Your personal practice</Intro>
      <section className="panel stack faith-hero">
        <span className="eyebrow">
          <Sun size={19} /> This week
        </span>
        <h2>
          {count} {count === 1 ? 'day' : 'days'} of practice
        </h2>
        <div className="wash-days">
          {Array.from({ length: 7 }, (_, i) => {
            const d = shift(week(today), i)
            return (
              <div key={d}>
                <small>
                  {new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' })}
                </small>
                <b className={days.has(d) ? 'filled' : ''}>
                  {days.has(d) ? <Check size={16} /> : Number(d.slice(-2))}
                </b>
              </div>
            )
          })}
        </div>
        <small>Practice on your schedule. Skipping a day never costs XP.</small>
      </section>
      <section className="panel stack">
        <h2>Today’s practices</h2>
        <small>
          {credit
            ? 'Your first entry today can earn ' +
              ui.reward(15) +
              ' XP through Mindfulness. This shares one daily credit with Sanctuary.'
            : 'Entries share one daily mindfulness credit when Mental is enabled. Additional entries and past dates are for your history.'}
        </small>
        {practices.map((practice, i) => {
          const Icon = symbols[i]
          const done = rows.some((x) => x.date === today && x.practice === practice)
          return (
            <button
              key={practice}
              className="ritual-row"
              aria-pressed={done}
              onClick={() => open(practice)}
            >
              <Icon size={20} />
              <span className="grow">{practice}</span>
              {done ? <Check size={19} /> : <ChevronRight size={18} />}
            </button>
          )
        })}
      </section>
      <section className="panel stack">
        <h2>Practice history</h2>
        {!rows.length && <p>Your first entry will appear here.</p>}
        {rows.slice(0, limit).map((x) => (
          <button className="ritual-row" key={x.date + x.practice} onClick={() => set(x)}>
            <span className="grow">
              {x.practice}
              <small>
                {x.date} {x.notes && ' · ' + x.notes}
              </small>
            </span>
            <ChevronRight size={18} />
          </button>
        ))}
        {rows.length > limit && (
          <button className="secondary" onClick={() => more(limit + 20)}>
            Show more
          </button>
        )}
      </section>
      <small>
        Practices and notes are included in private backups. Live Rivals receives no practice
        details.
      </small>
      <button className="secondary" onClick={() => ui.open('settings')}>
        Manage in Settings
      </button>
      {selected && (
        <Dialog title={selected.practice} close={close}>
          <div className="stack">
            <label>
              Practice date
              <input
                type="date"
                value={selected.date}
                max={today}
                onChange={(e) => {
                  const date = e.target.value
                  const x = rows.find((r) => r.date === date && r.practice === selected.practice)
                  set(x ?? { date, practice: selected.practice, notes: '' })
                  ask(false)
                }}
              />
            </label>
            <label>
              Private note (optional)
              <textarea
                aria-label="Private note (optional)"
                value={selected.notes}
                maxLength={1200}
                onChange={(e) => set({ ...selected, notes: e.target.value })}
              />
            </label>
            <small>
              {!existing && credit && selected.date === today
                ? 'Counts as today’s mindfulness activity.'
                : 'No new XP for this entry.'}
            </small>
            {!confirm && (
              <button
                className="primary"
                disabled={!selected.date || busy}
                onClick={() => send(existing ? 'edit' : 'create')}
              >
                {existing ? 'Save note' : 'Log practice'}
              </button>
            )}
            {existing &&
              (confirm ? (
                <>
                  <p>
                    Remove this entry?{' '}
                    {linked
                      ? 'This also reverses the related mindfulness XP and linked rewards.'
                      : ''}
                  </p>
                  <button className="danger" disabled={busy} onClick={() => send('remove')}>
                    Confirm removal
                  </button>
                  <button className="secondary" onClick={() => ask(false)}>
                    Cancel
                  </button>
                </>
              ) : (
                <button className="secondary" onClick={() => ask(true)}>
                  Remove practice
                </button>
              ))}
          </div>
        </Dialog>
      )}
    </div>
  )
}
