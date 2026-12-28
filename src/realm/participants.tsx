import { Check, Heart, Plus, UsersRound } from 'lucide-react'
import { newLog, type Log } from './model.ts'
import './participants.css'

export function participantsLabel(x: Log, people: Map<string, Log>) {
  return (
    x.participants
      ?.map((id) => people.get(id)?.title)
      .filter(Boolean)
      .join(', ') ?? ''
  )
}

export function Participants({
  members,
  selected,
  change,
  nickname,
  name,
  add,
  today,
  circle,
}: {
  members: Log[]
  selected: string[]
  change: (ids: string[]) => void
  nickname: string
  name: (v: string) => void
  add: (p: Log) => void
  today: string
  circle: Log['circle']
}) {
  const create = () => {
    if (!nickname.trim()) return
    const p = { ...newLog('Profile', today), circle, title: nickname.trim() }
    add(p)
    change([...selected, p.id])
    name('')
  }
  return (
    <section className="kin" aria-label="Family members">
      <div className="between">
        <h3>
          <UsersRound size={18} /> {'Who joined you?'}
        </h3>
        <small>{selected.length ? selected.length + ' selected' : 'Optional'}</small>
      </div>
      {members.length > 0 && (
        <div className="kin-list">
          {members.map((p) => {
            const on = selected.includes(p.id)
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                aria-label={p.title + ' · ' + p.circle}
                onClick={() =>
                  change(on ? selected.filter((id) => id !== p.id) : [...selected, p.id])
                }
              >
                <span className="kin-initial">
                  {on ? <Check size={17} /> : Array.from(p.title.trim())[0]}
                </span>
                <span>
                  {p.title}
                  <small>{p.circle}</small>
                </span>
              </button>
            )
          })}
        </div>
      )}
      <div className="kin-add">
        <input
          aria-label="New member nickname"
          maxLength={160}
          placeholder="New member nickname"
          value={nickname}
          onChange={(e) => name(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              create()
            }
          }}
        />
        <button type="button" className="secondary" disabled={!nickname.trim()} onClick={create}>
          <Plus size={15} /> Add
        </button>
      </div>
      <small>
        {nickname.trim()
          ? 'Tap Add to select this person before saving.'
          : 'Use nicknames only. New profiles are saved with this entry. You can also leave everyone unselected.'}
      </small>
    </section>
  )
}
export function FamilyNames({ x, people }: { x: Log; people: Map<string, Log> }) {
  const names = participantsLabel(x, people)
  return names ? (
    <small className="kin-names">
      <Heart size={14} />
      {names}
    </small>
  ) : null
}
