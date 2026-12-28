import { tiers, tierLoss, sharesOfLoss, type Tier } from './rules.ts'
import type { Profile } from './engine.ts'

export function Importance({ tier, change }: { tier: Tier; change: (v: Tier) => void }) {
  return (
    <label>
      Importance
      <select value={tier} onChange={(e) => change(e.target.value as Tier)}>
        {tiers.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
      <small>Sets the cost of a required miss. Optional quests never cost XP.</small>
    </label>
  )
}
export function LossPreview({
  loss,
  maximum,
  raw,
  prior = 0,
  recurring = false,
}: {
  loss: number
  maximum: number
  raw: number
  prior?: number
  recurring?: boolean
}) {
  const shares = sharesOfLoss(loss)
  return (
    <>
      <strong className="loss">Up to −{loss} XP</strong> from your character
      <p>
        Up to −{shares.attribute} attribute XP and −{shares.skill} skill XP. A miss resets this
        streak. Levels can drop.
      </p>
      {raw > loss && (
        <p>Reduced from {raw} XP by your limits. Review your penalty caps in Settings.</p>
      )}
      {recurring && (
        <p>
          Each paid miss of this quest adds 25% of the first penalty to the next, up to double.
          Resets by due month. {prior > 0 && <>Current increase +{Math.min(4, prior) * 25}%. </>}
          With level increases, the accepted maximum is {maximum} character XP per miss.
        </p>
      )}
      {!recurring && prior > 0 && (
        <p>
          Includes a {Math.min(4, prior) * 25}% repeat increase for this activity in the same due
          month.
        </p>
      )}
    </>
  )
}
export function TierGuide({ p, level }: { p: Profile; level: number }) {
  return (
    <details className="tier-guide">
      <summary>Importance tiers · Level {level}</summary>
      <small>
        First required miss at your level, before the applicable cap. Optional and protected
        activities cost 0 XP.
      </small>
      {tiers.map((t) => (
        <div className="between" key={t}>
          <span>{t}</span>
          <b>{tierLoss(p.mode, t, level)} XP</b>
        </div>
      ))}
      <small>
        Except for weekly workout goals, repeated paid misses of the same quest in one due month add
        25% each, up to double. Changing caps cannot raise the limits you already accepted.
      </small>
    </details>
  )
}
