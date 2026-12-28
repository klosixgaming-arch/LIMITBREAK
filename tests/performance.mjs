import { fresh, day, shift, apply, totals } from '../src/engine.ts'
import { awardTrophies, checkRealm } from '../src/realm/model.ts'
import { derive, seal, unseal } from '../src/realm/vault.ts'
import assert from 'node:assert/strict'

const s = fresh(),
  now = new Date('2026-12-27T12:00:00'),
  date = day(now)
apply(s, { type: 'log', item: 'journal', source: date + '/journal' }, now)
const first = s.ledger[0]
s.ledger = Array.from({ length: 3650 }, (_, i) => {
  const d = shift(date, i - 3649)
  return {
    ...first,
    id: 'tx-' + (i + 1),
    day: d,
    at: +new Date(d + 'T12:00:00'),
    source: d + '/journal',
  }
})
const start = performance.now()
for (let i = 0; i < 20; i++) {
  assert.equal(totals(s.ledger).xp, 3650 * 15)
  awardTrophies(s, now)
  checkRealm(s)
}
console.log(
  '3650 daily awards, ms per totals and trophy check',
  ((performance.now() - start) / 20).toFixed(2),
)
const str = JSON.stringify(s)
const key = await derive(crypto.randomUUID())
const t = performance.now()
assert.equal(await unseal(await seal(str, key), key), str)
console.log(
  'snapshot bytes',
  Buffer.byteLength(str),
  'encrypt and decrypt ms excluding key derivation',
  Math.round(performance.now() - t),
)
