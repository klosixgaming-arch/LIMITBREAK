import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DAY,
  WEEK,
  SEASON,
  weekAt,
  monthAt,
  createInvite,
  invitation,
  parseLink,
  enroll,
  playerID,
  scorecard,
  ranking,
  champions,
  matches,
  validCard,
} from '../src/live.ts'
import { channelFor } from '../src/relay.ts'
const start = Date.UTC(2026, 9, 5)
const invite = createInvite('Night Watch', start)
const a = enroll(invite, 'Nova', start),
  b = enroll(invite, 'Jax', start)
const me = playerID(a),
  rival = playerID(b)
const row = (h, xp, id = 'a') => ({
  id,
  at: start + h * 3600000,
  kind: xp < 0 ? 'penalty' : 'award',
  xp,
  label: 'Private health log',
})
const card = (g, ledger, now, peers = []) =>
  scorecard({ ledger }, g, playerID(g), peers, now, {
    xp: 30,
    character: { level: 1 },
    attrs: { physical: 30 },
  })
const player = (g, ledger, now, peers = []) => ({
  ...card(g, ledger, now, peers),
  id: playerID(g),
  at: now,
})
test('guild invites round trip without signing credentials, reject malformed invites', () => {
  const link = invitation(a)
  assert.deepEqual(parseLink('https://example.org/#guild=' + link, start), invite)
  assert.equal(parseLink('#guild=oops'), undefined)
  assert.equal(parseLink('#guild=' + link, start - DAY), undefined)
  assert.throws(() => enroll(invite, '#', start))
  assert.notEqual(me, rival)
})
test('private relay messages authenticate sender, room and contents and exclude logs', async () => {
  const x = await channelFor(a),
    y = await channelFor(b),
    outside = await channelFor(enroll(createInvite('Night Watch', start), 'Third', start))
  assert.equal(x.id, y.id)
  assert.notEqual(x.id, outside.id)
  const raw = card(a, [row(0, 25)], start)
  assert.equal(validCard(raw, start), true)
  assert.equal(validCard({ ...raw, attrs: [1] }, start), false)
  const event = await x.seal(raw, start / 1000)
  const plain = JSON.stringify(event)
  for (const s of [a.alias, a.privateKey, a.secret, a.room, 'Private health log'])
    assert.equal(plain.includes(s), false)
  const decoded = await y.read(JSON.parse(plain), start)
  assert.equal(decoded.alias, a.alias)
  assert.equal(decoded.id, me)
  assert.ok(!JSON.stringify(decoded).includes('Private health log'))
  await assert.rejects(outside.read(JSON.parse(plain), start))
  for (const change of [
    { pubkey: rival },
    { content: event.content + '0' },
    { created_at: start / 1000 + 1 },
  ])
    await assert.rejects(y.read({ ...JSON.parse(plain), ...change }, start))
  assert.equal(await y.read(await x.seal(null, start / 1000), start), null)
})
test('UTC rankings and 90-day seasons reset independently, lock completed XP and respect reversals', () => {
  assert.equal(weekAt(start - 1), start - WEEK)
  assert.equal(monthAt(start), Date.UTC(2026, 9, 1))
  const history = [
    row(1, 60),
    row(2, -10, 'b'),
    row(3, 10, 'c'),
    { kind: 'undo', at: start + DAY, ref: 'c' },
    row(169, 30, 'd'),
    { kind: 'undo', at: start + WEEK + DAY, ref: 'a' },
  ]
  const now = start + SEASON
  const p = player(a, history, now),
    q = player(b, [row(2, 50)], now)
  assert.equal(p.weeks[start + WEEK], 30)
  assert.equal(p.seasons[start], 20)
  assert.equal(p.seasons[now], 0)
  assert.equal(p.monthly, 0)
  const then = start + WEEK + DAY
  const pa = player(a, history, then),
    pb = player(b, [row(2, 50)], then)
  assert.equal(pa.weeks[start], 50)
  assert.equal(ranking([pb, pa], 'Week', start, then)[0].p.id, me)
  assert.equal(ranking([pa, pb], 'physical', start, then)[1].rank, 1)
  assert.equal(champions([pa, pb], start, then)[0].winners.length, 2)
  const title = champions([p, q], start, now).find((x) => x.title === 'Season 1')
  assert.equal(title.winners[0].id, rival)
  assert.ok(title.final)
  assert.equal(champions([p], start, now).length, 0)
})
test('duels require the target’s acceptance, start from zero, settle only after both finish', () => {
  const id = crypto.randomUUID()
  const aa = { ...a, offers: [{ id, time: start, to: rival, days: 1 }] }
  const bb = { ...b, replies: [{ id, from: me, accepted: start + DAY }] }
  const boot = player(aa, [], start),
    other = player(b, [], start)
  assert.equal(matches(boot, [other], start)[0].state, 'Sent')
  assert.equal(matches(other, [boot], start)[0].state, 'Incoming')
  assert.equal(matches(other, [boot], start + WEEK)[0].state, 'Expired')
  const declined = player({ ...b, replies: [{ id, from: me, accepted: 0 }] }, [], start)
  assert.equal(matches(boot, [declined], start)[0].state, 'Declined')
  const end = start + DAY * 2
  const almost = player(bb, [row(2, 550), row(30, 35)], end - 1, [boot])
  const done = player(aa, [row(29, 60), row(48, 20, 'y')], end, [almost])
  const both = player(bb, [row(2, 550), row(30, 35)], end, [done])
  assert.equal(matches(done, [almost], end)[0].state, 'Awaiting sync')
  const m = matches(done, [both], end)[0]
  assert.equal(m.state, 'Victory')
  assert.equal(m.mine, 60)
  assert.equal(m.theirs, 35)
  assert.equal(matches(both, [done], end)[0].state, 'Defeat')
})
