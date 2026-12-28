// Pinned GGUF. This cache is independent of the character database and its exports.
import { openDB } from 'idb'
export const digest = 'c8cd5f37dd1235fb010c45316d4ff8af875e1a4e0ff368b4bf6cacb9053d4919'
export const size = 352972352
export const source =
  'https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF/resolve/41ba88dbac95fed2528c92514c131d73eb5a174b/Qwen2.5-0.5B-Instruct-Q4_0.gguf'
// Read one block at a time so the browser never needs two whole copies in RAM.
export const blockSize = 2 * 1024 * 1024
export const modelStore = () =>
  openDB('limitbreak-model', 1, {
    upgrade(db) {
      db.createObjectStore('blocks')
    },
  })
export async function removeModel() {
  const db = await modelStore()
  try {
    await db.clear('blocks')
  } finally {
    db.close()
  }
}
export async function readModel() {
  const db = await modelStore()
  const ready = await db.get('blocks', 'ready')
  db.close()
  if (ready !== digest) throw Error('Incomplete download')
  // Pinned wllama reads the Blob through size and stream().
  return new (class extends Blob {
    override get size() {
      return size
    }
    override stream() {
      let offset = 0
      const connection = modelStore()
      return new ReadableStream<Uint8Array<ArrayBuffer>>({
        async pull(controller) {
          const db = await connection
          try {
            const chunk: Uint8Array<ArrayBuffer> = await db.get('blocks', offset)
            if (!chunk || chunk.length !== Math.min(blockSize, size - offset))
              throw Error('Download the model again in the AI tab.')
            offset += chunk.length
            controller.enqueue(chunk)
            if (offset === size) {
              controller.close()
              db.close()
            }
          } catch (e) {
            db.close()
            throw e
          }
        },
        async cancel() {
          ;(await connection).close()
        },
      })
    }
  })()
}
