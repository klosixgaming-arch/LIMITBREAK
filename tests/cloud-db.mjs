import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import worker from '../cloud/worker.mjs'
export function database() {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys=ON')
  db.exec(readFileSync(new URL('../cloud/schema.sql', import.meta.url), 'utf8'))
  const DB = {
    prepare(sql) {
      const st = db.prepare(sql)
      return {
        bind(...args) {
          return {
            all: () => ({ results: st.all(...args) }),
            run: () => ({ meta: st.run(...args) }),
          }
        },
      }
    },
    batch(writes) {
      db.exec('BEGIN')
      try {
        for (const w of writes) w.run()
        db.exec('COMMIT')
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
  }
  function api(path, headers, body) {
    return worker.fetch(
      new Request('https://test.invalid/' + path, {
        method: 'POST',
        headers: {
          ...headers,
          origin: 'https://limitbreak-ascent.pages.dev',
          'content-length': String(body?.length ?? 0),
        },
        body,
      }),
      { DB },
    )
  }
  return { db, api }
}
