import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, totals, day, fresh, active } from '../src/engine.ts'
import { awardTrophies, checkRealm, newLog, newReward } from '../src/realm/model.ts'
import { derive, seal, unseal } from '../src/realm/vault.ts'
const now = new Date('2026-12-27T11:00:00')
const date = day(now)
function action(s, action, rev = s.realm.revision) {
  apply(s, { type: 'realm', action, revision: rev }, now)
  awardTrophies(s, now)
  checkRealm(s)
}
const log = (kind, title = 'Test') => ({ ...newLog(kind, date), title, notes: 'Private details' })
const entry = (s, value, credit = false) => action(s, { op: 'entry', value, credit })
const quick = (s, item) => apply(s, { type: 'log', item, source: date + '/' + item }, now)
const prefs = { op: 'prefs', alerts: true, sound: false, currency: 'USD', bonus: 7 }
test('Mood values and difficult days never change participation credit', () => {
  for (const mood of [1, 3, 5]) {
    const s = fresh(),
      x = { ...log('Check-in'), mood }
    entry(s, x, true)
    assert.equal(totals(s.ledger).xp, 15)
    assert.throws(() => entry(s, log('Check-in'), true))
    entry(s, { ...x, mood: 2 })
    assert.equal(totals(s.ledger).xp, 15)
    assert(!JSON.stringify(s.ledger).includes(x.notes))
    action(s, { op: 'remove', id: x.id })
    assert.equal(totals(s.ledger).xp, 0)
  }
})
test('Journal and quick credit match in both orders, no private text in ledger', () => {
  const s = fresh(),
    j = log('Journal')
  quick(s, 'journal')
  entry(s, j, true)
  action(s, { op: 'remove', id: j.id })
  assert.equal(totals(s.ledger).xp, 15)
  const other = fresh()
  entry(other, j, true)
  assert.throws(() => quick(other, 'journal'))
  assert.throws(() => entry(other, { ...j, date: '2026-12-20' }))
  assert.equal(totals(other.ledger).xp, 15)
})
test('Financial amounts, goals, debt and account losses never award XP or incur losses', () => {
  const s = fresh()
  action(s, prefs)
  for (const kind of ['Debt', 'Net worth', 'Savings', 'Financial milestone', 'Wellness goal']) {
    const x = { ...log(kind), amount: 100000, target: 200000, done: true }
    entry(s, x)
    entry(s, { ...x, amount: 2 })
    assert.throws(() => entry(s, log(kind), true))
  }
  apply(s, { type: 'tick' }, new Date('2028-09-01'))
  assert.equal(s.ledger.length, 0)
  assert(s.realm.trophies.some((t) => t.id === 'wealth'))
  entry(s, log('Budget'), true)
  assert.throws(() => entry(s, log('Budget')))
  entry(s, log('Education'), true)
  assert.equal(totals(s.ledger).xp, 15)
})
test('Family events, profiles and plans are optional and memories cannot double-credit', () => {
  const s = fresh(),
    p = log('Plan')
  entry(s, p)
  assert.throws(() => entry(s, log('Profile'), true))
  entry(s, { ...p, kind: 'Memory' }, true)
  entry(s, log('Memory'), true)
  assert.equal(totals(s.ledger).xp, 15)
  assert.equal(s.realm.logs.length, 2)
  assert.equal(active(s)[0].item, 'family')
})
test('Coin costs are independent from XP. Stale redemption and overspending fail', () => {
  const s = fresh(),
    x = { ...newReward(), name: 'Personal treat', cost: 2 }
  quick(s, 'workout')
  action(s, { op: 'reward', value: x })
  const rev = s.realm.revision,
    spend = { op: 'redeem', id: x.id }
  action(s, spend)
  assert.throws(() => action(s, spend, rev))
  assert.throws(() => action(s, spend))
  assert.equal(totals(s.ledger).coins, 1)
  assert.equal(totals(s.ledger).xp, 15)
  action(s, { op: 'drop', id: x.id })
  assert.equal(s.realm.purchases[0].name, 'Personal treat')
  apply(s, { type: 'undo', id: s.ledger[0].id }, now)
  assert.equal(totals(s.ledger).coins, 0)
  assert.equal(totals(s.ledger).adjustment, 2)
  quick(s, 'workout')
  assert.equal(totals(s.ledger).coins, 1)
  checkRealm(s)
})
test('Automatic trophies, coin bonuses and equipped gear persist across undo without replay', () => {
  const s = fresh()
  action(s, prefs)
  assert.throws(() => action(s, { op: 'equip', slot: 'Outfit', name: 'Ranger' }))
  quick(s, 'workout')
  awardTrophies(s, now)
  awardTrophies(s, now)
  assert.equal(totals(s.ledger).coins, 10)
  action(s, { op: 'equip', slot: 'Outfit', name: 'Ranger' })
  apply(s, { type: 'undo', id: 'tx-1' }, now)
  assert.equal(s.realm.loadout.Outfit, 'Ranger')
  assert.equal(totals(s.ledger).coins, 7)
  quick(s, 'workout')
  awardTrophies(s, now)
  assert.equal(totals(s.ledger).coins, 10)
  action(s, { op: 'custom', title: 'Milestone', icon: 'Heart' })
  assert.throws(() => action(s, { op: 'custom', title: 'Milestone', icon: 'Heart' }))
  assert.equal(totals(s.ledger).coins, 10)
})
test('Invalid media, corrupt redemptions and locked gear fail restore validation', () => {
  const s = fresh()
  assert.throws(() => entry(s, { ...log('Memory'), photo: 'data:text/html,abc' }))
  assert.throws(() =>
    action(s, { op: 'reward', value: { ...newReward(), name: 'Negative', cost: -1 } }),
  )
  assert.throws(() => action(s, { op: 'prefs', ...prefs, cue: 'https://example.com/test.wav' }))
  s.realm.loadout.Theme = 'Jade'
  assert.throws(() => checkRealm(s))
  delete s.realm.loadout.Theme
  s.realm.purchases.push({ tx: 'bad' })
  assert.throws(() => checkRealm(s))
})
test('Passphrase backup round trip, distinct IVs, wrong password and damaged file', async () => {
  const text = JSON.stringify({ notes: 'Private journal content 🗡'.repeat(3500) })
  const key = await derive('my personal passphrase')
  const box = await seal(text, key)
  assert.notEqual(box.iv, (await seal(text, key)).iv)
  assert.equal(await unseal(box, key), text)
  await assert.rejects(unseal(box, await derive('wrong passphrase', box.salt)))
  await assert.rejects(unseal({ ...box, data: box.data.slice(8) }, key))
})
