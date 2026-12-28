import { PhoneSetup, draftRequest, usePhone } from './phone/ai.tsx'
import { pcModel } from './device.ts'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  LoaderCircle,
  Sparkles,
  ShieldCheck,
} from 'lucide-react'
import { Editor } from './editor.tsx'
import { nextTask, type Draft } from './missions.ts'
import { fromOutline, manualOutline, topic, applyRevision } from './builder.ts'
import { type UI } from './ui.tsx'
export function Companion(ui: UI) {
  const [goal, setGoal] = useState(''),
    [details, answer] = useState(''),
    [hours, budget] = useState(5),
    [rev, revise] = useState('')
  const [consent, agree] = useState(false),
    [draft, update] = useState<Draft>(),
    [error, warn] = useState(''),
    [busy, working] = useState(false)
  const phone = usePhone()
  const [pcReady, setAvailable] = useState(false),
    [stage, step] = useState(0),
    [source, tag] = useState('')
  const available = pcModel ? pcReady : phone.ready
  const cancel = useRef<AbortController | null>(null)
  useEffect(() => {
    if (ui.page !== 'AI') return
    if (!pcModel || !navigator.onLine) {
      setAvailable(false)
      return
    }
    fetch('/api/quest-builder', { cache: 'no-store' })
      .then((r) => r.json())
      .then((x) => setAvailable(x.available === true))
      .catch(() => setAvailable(false))
  }, [ui.page])
  useEffect(() => () => cancel.current?.abort(), [])
  async function request(local: boolean) {
    warn('')
    working(true)
    const controller = new AbortController()
    cancel.current = controller
    try {
      let outline
      if (local) {
        if (!consent || !available) throw Error('Allow local processing first.')
        const previous = draft
          ? [draft.title, ...draft.tasks.map((t) => t.title)].join(' • ').slice(0, 1800)
          : ''
        const response = await draftRequest('/api/quest-builder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            goal,
            answers: details + ' · ' + hours + ' hours per week',
            previous,
            revision: rev,
            consent,
          }),
          signal: controller.signal,
        })
        const result = await response.json()
        if (!response.ok) throw Error(result.error || 'The planner is unavailable.')
        outline = result
      } else outline = manualOutline(goal)
      const proposal = fromOutline(outline, goal, ui.today, hours)
      const result = draft && rev ? applyRevision(draft, rev, hours, proposal) : proposal
      update(result)
      tag(local ? 'Local AI' : 'Manual template')
      step(2)
      revise('')
    } catch (e) {
      if (!controller.signal.aborted)
        warn(e instanceof Error ? e.message : 'No response. Check the local server.')
    } finally {
      working(false)
    }
  }
  const next = draft && nextTask(draft, [])
  const valid = goal.trim() && hours >= 1 && hours <= 80
  return (
    <div className="builder">
      <section className="panel stack">
        <span className="eyebrow">
          <Sparkles size={18} />
          AI companion
        </span>
        <h1>Quest Builder</h1>
        <PhoneSetup />
        <p>Turn a goal into milestones, then refine the details before accepting.</p>
        <label>
          Your goal
          <textarea
            maxLength={600}
            disabled={busy || !!draft}
            rows={4}
            placeholder="I want to release a playable demo of my game."
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
          />
        </label>
        {stage === 0 ? (
          <button className="primary" disabled={!goal.trim()} onClick={() => step(1)}>
            Plan my goal <ArrowRight size={17} />
          </button>
        ) : (
          <>
            <label>
              {topic(goal)[2]}
              <textarea
                rows={3}
                placeholder="Scope, tools, constraints or target date"
                value={details}
                disabled={busy}
                maxLength={740}
                onChange={(e) => answer(e.target.value)}
              />
            </label>
            <label>
              Hours available per week
              <input
                type="number"
                min={1}
                max={80}
                disabled={busy}
                value={hours || ''}
                onChange={(e) => budget(+e.target.value)}
              />
            </label>
            {draft && (
              <>
                <label>
                  Revision request
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={rev}
                    disabled={busy}
                    placeholder="Reduce the scope and add a testing milestone"
                    onChange={(e) => revise(e.target.value)}
                  />
                </label>
                <small>
                  Use “Add a milestone for…” to extend this draft. Broader changes regenerate the
                  outline and replace unsaved edits and attachments.
                </small>
              </>
            )}
            {available ? (
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={consent}
                  disabled={busy}
                  onChange={(e) => agree(e.target.checked)}
                />
                {pcModel
                  ? 'Allow this PC’s model to process my goal, answers and draft task titles.'
                  : 'Allow on-device AI to process my goal, answers and draft task titles.'}
              </label>
            ) : (
              <p className="note">
                {pcModel
                  ? 'The local model is offline.'
                  : 'Set up on-device AI above or continue manually.'}{' '}
                Use an editable template or create a project manually.
              </p>
            )}
            {error && (
              <p role="alert" className="loss">
                {error}
              </p>
            )}
            {busy ? (
              <div role="status" className="stack">
                <p className="flex">
                  <LoaderCircle className="spin" />
                  {pcModel
                    ? 'Building your draft on this PC…'
                    : phone.busy || 'Building your draft on this device…'}
                </p>
                <button className="secondary" onClick={() => cancel.current?.abort()}>
                  Cancel generation
                </button>
              </div>
            ) : (
              <>
                {available && (
                  <button
                    className="primary"
                    disabled={!consent || !valid || (!!draft && !rev.trim())}
                    onClick={() => request(true)}
                  >
                    <Sparkles size={16} />
                    {draft ? 'Revise draft' : 'Generate draft'}
                  </button>
                )}
                {!draft && (
                  <button className="secondary" disabled={!valid} onClick={() => request(false)}>
                    Use manual template
                  </button>
                )}
                {draft && (
                  <button
                    className="secondary"
                    onClick={() => {
                      update(undefined)
                      step(0)
                      revise('')
                      warn('')
                    }}
                  >
                    Discard draft
                  </button>
                )}
              </>
            )}
          </>
        )}
        <small className="flex">
          <ShieldCheck size={17} />
          Only approved plans enter your save. Drafts stay in memory until you reload.
        </small>
        <button className="textbtn" onClick={() => ui.open('commit')}>
          Set a commitment <ChevronRight size={15} />
        </button>
      </section>
      {draft ? (
        <section className="stack panel review">
          <span className="eyebrow">{source} · Review required</span>
          <h2>Review your plan</h2>
          <p>
            Check the tasks and time estimates. The suggested dates use your weekly availability.
            Rewards follow your game settings.
          </p>
          <div className="note">
            <strong>Next action</strong>
            <p>{next?.title ?? 'Review the details below'}</p>
            <small>
              {Math.round(draft.tasks.reduce((n, t) => n + t.minutes, 0) / 6) / 10} hours ·{' '}
              {draft.difficulty} · {draft.due || 'Flexible'}
            </small>
          </div>
          {busy ? (
            <p>Revising your plan…</p>
          ) : (
            <Editor
              ui={ui}
              draft={draft}
              update={update}
              ai
              onSaved={() => {
                update(undefined)
                setGoal('')
                answer('')
                step(0)
                agree(false)
                ui.go('Quests')
              }}
            />
          )}
        </section>
      ) : (
        <section className="ascent preview-art">
          <span className="eyebrow">
            <CheckCircle2 size={17} />
            Your roadmap
          </span>
          <div className="ascent-info">
            <h2>From goal to quest</h2>
            <p>Set the scope, review your milestones and choose the next action.</p>
          </div>
        </section>
      )}
    </div>
  )
}
