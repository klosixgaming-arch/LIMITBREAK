import { createSHA256 } from 'hash-wasm'
import { source, size, digest, blockSize, modelStore } from './source.ts'
const send = (message: object) => self.postMessage(message)
const ctrl = new AbortController()
self.onmessage = ({ data }) => {
  if (data.cancel) ctrl.abort()
  else void download(data.file)
}
async function download(file?: File) {
  let error = 'AI setup failed. Check your connection and free storage, then try again.'
  try {
    if (file && file.size !== size) throw Error('invalid')
    const db = await modelStore()
    try {
      if ((await db.get('blocks', 'ready')) === digest) {
        send({ ready: true })
        return
      }
      await db.clear('blocks')
      const hash = await createSHA256()
      hash.init()
      const res = file
        ? null
        : await fetch(source, {
            signal: ctrl.signal,
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
          })
      if (res && !res.ok) throw Error('network')
      const reader = (file?.stream() ?? res?.body)?.getReader()
      if (!reader) throw Error('network')
      let offset = 0,
        percent = -1
      const buffer = new Uint8Array(blockSize)
      while (true) {
        ctrl.signal.throwIfAborted()
        const { value, done } = await reader.read()
        if (done) break
        if (!value.length) continue
        if (offset + value.length > size) throw Error('invalid')
        hash.update(value)
        let pos = 0
        while (pos < value.length) {
          const start = offset % blockSize
          const n = Math.min(value.length - pos, blockSize - start)
          buffer.set(value.subarray(pos, pos + n), start)
          offset += n
          pos += n
          if (start + n === blockSize || offset === size)
            await db.put('blocks', buffer.subarray(0, start + n), offset - start - n)
        }
        const pct = Math.floor((offset * 100) / size)
        if (pct !== percent) {
          percent = pct
          send({ percent })
        }
      }
      if (offset !== size || hash.digest('hex') !== digest) throw Error('invalid')
      ctrl.signal.throwIfAborted()
      await db.put('blocks', digest, 'ready')
    } catch (e) {
      await db.clear('blocks')
      throw e
    } finally {
      db.close()
    }
    send({ ready: true })
  } catch (e) {
    if (ctrl.signal.aborted) error = 'Download cancelled.'
    else if (e instanceof Error && e.message === 'invalid')
      error = 'This file did not match the verified model. Download a fresh copy.'
    else if (e instanceof Error && e.name === 'QuotaExceededError')
      error = 'Free up storage on this device, then try again.'
    send({ error })
  }
}
