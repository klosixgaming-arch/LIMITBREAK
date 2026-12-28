import { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  ChevronRight,
  CircleHelp,
  Compass,
  Search,
} from 'lucide-react'
import { guides, topics, matches, tour, type Topic } from './guides.ts'
import { Bar, Dialog, Portrait, type UI } from './ui.tsx'
import './journey.css'

const firstSteps: Record<string, string> = {
  'Build strength':
    'After your next workout, save your sets in Training Hall. They’ll be waiting when you return.',
  'Find balance':
    'Try a check-in in Sanctuary. Give yourself a moment to notice how you feel today.',
  'Learn more':
    'Pick a book in Royal Library. Save your first session, even if you read just a few pages.',
  'Stay consistent':
    'Choose a small routine you can repeat. Open Quests to make it your first habit.',
  'Plan finances': 'Pick one category in Treasury and set a budget for this month.',
  'Create more': 'Open Quests and give your project one milestone you can finish this week.',
  'Connect with family': 'Open Hearth after your next outing and save a memory of who was there.',
}
type Screen = 'welcome' | 'index' | 'tour' | 'topic'
export function Journey({ ui, welcome }: { ui: UI; welcome: boolean }) {
  const [screen, show] = useState<Screen>(welcome ? 'welcome' : 'index')
  const [step, move] = useState(0)
  const [topic, read] = useState<Topic>('daily')
  const [query, search] = useState('')
  const start = () => {
    move(0)
    show('tour')
  }
  const library = () => show('index')
  const { p, level } = ui
  if (screen === 'welcome')
    return (
      <Dialog
        key="welcome"
        className="journey-welcome"
        title="Welcome to the journey"
        close={ui.close}
      >
        <div className="journey-intro">
          <span className="journey-portrait">
            <Portrait avatar={p.avatar} />
          </span>
          <h3>{p.name}</h3>
          <div className="eyebrow">
            Level {level.level} · {level.rank} · {p.mode}
          </div>
          <p>
            {firstSteps[p.goals[0]] ??
              'Start with one thing you did today. Log it on Home and watch your character grow.'}
          </p>
          <button className="primary wide" onClick={start}>
            <Compass size={19} />
            Take the quick tour
          </button>
          <button className="secondary wide" onClick={ui.close}>
            Begin journey <ArrowRight size={17} />
          </button>
          <small>
            Find tutorials anytime under <CircleHelp aria-label="the help button" size={15} /> or
            Profile.
          </small>
        </div>
      </Dialog>
    )
  if (screen === 'index') {
    const list = topics.filter((key) => matches(key, query))
    return (
      <Dialog key="index" className="journey-library" title="Tutorials" close={ui.close}>
        <div className="guide-search">
          <Search size={18} />
          <input
            type="search"
            aria-label="Search tutorials"
            placeholder="Search topics, skills or actions"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        {!query.trim() && (
          <div className="guide-start">
            <button onClick={start}>
              <span>
                <span className="eyebrow">
                  <Compass size={17} />
                  First steps
                </span>
                <strong className="title">Quick tour</strong>
                <small>Four steps to get started</small>
              </span>
              <ChevronRight />
            </button>
          </div>
        )}
        <div className="between guide-label">
          <span className="eyebrow" aria-live="polite">
            {query.trim() ? list.length + ' results' : 'All ' + topics.length + ' guides'}
          </span>
          {query ? (
            <button className="textbtn" onClick={() => search('')}>
              Clear search
            </button>
          ) : (
            p.created && (
              <button className="textbtn" onClick={() => show('welcome')}>
                Replay welcome
              </button>
            )
          )}
        </div>
        {!list.length && <p>Try “XP”, “hygiene” or “backup”.</p>}
        {list.map((key) => {
          const g = guides[key],
            Icon = g.icon
          return (
            <button
              key={key}
              className="guide-row"
              onClick={() => {
                read(key)
                show('topic')
              }}
            >
              <span className="guide-mark">
                <Icon size={19} />
              </span>
              <span className="grow">
                {g.title}
                <small>{g.where}</small>
              </span>
              <ChevronRight size={17} />
            </button>
          )
        })}
      </Dialog>
    )
  }
  const touring = screen === 'tour'
  const key = touring ? tour[step] : topic
  const g = guides[key],
    Icon = g.icon
  const last = step === tour.length - 1
  const art = 'art' in g ? g.art : 'citadel'
  const back = () => {
    if (!touring) library()
    else if (step) move(step - 1)
    else show(welcome ? 'welcome' : 'index')
  }
  return (
    <Dialog
      key={screen + key}
      className="journey-lesson"
      title={touring ? 'Quick tour' : 'Tutorials'}
      close={ui.close}
    >
      {touring && (
        <div className="tour-progress" aria-label={'Step ' + (step + 1) + ' of ' + tour.length}>
          {tour.map((id, i) => (
            <i key={id} className={i <= step ? 'lit' : ''} />
          ))}
        </div>
      )}
      <div className={'guide-hero guide-' + art}>
        <span className="eyebrow">
          <Icon size={17} />
          {touring ? 'Step ' + (step + 1) + ' of ' + tour.length : 'Player guide'}
        </span>
        <h3>{g.title}</h3>
        <small>{g.where}</small>
      </div>
      {key === 'levels' && (
        <div className="tour-level">
          <div className="between">
            <b>Level {level.level}</b>
            <small>
              {level.within} / {level.need} XP
            </small>
          </div>
          <Bar value={level.ratio} label="Current character progress" />
        </div>
      )}
      <ol className="guide-steps">
        {g.steps.map((text, i) => (
          <li key={i}>{text}</li>
        ))}
      </ol>
      {touring ? (
        <div className="tour-actions">
          <button className="secondary" onClick={back}>
            <ArrowLeft size={16} /> Back
          </button>
          <button className="primary" onClick={() => (last ? ui.close() : move(step + 1))}>
            {last ? 'Finish tour' : 'Next'} <ArrowRight size={16} />
          </button>
        </div>
      ) : (
        <button className="primary wide" onClick={() => g.launch(ui)}>
          {g.action}
          <ArrowRight size={17} />
        </button>
      )}
      <button className="textbtn wide" onClick={library}>
        <BookOpenText size={17} />
        All tutorials
      </button>
    </Dialog>
  )
}
