import { useState } from 'react'
import {
  Book,
  Crown,
  Flame,
  Gem,
  Star,
  Shield,
  Heart,
  Medal,
  Sword,
  Hammer,
  LockKeyhole,
  Gift,
  Plus,
  Check,
  ChevronRight,
  ScrollText,
  Trophy as Cup,
} from 'lucide-react'
import { Dialog, type UI, Portrait } from '../ui.tsx'
import { gear, icons, newReward, trophies, type Reward } from './model.ts'
import { act, cash, NumberBox, Picture } from './shared.tsx'
const symbols = { Book, Crown, Flame, Gem, Star, Shield, Heart, Medal, Sword, Hammer }
export function Badge({ name }: { name: string }) {
  const Symbol = symbols[name as keyof typeof symbols] ?? Star
  return (
    <span className="medallion">
      <Symbol size={22} />
    </span>
  )
}
export function Player({ ui }: { ui: UI }) {
  const kit = ui.save.realm.loadout
  const outfit = gear.filter((x) => x[0] === 'Outfit').findIndex((x) => x[1] === kit.Outfit)
  return (
    <span className={'player ' + (kit.Frame ?? '')}>
      {outfit < 0 ? (
        <Portrait avatar={ui.p.avatar} />
      ) : (
        <span
          className="portrait outfit"
          style={{
            backgroundPosition: (outfit % 2 ? '100%' : '0') + ' ' + (outfit > 1 ? '100%' : '0'),
          }}
        />
      )}
      {kit.Emblem && <Badge name={kit.Emblem} />}
    </span>
  )
}
export function Portal(ui: UI) {
  const r = ui.save.realm,
    latest = r.trophies.at(-1)
  const event = r.logs
    .filter((x) => ['Plan', 'Important date'].includes(x.kind) && x.date >= ui.today)
    .sort((a, b) => a.date.localeCompare(b.date))[0]
  return (
    <div className="stack portals">
      <div className="gateways">
        {ui.p.enabled.includes('mental') && (
          <button onClick={() => ui.go('Sanctuary')}>
            <Flame color="#ba98ff" />
            Sanctuary
          </button>
        )}
        {ui.p.enabled.includes('financial') && (
          <button onClick={() => ui.go('Treasury')}>
            <Gem color="#46d4c9" />
            Treasury
          </button>
        )}
        {ui.p.enabled.includes('family') && (
          <button onClick={() => ui.go('Hearth')}>
            <Heart color="#fa8cab" />
            Hearth
          </button>
        )}
        <button onClick={() => ui.go('Rewards')}>
          <Gift className="gold" />
          Rewards
        </button>
      </div>
      {event && ui.p.enabled.includes('family') && (
        <button className="between wide" onClick={() => ui.go('Hearth')}>
          <span>Family calendar · {event.date}</span>
          <ChevronRight size={16} />
        </button>
      )}
      {latest && (
        <button className="latest" onClick={() => ui.go('Inventory')}>
          <Badge name={latest.icon} />
          <span className="grow">
            <small>Latest achievement</small>
            <strong>{latest.title}</strong>
          </span>
          <ChevronRight size={17} />
        </button>
      )}
    </div>
  )
}
export function ProfileLinks(ui: UI) {
  return (
    <div className="gateways profile-links">
      <button onClick={() => ui.go('Rewards')}>
        <Gift />
        Reward shop
      </button>
      <button onClick={() => ui.go('Inventory')}>
        <Cup />
        Inventory
      </button>
      <button onClick={() => ui.go('Chronicle')}>
        <ScrollText />
        Life timeline
      </button>
    </div>
  )
}
function RewardEditor({ ui, item, close }: { ui: UI; item: Reward; close: () => void }) {
  const [x, set] = useState(item),
    [revision] = useState(ui.save.realm.revision)
  const patch = (v: Partial<Reward>) => set({ ...x, ...v })
  const exists = ui.save.realm.rewards.some((y) => y.id === x.id)
  return (
    <Dialog title={exists ? 'Edit reward' : 'New reward'} close={close}>
      <div className="stack">
        <label>
          Reward name
          <input value={x.name} maxLength={160} onChange={(e) => patch({ name: e.target.value })} />
        </label>
        <label>
          Description
          <textarea
            maxLength={2000}
            value={x.notes}
            onChange={(e) => patch({ notes: e.target.value })}
          />
        </label>
        <label>
          Category
          <input
            maxLength={80}
            value={x.category}
            onChange={(e) => patch({ category: e.target.value })}
          />
        </label>
        <div className="dates">
          <NumberBox label="Coin cost" whole value={x.cost} set={(cost) => patch({ cost })} />
          <NumberBox
            label={'Budget · ' + ui.save.realm.currency}
            value={x.budget}
            set={(budget) => patch({ budget })}
          />
        </div>
        <Picture src={x.photo} set={(photo) => patch({ photo })} />
        <label className="toggle">
          <input
            type="checkbox"
            checked={x.available}
            onChange={(e) => patch({ available: e.target.checked })}
          />
          Available
        </label>
        <button
          className="primary"
          disabled={!x.name.trim() || !x.cost || !x.category.trim()}
          onClick={async () => {
            if (await act(ui, { op: 'reward', value: x }, revision)) close()
          }}
        >
          Save reward
        </button>
        {exists && (
          <button
            className="danger"
            onClick={async () => {
              if (
                confirm('Remove this reward? Redemption history stays saved.') &&
                (await act(ui, { op: 'drop', id: x.id }, revision))
              )
                close()
            }}
          >
            Remove reward
          </button>
        )}
      </div>
    </Dialog>
  )
}
function Shop(ui: UI) {
  const r = ui.save.realm
  const [draft, edit] = useState<Reward>(),
    [category, choose] = useState(''),
    [purchase, buy] = useState<{ item: Reward; revision: number }>(),
    [busy, wait] = useState(false)
  const selected = r.rewards.filter((x) => !category || category === x.category)
  return (
    <>
      <div className="between">
        <h2>Personal rewards</h2>
        <button className="primary" onClick={() => edit(newReward())}>
          <Plus size={17} />
          New reward
        </button>
      </div>
      <p>
        Use coins for optional treats. Rest, necessities and family time are always yours. No real
        purchase is made.
      </p>
      {!r.rewards.length && (
        <section className="panel stack">
          <h3>Start a wish list</h3>
          <div className="choices">
            {[
              'New game',
              'Sneakers',
              'Watch',
              'New outfit',
              'Cologne',
              'Gaming upgrade',
              'New gadget',
              'Concert night',
            ].map((name, i) => (
              <button key={name} onClick={() => edit({ ...newReward(), name, cost: 50 + i * 10 })}>
                {name}
              </button>
            ))}
          </div>
        </section>
      )}
      {!!r.rewards.length && (
        <select
          aria-label="Reward category"
          value={category}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">All categories</option>
          {[...new Set(r.rewards.map((x) => x.category))].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      )}
      <div className="book-grid">
        {selected.map((x) => (
          <section className="panel stack" key={x.id}>
            {x.photo && <img alt="" className="realm-photo" src={x.photo} />}
            <div className="between">
              <span className="eyebrow">{x.category}</span>
              <button className="textbtn" onClick={() => edit(x)}>
                Edit reward
              </button>
            </div>
            <h3>{x.name}</h3>
            <p>{x.notes}</p>
            {!!x.budget && <small>Budget · {cash(ui, x.budget)}</small>}
            <button
              disabled={!x.available || ui.t.coins < x.cost}
              className="secondary"
              onClick={() => buy({ item: x, revision: r.revision })}
            >
              {!x.available
                ? 'Unavailable'
                : ui.t.coins < x.cost
                  ? 'Need ' + (x.cost - ui.t.coins) + ' more'
                  : 'Redeem'}{' '}
              · {x.cost} coins
            </button>
          </section>
        ))}
      </div>
      <section className="panel stack">
        <h2>Redemption history</h2>
        {!r.purchases.length && <p>No redemptions yet.</p>}
        {r.purchases
          .slice()
          .reverse()
          .map((x) => (
            <div className="between" key={x.tx}>
              <div>
                {x.name}
                <small>{x.date}</small>
              </div>
              <strong className="gold">−{x.cost}</strong>
            </div>
          ))}
      </section>
      {draft && (
        <RewardEditor
          ui={ui}
          item={draft}
          close={() => {
            edit(undefined)
            choose('')
          }}
        />
      )}
      {purchase && (
        <Dialog title="Redeem reward?" close={() => buy(undefined)}>
          <div className="stack">
            <p>
              Spend {purchase.item.cost} coins for {purchase.item.name}? You’ll have{' '}
              {ui.t.coins - purchase.item.cost} coins left. This only records your decision.
            </p>
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                wait(true)
                if (await act(ui, { op: 'redeem', id: purchase.item.id }, purchase.revision))
                  buy(undefined)
                wait(false)
              }}
            >
              Confirm redemption
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
function Inventory(ui: UI) {
  const r = ui.save.realm,
    earned = (id: string) => r.trophies.find((x) => x.id === id)
  const [adding, show] = useState(false),
    [title, set] = useState(''),
    [icon, choose] = useState('Crown')
  return (
    <>
      <section className="panel stack">
        <div className="flex bio">
          <Player ui={ui} />
          <div>
            <h2>{ui.p.name}</h2>
            <p>{r.loadout.Title || ui.level.rank}</p>
          </div>
        </div>
        <h2>Equipment</h2>
        {['Title', 'Outfit', 'Frame', 'Emblem', 'Theme'].map((slot) => (
          <div key={slot}>
            <h3>{slot}</h3>
            <div className="choices">
              {gear
                .filter((x) => x[0] === slot)
                .map(([, name, key]) => {
                  const equipped = r.loadout[slot] === name
                  return (
                    <button
                      key={name}
                      disabled={!earned(key)}
                      aria-pressed={equipped}
                      onClick={() => act(ui, { op: 'equip', slot, name: equipped ? '' : name })}
                    >
                      {!earned(key) ? (
                        <LockKeyhole size={14} />
                      ) : equipped ? (
                        <Check size={15} />
                      ) : null}
                      {name}
                      {!earned(key) &&
                        ' · ' +
                          (key === 'secret' ? 'Hidden' : trophies.find((x) => x[0] === key)?.[1])}
                    </button>
                  )
                })}
            </div>
          </div>
        ))}
        <small>Select an equipped item again to restore the default.</small>
      </section>
      <div className="between">
        <h2>Trophies</h2>
        <button className="textbtn" onClick={() => show(true)}>
          <Plus size={16} />
          Custom trophy
        </button>
      </div>
      <div className="book-grid">
        {[
          ...r.trophies,
          ...trophies
            .filter(([key]) => !earned(key))
            .map(([id, title, icon]) => ({ id, title, icon, date: '' })),
        ].map((x) => {
          const hidden = x.id === 'secret' && !x.date
          return (
            <div key={x.id} className={'latest ' + (!x.date ? 'unearned' : '')}>
              <Badge name={hidden ? 'Gem' : x.icon} />
              <div>
                <strong>{hidden ? 'Hidden achievement' : x.title}</strong>
                <small>
                  {x.date ||
                    (hidden ? 'Discover through play' : trophies.find((y) => x.id === y[0])?.[3])}
                </small>
              </div>
            </div>
          )
        })}
      </div>
      {adding && (
        <Dialog title="Custom achievement" close={() => show(false)}>
          <div className="stack">
            <label>
              Milestone reached
              <input
                maxLength={160}
                value={title}
                onChange={(e) => set(e.target.value)}
                placeholder="My smoke-free milestone"
              />
            </label>
            <div className="choices">
              {icons.map((x) => (
                <button key={x} aria-pressed={icon === x} aria-label={x} onClick={() => choose(x)}>
                  <Badge name={x} />
                </button>
              ))}
            </div>
            <small>Custom trophies are permanent and carry no XP or coin bonus.</small>
            <button
              className="primary"
              disabled={!title.trim()}
              onClick={async () => {
                if (await act(ui, { op: 'custom', title, icon })) {
                  show(false)
                  set('')
                }
              }}
            >
              Unlock trophy
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
export function Hall(ui: UI) {
  const r = ui.save.realm
  return (
    <div className="realm stack">
      <section className="realm-head">
        <span className="eyebrow">
          Level {ui.level.level} · {r.loadout.Title || ui.level.rank}
        </span>
        <h1>{ui.page === 'Rewards' ? 'Reward shop' : 'Inventory'}</h1>
        <p>
          {ui.t.coins} Limit Coins · {r.trophies.length} achievements
        </p>
      </section>
      <div className="booktabs">
        {(['Rewards', 'Inventory', 'Chronicle'] as const).map((x) => (
          <button key={x} aria-pressed={ui.page === x} onClick={() => ui.go(x)}>
            {x}
          </button>
        ))}
      </div>
      {ui.page === 'Rewards' ? <Shop {...ui} /> : <Inventory {...ui} />}
    </div>
  )
}
