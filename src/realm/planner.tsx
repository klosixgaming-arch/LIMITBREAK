import { useAI, PhoneProgress } from '../phone/ai.tsx'
import { pcModel } from '../device.ts'
import { useState } from 'react'
import { MapPin, Sparkles } from 'lucide-react'
import { type UI } from '../ui.tsx'
import { assist } from './shared.tsx'
import { newLog, type Log } from './model.ts'
const ideas = {
  Marriage: [
    [
      'First-date replay',
      'Recreate an early shared meal or make a snack together. Each choose one photo and share the story behind it.',
    ],
    [
      'Photo walk for two',
      'Take turns choosing the route on a familiar walk. Find three details in a shared color and choose a favorite photo together.',
    ],
    [
      'A small kindness',
      'Leave a handwritten thank-you for one specific thing you appreciated this week.',
    ],
  ],
  Fatherhood: [
    [
      'Invent a hero',
      'Draw a character together and take turns telling a story. For younger kids, let them choose colors. Older kids can make a three-panel comic.',
    ],
    [
      'Backyard expedition',
      'On a familiar supervised route, spot three colors together. Older kids can draw the route and label what they found.',
    ],
    [
      'Build a family museum',
      'Choose three household objects together. Have your child invent a story for each and lead a tour.',
    ],
  ],
  Family: [
    [
      'Family games night',
      'Each person chooses one short game. Take turns making up a new rule and keep a list of favorites.',
    ],
    [
      'Neighborhood field guide',
      'Walk a familiar route together. Sketch interesting sights and create a map at home.',
    ],
    [
      'Start a tradition',
      'Pick a favorite meal and invite everyone to share a story. Save a picture or note to revisit next year.',
    ],
  ],
}
type Idea = { front: string; back: string; link?: string }
export async function places(lat: number, lon: number) {
  const pos = lat.toFixed(2) + ',' + lon.toFixed(2)
  const around = '(around:3500,' + pos + ')'
  const q =
    '[out:json][timeout:12];(nwr' +
    around +
    '[leisure=park][name];nwr' +
    around +
    '[tourism=museum][name];nwr' +
    around +
    '[amenity~"^(library|restaurant|cinema)$"][name];);out tags center 20;'
  const [near, forecast] = await Promise.allSettled([
    fetch('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q), {
      signal: AbortSignal.timeout(18000),
      referrerPolicy: 'no-referrer',
    }).then((x) => x.json()),
    fetch(
      'https://api.open-meteo.com/v1/forecast?latitude=' +
        lat.toFixed(2) +
        '&longitude=' +
        lon.toFixed(2) +
        '&current=temperature_2m,precipitation',
      { signal: AbortSignal.timeout(9500), referrerPolicy: 'no-referrer' },
    ).then((x) => x.json()),
  ])
  const items: Idea[] = []
  if (near.status === 'fulfilled' && Array.isArray(near.value.elements))
    for (const e of near.value.elements) {
      const t = e.tags
      if (
        !t ||
        typeof t.name !== 'string' ||
        !['node', 'way', 'relation'].includes(e.type) ||
        !Number.isSafeInteger(e.id)
      )
        continue
      const link = 'https://www.openstreetmap.org/' + e.type + '/' + e.id
      const address = [t['addr:housenumber'], t['addr:street'], t['addr:city']]
        .filter(Boolean)
        .join(' ')
      items.push({
        front: t.name,
        back: [
          t.amenity || t.tourism || t.leisure,
          address,
          t.opening_hours && 'Listed hours · ' + t.opening_hours,
          t.fee && 'Fee listed · ' + t.fee,
        ]
          .filter(Boolean)
          .join(' · '),
        link,
      })
    }
  const current = forecast.status === 'fulfilled' ? forecast.value?.current : null
  return {
    items,
    weather:
      current && Number.isFinite(current.temperature_2m) && Number.isFinite(current.precipitation)
        ? current.temperature_2m + ' °C · ' + current.precipitation + ' mm precipitation'
        : 'Weather unavailable',
  }
}
export function Planner({
  ui,
  circle,
  select,
  quest,
}: {
  ui: UI
  circle: Log['circle']
  select: (x: Log) => void
  quest: (x: Log) => void
}) {
  const [ask, set] = useState(''),
    [where, choose] = useState('Any setting'),
    [results, list] = useState<Idea[]>(),
    [busy, work] = useState(false),
    [error, warn] = useState(''),
    [weather, report] = useState(''),
    [consent, allow] = useState(false)
  const ai = useAI()
  const base = ideas[circle]
    .map(([front, back]) => ({ front, back }))
    .filter((_, i) => where === 'Any setting' || (where === 'At home' ? i !== 1 : i === 1))
  async function search(local: boolean) {
    work(true)
    warn('')
    list(undefined)
    try {
      if (local) {
        const p = await new Promise<GeolocationPosition>((ok, no) =>
          navigator.geolocation.getCurrentPosition(ok, no, { timeout: 12000 }),
        )
        const r = await places(p.coords.latitude, p.coords.longitude)
        list(r.items)
        report(r.weather)
        if (!r.items.length)
          warn('No places returned. Check the connection or use the offline ideas.')
      } else {
        const data = await assist('family', [circle, where, ask, weather].join(' · '))
        // Keep obviously incompatible places out of a request for indoor ideas.
        const indoor = where === 'At home' || /\b(indoors?|at home|inside)\b/i.test(ask)
        const matches = indoor
          ? data.filter(
              (x) =>
                !/\b(outdoors?|outside|backyard|beach|playground|hiking)\b/i.test(
                  x.front + ' ' + x.back,
                ),
            )
          : data
        list(matches)
        if (!matches.length)
          warn('No matching AI ideas. Try a different request or pick an offline idea.')
      }
    } catch (e) {
      warn(
        local
          ? 'Nearby search unavailable. Check permission and connectivity.'
          : !pcModel && e instanceof Error
            ? e.message
            : 'Local AI unavailable. You can still choose an offline idea.',
      )
    } finally {
      work(false)
    }
  }
  return (
    <div className="stack">
      <section className="panel stack">
        <h2>
          <Sparkles size={20} />
          Activity planner
        </h2>
        <label>
          Setting
          <select
            value={where}
            onChange={(e) => {
              choose(e.target.value)
              list(undefined)
            }}
          >
            {['Any setting', 'At home', 'Outing'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {ai && (
          <>
            <label>
              What would you like to do?
              <textarea
                maxLength={1100}
                value={ask}
                onChange={(e) => set(e.target.value)}
                placeholder="Interests, age range, time, budget, transport and what you’ve done before"
              />
            </label>
            <small>
              Use broad age ranges. Only your request, group, setting and displayed weather are used
              by the local model. No profiles or photos are sent.
            </small>
            <label className="toggle">
              <input type="checkbox" checked={consent} onChange={(e) => allow(e.target.checked)} />
              Allow local AI for this request
            </label>
            <button
              className="primary"
              disabled={!consent || !ask.trim() || busy}
              onClick={() => search(false)}
            >
              Suggest activities
            </button>
          </>
        )}
        <p>
          Nearby search sends your location rounded to 0.01° to OpenStreetMap’s Overpass API and
          Open-Meteo. Check listed hours and prices directly with each venue.
        </p>
        <button className="secondary" disabled={busy} onClick={() => search(true)}>
          <MapPin size={17} />
          Use location & find places
        </button>
        {weather && (
          <small>
            {weather} ·{' '}
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Open-Meteo
            </a>{' '}
            ·{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              © OpenStreetMap contributors
            </a>
          </small>
        )}
        {busy && (
          <>
            <p role="status">Looking for ideas…</p>
            <PhoneProgress />
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
      {results?.length ? (
        <button className="textbtn" onClick={() => list(undefined)}>
          Return to offline ideas
        </button>
      ) : (
        <h2>Offline ideas</h2>
      )}
      {(results?.length ? results : base).map((idea: Idea, i) => {
        const x: Log = {
          ...newLog('Plan', ui.today),
          title: idea.front.slice(0, 160),
          notes: [idea.back, idea.link].filter(Boolean).join('\n'),
          circle,
        }
        return (
          <section className="panel stack" key={i}>
            <h3>{idea.front}</h3>
            <p>{idea.back}</p>
            {idea.link && (
              <a target="_blank" rel="noreferrer" href={idea.link}>
                Map & source
              </a>
            )}
            <div className="choices">
              <button onClick={() => select(x)}>Calendar</button>
              <button onClick={() => select({ ...x, kind: 'Bucket list' })}>Bucket list</button>
              <button onClick={() => quest(x)}>Quest</button>
            </div>
          </section>
        )
      })}
    </div>
  )
}
