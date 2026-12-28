import { draftRequest, useAI, PhoneProgress } from '../phone/ai.tsx'
import { pcModel } from '../device.ts'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, ChevronRight, Layers, Plus, Sparkles } from 'lucide-react'
import { Bar, Dialog, type UI } from '../ui.tsx'
import { subjectTrack } from '../engine.ts'
import { branches } from '../rules.ts'
import { Editor } from '../editor.tsx'
import { fromOutline } from '../builder.ts'
import type { Draft } from '../missions.ts'
import { blankSubject, duration, spent, uid, type Subject, type Card } from './model.ts'
import { LogControls, Minutes, send, type SheetProps } from './shared.tsx'

function SubjectForm({
  ui,
  subject,
  close,
  open,
}: SheetProps & { subject?: Subject; open: (id: string) => void }) {
  const [x, set] = useState(subject ?? blankSubject()),
    [v] = useState(ui.save.learning.revision)
  return (
    <Dialog title={subject ? 'Edit goal' : 'New subject'} close={close}>
      <div className="stack">
        <label>
          Subject name
          <input
            maxLength={100}
            value={x.name}
            onChange={(e) => set({ ...x, name: e.target.value })}
          />
        </label>
        <label>
          Knowledge skill
          <select value={x.skill} onChange={(e) => set({ ...x, skill: e.target.value })}>
            {branches.knowledge.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Learning objective
          <textarea
            maxLength={1200}
            value={x.objective}
            onChange={(e) => set({ ...x, objective: e.target.value })}
          />
        </label>
        <Minutes
          label="Study goal in minutes"
          value={x.target}
          set={(target) => set({ ...x, target })}
        />
        <label>
          Target date (optional)
          <input type="date" value={x.due} onChange={(e) => set({ ...x, due: e.target.value })} />
        </label>
        <small>
          All logged time for this subject counts toward the goal. Missing the target date carries
          no penalty.
        </small>
        <button
          className="primary"
          disabled={!x.name.trim() || !x.target}
          onClick={async () => {
            if (await send(ui, { op: 'subject', subject: x }, v)) {
              close()
              open(x.id)
            }
          }}
        >
          Save subject
        </button>
      </div>
    </Dialog>
  )
}
function freshCard(id: string, today: string): Card {
  return { id: uid(), subject: id, front: '', back: '', box: 0, due: today }
}
function CardFields({ card, set }: { card: Card; set: (x: Card) => void }) {
  return (
    <>
      <label>
        Question
        <textarea
          maxLength={1200}
          rows={2}
          value={card.front}
          onChange={(e) => set({ ...card, front: e.target.value })}
        />
      </label>
      <label>
        Answer
        <textarea
          maxLength={3000}
          rows={3}
          value={card.back}
          onChange={(e) => set({ ...card, back: e.target.value })}
        />
      </label>
    </>
  )
}
function EditCard({ ui, initial, close }: SheetProps & { initial: Card }) {
  const [card, set] = useState(initial),
    [v] = useState(ui.save.learning.revision)
  const exists = ui.save.learning.cards.some((c) => c.id === initial.id)
  return (
    <Dialog title={exists ? 'Edit flashcard' : 'New flashcard'} close={close}>
      <div className="stack">
        <CardFields card={card} set={set} />
        <button
          className="primary"
          disabled={!card.back.trim() || !card.front.trim()}
          onClick={async () => {
            if (await send(ui, { op: 'cards', cards: [card] }, v)) close()
          }}
        >
          Save card
        </button>
        {exists && (
          <button
            className="danger"
            onClick={async () => {
              if (
                confirm('Delete this card? Review history will remain.') &&
                (await send(ui, { op: 'removeCard', id: card.id }, v))
              )
                close()
            }}
          >
            Delete card
          </button>
        )}
      </div>
    </Dialog>
  )
}
function Review({ ui, initial, close }: SheetProps & { initial: Card[] }) {
  const [queue, advance] = useState(initial),
    [answer, reveal] = useState(false),
    [done, count] = useState(0),
    [busy, lock] = useState(false)
  const current = queue[0]
  async function grade(known: boolean) {
    lock(true)
    if (await send(ui, { op: 'review', id: current.id, known })) {
      if (known) count(done + 1)
      advance(queue.slice(1))
      reveal(false)
    }
    lock(false)
  }
  return (
    <Dialog title="Recall trial" close={close}>
      <div className="stack">
        <small>
          {initial.length - queue.length} / {initial.length} reviewed
        </small>
        <Bar value={1 - queue.length / initial.length} label="Review progress" />
        {current ? (
          <>
            <div className="quiz-face">
              <span className="eyebrow">Question</span>
              <h3>{current.front}</h3>
              {answer && (
                <>
                  <span className="eyebrow">Answer</span>
                  <p className="pre">{current.back}</p>
                </>
              )}
            </div>
            {!answer ? (
              <button className="primary" onClick={() => reveal(true)}>
                Reveal answer
              </button>
            ) : (
              <div className="dates">
                <button className="secondary" disabled={busy} onClick={() => grade(false)}>
                  Again today
                </button>
                <button className="primary" disabled={busy} onClick={() => grade(true)}>
                  <Check size={17} />
                  Got it
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <h2>Trial complete</h2>
            <p>
              You recalled {done} of {initial.length}. Missed cards stay due for another pass today.
            </p>
            <button className="primary" onClick={close}>
              Done
            </button>
          </>
        )}
      </div>
    </Dialog>
  )
}
function Assistant({ ui, subject, close }: SheetProps & { subject: Subject }) {
  const [mode, choose] = useState('Quiz'),
    [text, write] = useState(''),
    [consent, allow] = useState(false),
    [busy, working] = useState(false),
    [error, warn] = useState(''),
    [cards, revise] = useState<Card[]>(),
    [draft, update] = useState<Draft>(),
    [hours, set] = useState(3)
  const abort = useRef<AbortController | null>(null)
  useEffect(() => () => abort.current?.abort(), [])
  const quiz = mode === 'Quiz'
  async function build() {
    if (!consent) return
    const ctrl = new AbortController()
    abort.current = ctrl
    working(true)
    warn('')
    const goal = 'Study ' + subject.name + ' with a structured learning roadmap'
    try {
      const res = await draftRequest(quiz ? '/api/study-quiz' : '/api/quest-builder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify(
          quiz
            ? { consent, passage: text }
            : {
                consent,
                goal,
                answers: text + ' · ' + hours + ' hours per week',
                revision: '',
                previous: '',
              },
        ),
      })
      const data = await res.json()
      if (!res.ok) throw Error(data.error || 'The local model could not build a draft.')
      if (quiz) {
        if (!Array.isArray(data.cards) || data.cards.length < 2 || data.cards.length > 5)
          throw Error()
        revise(
          data.cards.map((x: Card) => ({
            ...freshCard(subject.id, ui.today),
            front: x.front,
            back: x.back,
          })),
        )
      } else {
        const d = fromOutline(data, goal, ui.today, hours)
        d.branch = 'knowledge'
        d.skill = subject.skill
        update(d)
      }
    } catch (e) {
      if (!ctrl.signal.aborted)
        warn(
          e instanceof Error && e.message && !e.message.includes('JSON')
            ? e.message
            : 'Local model unavailable. You can still create cards and quests manually.',
        )
    } finally {
      working(false)
    }
  }
  return (
    <Dialog title="Study assistant" close={close}>
      <div className="stack">
        {cards ? (
          <>
            <p>
              Check every answer against your source. Edit or remove cards before adding them to{' '}
              {subject.name}.
            </p>
            <details>
              <summary>Original passage</summary>
              <p className="pre">{text}</p>
            </details>
            {cards.map((x) => (
              <div key={x.id} className="entry stack">
                <CardFields
                  card={x}
                  set={(next) => revise(cards.map((c) => (c === x ? next : c)))}
                />
                <button className="textbtn" onClick={() => revise(cards.filter((c) => c !== x))}>
                  Remove question
                </button>
              </div>
            ))}
            <button
              className="primary"
              disabled={!cards.length || cards.some((x) => !x.front.trim() || !x.back.trim())}
              onClick={async () => {
                if (await send(ui, { op: 'cards', cards })) close()
              }}
            >
              Approve flashcards
            </button>
            <button className="secondary" onClick={() => revise(undefined)}>
              Back to passage
            </button>
          </>
        ) : draft ? (
          <>
            <p>Review your learning project and edit it before activating.</p>
            <Editor
              ui={ui}
              draft={draft}
              update={update}
              ai
              onSaved={() => {
                close()
                ui.go('Quests')
              }}
            />
          </>
        ) : (
          <>
            <div className="choices">
              {['Quiz', 'Roadmap'].map((x) => (
                <button
                  disabled={busy}
                  key={x}
                  aria-pressed={mode === x}
                  onClick={() => {
                    if (x !== mode) {
                      choose(x)
                      write('')
                      allow(false)
                      warn('')
                    }
                  }}
                >
                  {x}
                </button>
              ))}
            </div>
            <label>
              {quiz ? 'Source passage' : 'Learning goal and current ability'}
              <textarea
                rows={7}
                disabled={busy}
                value={text}
                maxLength={quiz ? 2400 : 700}
                onChange={(e) => write(e.target.value)}
              />
            </label>
            {!quiz && <Minutes label="Hours per week" value={hours} set={set} max={80} />}
            <small>
              {quiz
                ? 'Paste 40–2,400 characters. Only this passage goes to the local model.'
                : 'Your subject name, goal and availability go to the local Quest Builder.'}{' '}
              You can review and change the draft before saving.
            </small>
            <label className="toggle">
              <input
                type="checkbox"
                checked={consent}
                disabled={busy}
                onChange={(e) => allow(e.target.checked)}
              />
              {pcModel
                ? 'Allow this PC to process this draft'
                : 'Allow this device to process this draft'}
            </label>
            {error && (
              <p className="loss" role="alert">
                {error}
              </p>
            )}
            <button
              className="primary"
              disabled={!consent || busy || !hours || text.trim().length < (quiz ? 40 : 1)}
              onClick={build}
            >
              {busy ? 'Preparing draft…' : quiz ? 'Draft quiz' : 'Draft roadmap'}
            </button>
            {busy && <PhoneProgress />}
          </>
        )}
      </div>
    </Dialog>
  )
}
export function Study({
  ui,
  id,
  open,
  log,
}: {
  ui: UI
  id: string
  open: (id: string) => void
  log: () => void
}) {
  const ai = useAI()
  const [mode, show] = useState(''),
    [card, edit] = useState<Card>(),
    [archived, toggle] = useState(false)
  const l = ui.save.learning,
    subject = l.subjects.find((x) => x.id === id)
  const list = l.subjects.filter((x) => x.archived === archived)
  const cards = l.cards.filter((x) => x.subject === id),
    due = cards.filter((x) => x.due <= ui.today)
  const time = (x: Subject) => spent(l.sessions.filter((y) => y.target === x.id))
  const level = subjectTrack(ui.t, id)
  const close = () => show('')
  return (
    <>
      {!subject ? (
        <section className="panel stack">
          <div className="between">
            <h2>Study goals</h2>
            <button className="textbtn" onClick={() => show('edit')}>
              <Plus size={16} />
              New subject
            </button>
          </div>
          {list.map((x) => (
            <button className="inscription" key={x.id} onClick={() => open(x.id)}>
              <span className="between">
                <strong>{x.name}</strong>
                <ChevronRight size={16} />
              </span>
              <small>
                {duration(time(x))} / {duration(x.target * 60)} · {x.skill}
              </small>
              <Bar label="Study goal" value={Math.min(1, time(x) / (60 * x.target))} />
            </button>
          ))}
          {!list.length && (
            <p>
              {archived
                ? 'No archived subjects.'
                : 'Create a subject to set a goal, log study time and build a flashcard deck.'}
            </p>
          )}
          <button className="textbtn" onClick={() => toggle(!archived)}>
            {archived ? 'Active subjects' : 'Archived subjects'}
          </button>
        </section>
      ) : (
        <>
          <div className="between">
            <button className="textbtn" onClick={() => open('')}>
              <ArrowLeft size={16} />
              All subjects
            </button>
            <button className="textbtn" onClick={() => show('edit')}>
              Edit goal
            </button>
          </div>
          <div className="split training-split">
            <section className="panel stack">
              <span className="eyebrow">
                {subject.skill} · Level {level.level} {level.rank}
              </span>
              <h2>{subject.name}</h2>
              <div>
                <small>
                  Subject XP ·{' '}
                  {level.max
                    ? 'Master'
                    : level.within + ' / ' + level.need + ' · ' + level.earn + '% rate'}
                </small>
                <Bar label="Subject experience" value={level.ratio} />
              </div>
              {subject.objective && <p className="pre">{subject.objective}</p>}
              <div className="between">
                <strong>
                  {duration(time(subject))} / {duration(subject.target * 60)}
                </strong>
                <span className="gold">
                  {time(subject) >= subject.target * 60 ? 'Goal reached' : subject.due}
                </span>
              </div>
              <Bar label="Study goal" value={Math.min(1, time(subject) / (60 * subject.target))} />
              {!subject.archived && (
                <>
                  <LogControls ui={ui} id={id} log={log} />
                  {ai && (
                    <button className="secondary" onClick={() => show('ai')}>
                      <Sparkles size={17} />
                      Study assistant
                    </button>
                  )}
                </>
              )}
              <button
                className="textbtn"
                disabled={l.timer?.target === id}
                onClick={async () => {
                  if (await send(ui, { op: 'archive', id })) open('')
                }}
              >
                {subject.archived ? 'Restore subject' : 'Archive subject'}
              </button>
            </section>
            <section className="panel stack">
              <div className="between">
                <h2>
                  <Layers size={19} />
                  Flashcards
                </h2>
                <button className="textbtn" onClick={() => edit(freshCard(id, ui.today))}>
                  Add card
                </button>
              </div>
              {!!due.length && (
                <button className="primary" onClick={() => show('review')}>
                  Review due cards ({due.length})
                </button>
              )}
              {!cards.length && <p>Add a question and answer to start reviewing this subject.</p>}
              {cards.map((x) => (
                <button key={x.id} className="inscription" onClick={() => edit(x)}>
                  <strong>{x.front}</strong>
                  <small>{x.due <= ui.today ? 'Due today' : 'Next review · ' + x.due}</small>
                </button>
              ))}
            </section>
          </div>
          {mode === 'review' && <Review ui={ui} initial={due} close={close} />}
          {mode === 'ai' && <Assistant ui={ui} subject={subject} close={close} />}
          {card && <EditCard ui={ui} initial={card} close={() => edit(undefined)} />}
        </>
      )}
      {mode === 'edit' && <SubjectForm ui={ui} subject={subject} close={close} open={open} />}
    </>
  )
}
