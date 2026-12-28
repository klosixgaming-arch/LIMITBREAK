import { finalizeEvent, verifyEvent, type Event as Packet } from 'nostr-tools/pure'
import { decode, encode } from './realm/vault.ts'
import { DAY, invitation, playerID, validCard, type Guild, type Player, type Card } from './live.ts'
const endpoints = ['wss://relay.primal.net', 'wss://nos.lol']
const kind = 30078
const utf = new TextEncoder()
const hex = (b: ArrayBuffer) =>
  Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')
export async function channelFor(g: Guild) {
  const id = hex(await crypto.subtle.digest('SHA-256', utf.encode('LIMITBREAK-1/' + invitation(g))))
  const key = await crypto.subtle.importKey('raw', decode(g.secret), 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ])
  const aad = (pk: string, date: number) => utf.encode([id, pk, date].join('/'))
  async function seal(card: Card | null, created_at: number) {
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const bytes = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: aad(playerID(g), created_at) },
      key,
      utf.encode(JSON.stringify(card)),
    )
    const content = encode(iv) + encode(new Uint8Array(bytes))
    return finalizeEvent(
      {
        kind,
        created_at,
        tags: [
          ['d', id],
          ['expiration', String(created_at + (30 * DAY) / 1000)],
        ],
        content,
      },
      decode(g.privateKey),
    )
  }
  async function read(packet: Packet, now = Date.now()): Promise<Player | null> {
    if (
      packet.kind !== kind ||
      packet.tags?.[0]?.[0] !== 'd' ||
      packet.tags[0][1] !== id ||
      typeof packet.content !== 'string' ||
      packet.content.length > 48000 ||
      !Number.isSafeInteger(packet.created_at) ||
      packet.created_at * 1000 > now + 120000 ||
      !verifyEvent(packet)
    )
      throw Error('Invalid packet')
    const plain = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: decode(packet.content.slice(0, 16)),
        additionalData: aad(packet.pubkey, packet.created_at),
      },
      key,
      decode(packet.content.slice(16)),
    )
    const card = JSON.parse(new TextDecoder().decode(plain))
    if (card === null) return null
    if (!validCard(card, now)) throw Error('Invalid score')
    return { ...card, id: packet.pubkey, at: packet.created_at * 1000 }
  }
  return { id, seal, read }
}
type Channel = Awaited<ReturnType<typeof channelFor>>
type View = { peers: Player[]; status: string }
type Endpoint = {
  url: string
  ws?: WebSocket
  ready: boolean
  acked?: string
  retry?: number
  failures: number
  timeout?: number
}
export class Wire {
  private routes: Endpoint[] = endpoints.map((url) => ({ url, ready: false, failures: 0 }))
  private packets = new Map<string, Packet>()
  private members = new Map<string, Player>()
  private closed = false
  private pending: Card | null | undefined
  private scheduled?: number
  private last = ''
  private lastTime = 0
  private onLeave?: (ok: boolean) => void
  private owner: string
  private room: Channel
  private notify: (view: View) => void
  private cache: string
  constructor(g: Guild, room: Channel, notify: (view: View) => void) {
    this.owner = playerID(g)
    this.room = room
    this.notify = notify
    this.cache = 'lb-wire-1-' + room.id
  }
  private report() {
    if (this.closed) return
    const ready = this.routes.filter((r) => r.ready)
    const sent = this.packets.get(this.owner)
    const status = !navigator.onLine
      ? 'Offline'
      : ready.length
        ? this.pending === undefined && sent && ready.some((r) => r.acked === sent.id)
          ? 'Live'
          : 'Syncing'
        : this.routes.some((r) => r.failures)
          ? 'Reconnecting'
          : 'Connecting'
    this.notify({ peers: [...this.members.values()], status })
  }
  private async receive(packet: Packet, cached = false) {
    if (!packet || packet.pubkey === this.owner || this.closed) return
    const newer = () => (this.packets.get(packet.pubkey)?.created_at ?? 0) < packet.created_at
    if (!newer() || (!this.packets.has(packet.pubkey) && this.packets.size >= 64)) return
    try {
      const member = await this.room.read(packet)
      if (this.closed || !newer()) return
      this.packets.set(packet.pubkey, packet)
      if (member) this.members.set(packet.pubkey, member)
      else this.members.delete(packet.pubkey)
      if (!cached) this.saveCache()
      this.report()
    } catch {
      /* Ignore unauthenticated or malformed relay traffic. */
    }
  }
  private saveCache() {
    try {
      localStorage.setItem(
        this.cache,
        JSON.stringify([...this.packets.values()].filter((e) => e.pubkey !== this.owner)),
      )
    } catch {
      /* Storage pressure must never block play. */
    }
  }
  private connect(r: Endpoint) {
    if (this.closed || !navigator.onLine || document.hidden || r.ws) return
    clearTimeout(r.retry)
    const reset = () => {
      clearTimeout(r.timeout)
      r.ready = false
      r.ws = undefined
      r.acked = undefined
      if (this.closed) return
      r.retry = window.setTimeout(
        () => this.connect(r),
        Math.min(45000, 1500 * 2 ** Math.min(5, r.failures++)),
      )
      this.report()
    }
    let ws: WebSocket
    try {
      ws = new WebSocket(r.url)
    } catch {
      reset()
      return
    }
    r.ws = ws
    r.timeout = window.setTimeout(() => ws.close(), 16000)
    ws.onopen = () => {
      if (this.closed || r.ws !== ws) return ws.close()
      ws.send(JSON.stringify(['REQ', 'lb', { kinds: [kind], '#d': [this.room.id], limit: 64 }]))
      const latest = this.packets.get(this.owner)
      if (latest) ws.send(JSON.stringify(['EVENT', latest]))
    }
    ws.onmessage = (ev) => {
      if (this.closed || r.ws !== ws || typeof ev.data !== 'string' || ev.data.length > 56000)
        return
      try {
        const [type, a, b] = JSON.parse(ev.data)
        if (type === 'EVENT' && a === 'lb') void this.receive(b)
        if (type === 'EOSE' && a === 'lb') {
          clearTimeout(r.timeout)
          r.ready = true
          r.failures = 0
          this.report()
        }
        if (type === 'CLOSED') ws.close()
        if (type === 'OK' && a === this.packets.get(this.owner)?.id) {
          if (b === true) {
            r.acked = a
            this.report()
            if (this.last === 'null') this.onLeave?.(true)
          } else ws.close()
        }
      } catch {
        /* Unknown relay frame */
      }
    }
    ws.onclose = () => {
      if (r.ws === ws) reset()
    }
    ws.onerror = () => ws.close()
  }
  private refresh = () => {
    for (const r of this.routes) {
      if (!navigator.onLine || document.hidden) {
        clearTimeout(r.retry)
        clearTimeout(r.timeout)
        r.ws?.close()
        r.ws = undefined
        r.ready = false
        r.acked = undefined
      } else this.connect(r)
    }
    this.report()
  }
  start() {
    try {
      const packets = JSON.parse(localStorage.getItem(this.cache) ?? '[]') as Packet[]
      for (const e of packets.slice(0, 64)) void this.receive(e, true)
      this.lastTime = Number(localStorage.getItem('lb-time-' + this.owner)) || 0
    } catch {
      /* Recover from an invalid local cache via the network. */
    }
    document.addEventListener('visibilitychange', this.refresh)
    window.addEventListener('offline', this.refresh)
    window.addEventListener('online', this.refresh)
    this.refresh()
  }
  private sending = false
  publish(card: Card | null) {
    if (this.closed || (this.onLeave && card)) return
    const json = JSON.stringify(card)
    if (
      json === this.last &&
      Date.now() / 1000 - this.lastTime < 43200 &&
      this.pending === undefined
    )
      return
    this.pending = card
    if (this.scheduled || this.sending) return
    const delay = Math.max(80, Math.min(2200, (this.lastTime + 1) * 1000 - Date.now() + 30))
    this.scheduled = window.setTimeout(async () => {
      this.scheduled = undefined
      if (this.closed || this.pending === undefined) return
      this.sending = true
      const data = this.pending
      this.pending = undefined
      try {
        const stamp = Math.max(this.lastTime + 1, Math.floor(Date.now() / 1000))
        const packet = await this.room.seal(data, stamp)
        if (this.closed) return
        this.lastTime = stamp
        try {
          localStorage.setItem('lb-time-' + this.owner, String(stamp))
        } catch {}
        this.last = JSON.stringify(data)
        this.packets.set(this.owner, packet)
        for (const r of this.routes)
          if (r.ws?.readyState === WebSocket.OPEN) r.ws.send(JSON.stringify(['EVENT', packet]))
        this.report()
      } catch {
        this.notify({ peers: [...this.members.values()], status: 'Retrying' })
      } finally {
        this.sending = false
        if (this.pending !== undefined) this.publish(this.pending)
      }
    }, delay)
  }
  async leave() {
    const ok = await new Promise<boolean>((resolve) => {
      this.onLeave = resolve
      this.publish(null)
      window.setTimeout(() => resolve(false), 4500)
    })
    this.close()
    localStorage.removeItem(this.cache)
    localStorage.removeItem('lb-time-' + this.owner)
    return ok
  }
  close() {
    this.closed = true
    clearTimeout(this.scheduled)
    document.removeEventListener('visibilitychange', this.refresh)
    window.removeEventListener('offline', this.refresh)
    window.removeEventListener('online', this.refresh)
    for (const r of this.routes) {
      clearTimeout(r.retry)
      clearTimeout(r.timeout)
      r.ws?.close()
    }
  }
}
