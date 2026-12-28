import { cloudURL } from './cloud-url.ts'
import { encode, decode } from './realm/vault.ts'
import { accountState, changeAccount, cloudPayload, parseBackup, transact } from './storage.ts'
const encoder = new TextEncoder()
const hex = (data: Uint8Array) => Array.from(data, (n) => n.toString(16).padStart(2, '0')).join('')
export function makeCode() {
  return hex(crypto.getRandomValues(new Uint8Array(20)))
    .toUpperCase()
    .match(/.{4}/g)!
    .join('-')
}
export function normalize(text: string) {
  const value = text.replace(/[-\s]/g, '').toUpperCase()
  if (!/^[0-9A-F]{40}$/.test(value)) throw Error('Enter all ten groups of your recovery code.')
  return value.match(/.{4}/g)!.join('-')
}
async function keys(code: string) {
  const raw = await crypto.subtle.importKey('raw', encoder.encode(normalize(code)), 'HKDF', false, [
    'deriveKey',
    'deriveBits',
  ])
  const options = (purpose: string) => ({
    name: 'HKDF',
    hash: 'SHA-256',
    salt: encoder.encode('LIMITBREAK cloud v1'),
    info: encoder.encode(purpose),
  })
  const token = hex(new Uint8Array(await crypto.subtle.deriveBits(options('access'), raw, 256)))
  const key = await crypto.subtle.deriveKey(
    options('save'),
    raw,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
  return { token, key }
}
const stale =
  'Cloud progress changed or was deleted. Automatic upload paused. Review cloud saves before restoring.'
async function request(code: string, path: string, rev = '', parent = '', body?: string) {
  const { token } = await keys(code)
  const headers: Record<string, string> = { Authorization: 'Bearer ' + token }
  if (rev) headers['X-Revision'] = rev
  if (parent) headers['X-Previous'] = parent
  const abort = new AbortController(),
    timer = setTimeout(() => abort.abort(), 30000)
  try {
    const res = await fetch(cloudURL + '/' + path, {
      method: 'POST',
      headers,
      body,
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: abort.signal,
    })
    if (res.status === 409) throw Error(stale)
    if (res.status === 404) throw Error('No save found. Check the code or choose another date.')
    if (res.status === 413) throw Error('Save too large. Keep a backup file.')
    if (!res.ok) throw Error('Cloud unavailable or free limit reached. No charge. Try later.')
    return await res.text()
  } catch (err) {
    if (err instanceof TypeError || abort.signal.aborted)
      throw Error('Could not reach the cloud. Check your connection.')
    throw err
  } finally {
    clearTimeout(timer)
  }
}
export type Revision = { rev: string; at: number; bytes: number }
export async function list(code: string): Promise<Revision[]> {
  const rows = JSON.parse(await request(code, 'list'))
  if (!Array.isArray(rows) || !rows.length) throw Error('Cannot read cloud history.')
  return rows
}
export async function removeCloud(code: string, head: string) {
  await request(code, 'delete', '', head)
}
const maxRaw = 32000000
async function pack(code: string, rev: string, text: string) {
  const bytes = encoder.encode(text)
  if (bytes.length > maxRaw) throw Error('Save exceeds 32 MB. Keep a backup file.')
  const gzip = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function'
  const raw = gzip
    ? await new Response(
        new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip')),
      ).arrayBuffer()
    : bytes
  if (raw.byteLength > 4499900)
    throw Error('Save exceeds 4.5 MB after compression. Keep a backup file.')
  const { key } = await keys(code)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(rev + Number(gzip)) },
    key,
    raw,
  )
  const out = new Uint8Array(data.byteLength + 13)
  out[0] = Number(gzip)
  out.set(iv, 1)
  out.set(new Uint8Array(data), 13)
  return encode(out)
}
export async function loadCloud(code: string, rev: string) {
  const text = await request(code, 'load', rev)
  try {
    const { key } = await keys(code)
    const data = decode(text)
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: data.slice(1, 13), additionalData: encoder.encode(rev + data[0]) },
      key,
      data.slice(13),
    )
    let raw = new Blob([plain])
    if (data[0] === 1) {
      const reader = raw.stream().pipeThrough(new DecompressionStream('gzip')).getReader()
      const chunks: BlobPart[] = []
      let size = 0
      while (true) {
        const part = await reader.read()
        if (part.done) break
        size += part.value.byteLength
        if (size > maxRaw) {
          await reader.cancel()
          throw Error()
        }
        chunks.push(part.value as BlobPart)
      }
      raw = new Blob(chunks)
    }
    return parseBackup(await raw.text())
  } catch {
    throw Error('Cannot verify this save. Try another date or update your browser.')
  }
}

// Back off on temporary failures. A conflicting head requires an explicit restore or retry.
let hold: { tag: string; until: number; reason: string; delay: number } | undefined
export function retryCloud() {
  hold = undefined
}
// A committed local marker is also the idempotency key for its encrypted copy.
export async function synchronize(report: (status: string, linked: boolean) => void) {
  const state = await accountState()
  const link = state.account
  if (!link) {
    report('Free backup & account recovery', false)
    return
  }
  if (link.head === state.marker) {
    report('Saved to cloud · ' + new Date(link.at).toLocaleString(), true)
    return
  }
  if (!navigator.onLine) {
    report('Offline · Upload pending', true)
    return
  }
  if (hold && hold.tag === state.tag && Date.now() < hold.until) {
    report(hold.reason, true)
    return
  }
  report('Saving to cloud…', true)
  const { marker, save } = await transact()
  if (!marker || marker !== state.marker) return
  const text = cloudPayload(save)
  try {
    parseBackup(text)
  } catch {
    throw Error('Could not verify progress. Earlier saves kept.')
  }
  const body = await pack(link.code, marker, text)
  const latest = await accountState()
  if (latest.tag !== state.tag || latest.marker !== marker) return
  let at: number
  try {
    at = Number(await request(link.code, 'save', marker, link.head, body))
    hold = undefined
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Cloud unavailable.'
    const delay =
      reason === stale
        ? Infinity
        : Math.min(900000, hold?.tag === state.tag ? hold.delay * 2 : 25000)
    hold = { tag: state.tag!, until: Date.now() + delay, reason, delay }
    throw err
  }
  if (!Number.isSafeInteger(at) || at <= 0) throw Error('Could not confirm cloud save.')
  await changeAccount(state.tag, { ...link, head: marker, at })
}
