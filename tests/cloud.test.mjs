import test from 'node:test'
import assert from 'node:assert/strict'
import { database } from './cloud-db.mjs'
import { prune } from '../cloud/worker.mjs'
test('private save transactions, conflicts, retry, chunk ordering, retention and deletion', async () => {
  const { db, api } = database()
  const me = { authorization: 'Bearer ' + 'a'.repeat(64) }
  const rev = () => crypto.randomUUID(),
    first = rev(),
    second = rev(),
    third = rev()
  const body = 'Q'.repeat(750000) + 'XYZ'.repeat(100)
  const save = (parent, id) => api('save', { ...me, 'x-previous': parent, 'x-revision': id }, body)
  const load = (id, user = me) => api('load', { ...user, 'x-revision': id })
  assert.equal((await api('list', {})).status, 401)
  assert.equal((await save('none', first)).status, 200)
  assert.equal((await save('none', first)).status, 200)
  assert.equal((await load(first)).status, 200)
  assert.ok((await (await load(first)).text()) === body)
  assert.equal((await load(first, { authorization: 'Bearer ' + 'b'.repeat(64) })).status, 404)
  assert.equal((await save('none', second)).status, 409)
  assert.equal((await save(first, second)).status, 200)
  assert.equal((await save(second, third)).status, 200)
  assert.equal((await load(first)).status, 404)
  assert.equal((await load(second)).status, 200)
  assert.equal((await api('list', me)).status, 200)
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO versions SELECT NULL,owner,'other',parent,at,bytes FROM versions LIMIT 1",
      ),
    /STALE_VERSION/,
  )
  db.exec("CREATE TRIGGER fail BEFORE INSERT ON parts BEGIN SELECT RAISE(ABORT,'broken'); END;")
  assert.equal((await save(third, rev())).status, 503)
  assert.equal((await (await api('list', me)).json())[0].rev, third)
  db.exec('DROP TRIGGER fail; UPDATE quota SET used=340000000')
  assert.equal((await save(third, rev())).status, 507)
  assert.equal((await api('delete', { ...me, 'x-previous': second })).status, 409)
  assert.equal((await api('delete', { ...me, 'x-previous': third })).status, 200)
  assert.equal(db.prepare('SELECT count(*) AS n FROM parts').get().n, 0)
  assert.equal((await save(third, rev())).status, 409)
})
test('recent, daily and monthly archives are bounded', () => {
  const history = Array.from({ length: 120 }, (_, rev) => ({
    at: Date.UTC(2026, 6, 20 - Math.floor(rev / 2)),
    bytes: 8000,
    rev,
  }))
  const ids = prune(history)
  assert.deepEqual(
    history.filter((h) => !ids.includes(h.rev)).map((h) => h.rev),
    [0, 1, 2, 4, 6, 8, 10, 12, 40, 100],
  )
  assert.equal(prune(history.map((v) => ({ ...v, bytes: 6000000 }))).length, 118)
})
