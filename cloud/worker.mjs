const origin = 'https://limitbreak-ascent.pages.dev'
const max = 6000000
const valid = (s) => /^[a-f0-9-]{36}$/.test(s)
const headers = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Revision, X-Previous',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store',
  'Content-Type': 'text/plain',
  'X-Content-Type-Options': 'nosniff',
}
function reply(status, body = '') {
  return new Response(body, { status, headers })
}

// Retain two recent changes, daily and monthly restore points within the per-account budget.
export function prune(history) {
  const days = new Set(),
    months = new Set(),
    drop = []
  let used = 0
  history.forEach(({ rev, at, bytes }, i) => {
    const date = new Date(at).toISOString().slice(0, 10),
      month = date.slice(0, 7)
    if (
      used + bytes <= 16000000 &&
      (i < 2 || (days.size < 7 && !days.has(date)) || (months.size < 3 && !months.has(month)))
    ) {
      days.add(date)
      months.add(month)
      used += bytes
    } else drop.push(rev)
  })
  return drop
}

export default {
  async fetch(request, { DB }) {
    const h = request.headers
    if (h.get('Origin') !== origin) return reply(403)
    if (request.method === 'OPTIONS') return reply(200)
    const token = h.get('Authorization')
    if (request.method !== 'POST' || !/^Bearer [0-9a-f]{64}$/.test(token)) return reply(401)
    const path = new URL(request.url).pathname,
      rev = h.get('X-Revision'),
      parent = h.get('X-Previous')
    const owner = Array.from(
      new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))),
      (n) => n.toString(16).padStart(2, '0'),
    ).join('')
    const sql = (q, ...args) => DB.prepare(q).bind(owner, ...args)
    try {
      if (path === '/load' && valid(rev)) {
        const { results } = await sql(
          'SELECT body FROM parts WHERE owner=? AND rev=? ORDER BY part',
          rev,
        ).all()
        return results.length ? reply(200, results.map((p) => p.body).join('')) : reply(404)
      }
      if (path === '/delete' && valid(parent)) {
        const result = await sql(
          'DELETE FROM versions WHERE owner=? AND (SELECT rev FROM versions WHERE owner=? ORDER BY seq DESC LIMIT 1)=?',
          owner,
          parent,
        ).run()
        return reply(result.meta.changes ? 200 : 409)
      }
      if (
        path !== '/list' &&
        (path !== '/save' || !valid(rev) || (!valid(parent) && parent !== 'none'))
      )
        return reply(400)
      const { results: history } = await sql(
        'SELECT rev,at,bytes FROM versions WHERE owner=? ORDER BY seq DESC',
      ).all()
      if (path === '/list') return history.length ? reply(200, JSON.stringify(history)) : reply(404)
      if (history[0]?.rev === rev) return reply(200, String(history[0].at))
      if ((history[0]?.rev ?? 'none') !== parent) return reply(409)
      const length = Number(h.get('Content-Length'))
      if (!length || length > max) return reply(413)
      const text = await request.text(),
        bytes = text.length,
        at = Date.now()
      if (bytes !== length || bytes < 64 || bytes > max || /[^a-zA-Z0-9+/=]/.test(text))
        return reply(400)
      const writes = [
        sql(
          'INSERT INTO versions(owner,rev,parent,at,bytes) VALUES (?,?,?,?,?)',
          rev,
          parent,
          at,
          bytes,
        ),
      ]
      const size = 750000
      for (let i = 0; i < bytes; i += size)
        writes.push(
          sql(
            'INSERT INTO parts(owner,rev,part,body) VALUES (?,?,?,?)',
            rev,
            i / size,
            text.slice(i, i + size),
          ),
        )
      for (const id of prune([{ rev, at, bytes }, ...history]))
        writes.push(sql('DELETE FROM versions WHERE owner=? AND rev=?', id))
      await DB.batch(writes)
      return reply(200, String(at))
    } catch (err) {
      const reason = String(err)
      return reply(
        reason.includes('STALE_VERSION') ? 409 : reason.includes('LIMIT_REACHED') ? 507 : 503,
      )
    }
  },
}
