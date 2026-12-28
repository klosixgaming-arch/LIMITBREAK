import { useState } from 'react'
import {
  Bath,
  Droplets,
  Shirt,
  Sparkles,
  ShieldCheck,
  Check,
  Circle,
  Waves,
  Sun,
  Moon,
} from 'lucide-react'
import { hygiene, penaltyCap, tierLoss, type Tier } from './rules.ts'
import { active, shift, track, priorMisses } from './engine.ts'
import { hygieneDraft, planRisk } from './missions.ts'
import { Bar, Intro, type UI } from './ui.tsx'
import { Importance, LossPreview } from './importance.tsx'
import './hygiene.css'

const icons = [Sun, Droplets, Bath, Shirt, Moon, Waves]
const count = (ui: UI) => ui.awards.filter((e) => e.item.startsWith('hygiene-')).length
export function HygieneLink({ ui }: { ui: UI }) {
  return (
    <button className="wash-link" onClick={() => ui.go('Hygiene')}>
      <Sparkles size={20} />
      <span className="grow">Hygiene</span>
      <small>
        {count(ui)} / {hygiene.length} today
      </small>
    </button>
  )
}
export function Hygiene(ui: UI) {
  const [item, select] = useState('')
  const [tier, setTier] = useState<Tier>('Minor')
  const [busy, hold] = useState(false)
  const skill = track(ui.t, 'physical', 'Hygiene')
  const done = count(ui)
  const rows = active(ui.save).filter((e) => e.kind === 'award' && e.item.startsWith('hygiene-'))
  const days = Array.from({ length: 7 }, (_, i) => shift(ui.today, i - 6))
  const raw = tierLoss(ui.p.mode, tier, ui.level.level)
  const cap = penaltyCap('daily', ui.p)
  const maximum = Math.min(tierLoss(ui.p.mode, tier, Infinity, 4), cap)
  const issue = async (c: Parameters<UI['run']>[0]) => {
    if (busy) return
    hold(true)
    try {
      if (await ui.run(c)) select('')
    } finally {
      hold(false)
    }
  }
  return (
    <div className="wash stack">
      <button className="textbtn" onClick={() => ui.go('Home')}>
        Home
      </button>
      <Intro title="Hygiene">Physical · Daily routine</Intro>
      <section className="panel wash-hero stack">
        <div className="between">
          <span className="eyebrow">
            <Sparkles size={17} /> {skill.rank} · Level {skill.level}
          </span>
          <b>{skill.max ? 'Master' : skill.within + ' / ' + skill.need + ' XP'}</b>
        </div>
        <Bar value={skill.ratio} label="Hygiene skill" />
        <div className="wash-days">
          {days.map((d) => {
            const n = rows.filter((e) => e.day === d).length
            return (
              <div key={d} aria-label={d + ' · ' + n + ' completed'}>
                <small>
                  {new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' })}
                </small>
                <b className={n ? 'filled' : ''}>{n || '–'}</b>
              </div>
            )
          })}
        </div>
        <small>Completed tasks over the last seven days</small>
      </section>
      <section className="panel stack">
        <div className="between">
          <h2>Today’s routine</h2>
          <strong>
            {done} / {hygiene.length}
          </strong>
        </div>
        <small>
          Each task earns 1 character, 1 Physical and 1 Hygiene XP once per day. Choose which tasks
          to make required. Optional tasks never cost XP.
        </small>
        {hygiene.map((a, i) => {
          const Icon = icons[i]
          const logged = ui.awards.find((e) => e.item === a.id)
          const plan = ui.save.plans.find((p) => p.link === a.id && p.status !== 'Archived')
          const run = plan?.runs.find((r) => r.result === 'Open')
          const due = run?.due ?? plan?.start ?? ui.today
          const cost = plan
            ? planRisk(
                plan,
                ui.p,
                ui.level.level,
                priorMisses(ui.save.ledger, due, { planId: plan.id }),
              )
            : 0
          const start = logged ? shift(ui.today, 1) : ui.today
          return (
            <div className="wash-row" key={a.id}>
              <div className="wash-top">
                <Icon size={20} />
                <button
                  className="wash-action"
                  disabled={busy}
                  aria-pressed={!!logged}
                  aria-label={(logged ? 'Undo ' : 'Complete ') + a.label}
                  onClick={() =>
                    logged
                      ? ui.open('undo', logged.id)
                      : issue({ type: 'log', item: a.id, source: ui.today + '/' + a.id })
                  }
                >
                  <span className="grow">
                    {a.label}
                    <small>{logged ? 'Completed · +1 XP' : '+1 XP'}</small>
                  </span>
                  {logged ? <Check /> : <Circle />}
                </button>
              </div>
              <button
                className="wash-terms"
                aria-label={(plan ? 'Manage ' : 'Set penalty for ') + a.label}
                onClick={() => {
                  if (plan) {
                    ui.open('plan', plan.id)
                    return
                  }
                  setTier('Minor')
                  select(item === a.id ? '' : a.id)
                }}
              >
                <ShieldCheck size={16} />
                {plan
                  ? (plan.status === 'Paused'
                      ? 'Paused'
                      : !plan.required
                        ? 'Optional habit'
                        : cost
                          ? 'Required · Up to −' + cost + ' XP'
                          : 'Required · No loss') + ' · Manage'
                  : item === a.id
                    ? 'Cancel'
                    : 'Set missed-task penalty'}
              </button>
              {item === a.id && !plan && (
                <div className="note stack">
                  <strong>Require {a.label.toLowerCase()} daily?</strong>
                  <small>
                    Starts {logged ? 'tomorrow' : 'today'}. Due by midnight, with {ui.p.grace}h
                    grace. A check-in counts for its own day. Manage pauses and excused days in
                    Quests. Planned rest is protected.
                  </small>
                  <Importance tier={tier} change={setTier} />
                  {raw && cap ? (
                    <LossPreview raw={raw} loss={Math.min(raw, cap)} maximum={maximum} recurring />
                  ) : (
                    <small>No XP loss under your current settings.</small>
                  )}
                  <small>Uses your shared daily penalty cap. This adds no bonus XP.</small>
                  <button
                    disabled={busy}
                    className="primary"
                    onClick={() =>
                      issue({ type: 'publish', draft: { ...hygieneDraft(a.id, start), tier } })
                    }
                  >
                    Accept daily commitment
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </section>
      <button className="secondary" onClick={() => ui.open('history')}>
        XP history
      </button>
    </div>
  )
}
