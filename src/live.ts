import { keys, type Branch } from './rules.ts'
import type { Save } from './engine.ts'
import { decode, encode } from './realm/vault.ts'
import { generateSecretKey, getPublicKey } from 'nostr-tools/pure'

export const DAY = 86400000,
  SEASON = 90 * DAY,
  WEEK = 7 * DAY
export const weekAt = (ms: number) => Math.floor((ms + 3 * DAY) / WEEK) * WEEK - 3 * DAY
export const monthAt = (ms: number) =>
  Date.UTC(new Date(ms).getUTCFullYear(), new Date(ms).getUTCMonth())
export const seasonAt = (start: number, ms: number) =>
  start + Math.floor((ms - start) / SEASON) * SEASON
export const isName = (s: string) =>
  typeof s === 'string' && /^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._'’-]{0,23}$/u.test(s) && s === s.trim()
const key = (x: string) => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x)
const points = (n: number) => Number.isSafeInteger(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER
export type Invite = { room: string; start: number; secret: string }
export type Offer = { id: string; to: string; time: number; days: number }
export type Reply = { id: string; from: string; accepted: number }
export type Guild = Invite & {
  alias: string
  joined: number
  privateKey: string
  offers: Offer[]
  replies: Reply[]
}
export type Card = {
  alias: string
  level: number
  joined: number
  all: number
  attrs: number[]
  month: number
  monthly: number
  weeks: Record<string, number>
  seasons: Record<string, number>
  offers: Offer[]
  replies: Reply[]
  finished: string[]
  results: Record<string, number>
}
export type Player = Card & { id: string; at: number }
export type Metric = 'Week' | 'Month' | 'Season' | 'All time' | Branch
export const createInvite = (room: string, now = Date.now()): Invite => ({
  room,
  start: now,
  secret: encode(crypto.getRandomValues(new Uint8Array(32))),
})
export function invitation({ room, start, secret }: Invite) {
  return encode(new TextEncoder().encode(JSON.stringify([room, start, secret])))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}
export function parseLink(link: string, now = Date.now()): Invite | undefined {
  try {
    const code = link.trim().split('#guild=')[1]
    if (!code || code.length > 350) return
    const [room, start, secret] = JSON.parse(
      new TextDecoder().decode(decode(code.replaceAll('-', '+').replaceAll('_', '/'))),
    )
    if (
      isName(room) &&
      Number.isSafeInteger(start) &&
      start >= Date.UTC(2026, 0) &&
      start <= now + 120000 &&
      typeof secret === 'string' &&
      decode(secret).length === 32 &&
      invitation({ room, start, secret }) === code
    )
      return { room, start, secret }
  } catch {
    /* Untrusted URL fragment */
  }
}
export function enroll(invite: Invite, alias: string, now = Date.now()): Guild {
  if (!isName(alias) || !parseLink('#guild=' + invitation(invite), now))
    throw Error('Check the nickname and invite.')
  return {
    ...invite,
    alias,
    joined: Math.max(now, invite.start),
    privateKey: encode(generateSecretKey()),
    offers: [],
    replies: [],
  }
}
export const playerID = (g: Guild) => getPublicKey(decode(g.privateKey))
const duelID = (s: string) => typeof s === 'string' && /^[a-f0-9-]{36}$/.test(s)
function dictionary(x: Record<string, number>, max: number, test: (k: string) => boolean) {
  return (
    !!x &&
    typeof x === 'object' &&
    !Array.isArray(x) &&
    Object.keys(x).length <= max &&
    Object.entries(x).every(([k, n]) => test(k) && points(n))
  )
}
export function validCard(c: Card, now: number) {
  const stamp = (x: number) =>
    Number.isSafeInteger(x) && x >= Date.UTC(2025, 0) && x <= now + 120000
  return (
    !!c &&
    isName(c.alias) &&
    stamp(c.joined) &&
    points(c.level) &&
    c.level > 0 &&
    points(c.all) &&
    c.all >= 0 &&
    Array.isArray(c.attrs) &&
    c.attrs.length === keys.length &&
    c.attrs.every(points) &&
    stamp(c.month) &&
    points(c.monthly) &&
    dictionary(c.weeks, 12, (k) => stamp(+k)) &&
    dictionary(c.seasons, 150, (k) => stamp(+k)) &&
    Array.isArray(c.finished) &&
    c.finished.length <= 48 &&
    c.finished.every(duelID) &&
    dictionary(c.results, 48, duelID) &&
    Array.isArray(c.offers) &&
    c.offers.length <= 24 &&
    c.offers.every(
      (o) => o && duelID(o.id) && key(o.to) && stamp(o.time) && [1, 3, 7].includes(o.days),
    ) &&
    Array.isArray(c.replies) &&
    c.replies.length <= 24 &&
    c.replies.every(
      (r) => r && duelID(r.id) && key(r.from) && (r.accepted === 0 || stamp(r.accepted)),
    )
  )
}
export function duelStart(offer: Offer, from: string, to: Player | Card) {
  const r = to.replies.find((x) => x.id === offer.id && x.from === from)
  if (!r) return
  if (!r.accepted) return 0
  if (r.accepted >= offer.time && r.accepted <= offer.time + WEEK) return r.accepted
}
export function scorecard(
  save: Save,
  g: Guild,
  me: string,
  peers: Player[],
  now: number,
  stats: { xp: number; character: { level: number }; attrs: Record<string, number> },
): Card {
  // Undo events affect only still-open contests that counted the original award.
  const ledger = save.ledger,
    undo = new Map(ledger.filter((e) => e.kind === 'undo').map((e) => [e.ref, e.at]))
  const rows = ledger.filter((e) => ['award', 'nutrition', 'penalty'].includes(e.kind))
  function sum(start: number, end: number) {
    return rows.reduce(
      (n, e) =>
        e.at >= start && e.at < end && e.at <= now && (undo.get(e.id) ?? Infinity) >= end
          ? n + e.xp
          : n,
      0,
    )
  }
  const series = (first: number, span: number, max: number) => {
    const periods: Record<string, number> = {}
    for (let t = first; t + span > g.joined && Object.keys(periods).length < max; t -= span)
      periods[t] = sum(t, t + span)
    return periods
  }
  const month = monthAt(now)
  const c: Card = {
    alias: g.alias,
    joined: g.joined,
    level: stats.character.level,
    all: stats.xp,
    attrs: keys.map((k) => stats.attrs[k] || 0),
    month,
    monthly: sum(month, Infinity),
    weeks: series(weekAt(now), WEEK, 12),
    seasons: series(seasonAt(g.start, now), SEASON, 150),
    offers: g.offers,
    replies: g.replies,
    finished: [],
    results: {},
  }
  for (const p of peers) {
    for (const [sender, to, id, target] of [
      [g, p, me, p.id],
      [p, c, p.id, me],
    ] as const) {
      for (const offer of sender.offers) {
        if (offer.to !== target) continue
        const start = duelStart(offer, id, to)
        if (start) {
          const end = start + offer.days * DAY
          c.results[offer.id] = sum(start, end)
          if (now >= end) c.finished.push(offer.id)
        }
      }
    }
  }
  c.finished.sort()
  c.results = Object.fromEntries(Object.entries(c.results).sort(([a], [b]) => a.localeCompare(b)))
  return c
}
export function ranking(players: Player[], metric: Metric, start: number, now: number) {
  const rows = players
    .map((p) => ({
      p,
      score:
        metric === 'Week'
          ? (p.weeks[weekAt(now)] ?? 0)
          : metric === 'Month'
            ? monthAt(now) === p.month
              ? p.monthly
              : 0
            : metric === 'Season'
              ? (p.seasons[seasonAt(start, now)] ?? 0)
              : metric === 'All time'
                ? p.all
                : p.attrs[keys.indexOf(metric)],
    }))
    .sort((a, b) => b.score - a.score || a.p.id.localeCompare(b.p.id))
  return rows.map((row) => ({ ...row, rank: rows.findIndex((x) => row.score === x.score) + 1 }))
}
export function champions(players: Player[], start: number, now: number) {
  const history: {
    title: string
    winners: Player[]
    score: number
    ends: number
    final: boolean
  }[] = []
  for (const kind of ['seasons', 'weeks'] as const) {
    const span = kind === 'seasons' ? SEASON : WEEK
    const periods = new Set(players.flatMap((p) => Object.keys(p[kind]).map(Number)))
    for (const stamp of periods) {
      const ends = stamp + span
      if (
        ends > now ||
        ends <= start ||
        (kind === 'weeks'
          ? weekAt(stamp) !== stamp
          : seasonAt(start, stamp) !== stamp || stamp < start)
      )
        continue
      const group = players.filter((p) => p.joined < ends && p[kind][stamp] !== undefined)
      const score = Math.max(...group.map((p) => p[kind][stamp]))
      if (group.length < 2 || score <= 0) continue
      const title =
        kind === 'seasons'
          ? 'Season ' + (1 + (stamp - start) / span)
          : 'Week of ' + new Date(stamp).toISOString().slice(0, 10)
      history.push({
        title,
        score,
        ends,
        final: group.every((p) => p.at >= ends),
        winners: group.filter((p) => p[kind][stamp] === score),
      })
    }
  }
  return history.sort((a, b) => b.ends - a.ends)
}
export function matches(me: Player, peers: Player[], now: number) {
  return peers
    .flatMap((p) =>
      [me, p].flatMap((from) => {
        const to = from === me ? p : me
        return from.offers
          .filter((o) => o.to === to.id)
          .map((o) => {
            const accepted = duelStart(o, from.id, to),
              end = accepted ? accepted + o.days * DAY : o.time + WEEK
            const mine = me.results[o.id],
              theirs = p.results[o.id]
            const settled =
              me.finished.includes(o.id) &&
              p.finished.includes(o.id) &&
              mine !== undefined &&
              theirs !== undefined
            const state =
              accepted === 0
                ? 'Declined'
                : !accepted
                  ? now >= end
                    ? 'Expired'
                    : from === me
                      ? 'Sent'
                      : 'Incoming'
                  : now < end
                    ? 'Active'
                    : !settled
                      ? 'Awaiting sync'
                      : mine === theirs
                        ? 'Draw'
                        : mine > theirs
                          ? 'Victory'
                          : 'Defeat'
            return { p, o, state, end, mine, theirs }
          })
      }),
    )
    .sort((a, b) => b.o.time - a.o.time)
}
