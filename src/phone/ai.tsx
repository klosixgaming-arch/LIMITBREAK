import { useSyncExternalStore } from 'react'
import { Download, CheckCircle2 } from 'lucide-react'
import { pcModel } from '../device.ts'
import { readModel, removeModel, source } from './source.ts'
import type { RequestData } from './prompts.ts'
const listeners = new Set<() => void>()
let state = { ready: false, progress: -1, error: '', busy: '', checking: !pcModel }
const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => {
    listeners.delete(f)
  }
}
function change(patch: Partial<typeof state>) {
  state = { ...state, ...patch }
  for (const fn of listeners) fn()
}
export function usePhone() {
  return useSyncExternalStore(subscribe, () => state)
}
export function useAI() {
  const phone = usePhone()
  return pcModel || phone.ready
}
if (!pcModel)
  readModel()
    .then(() => change({ ready: true, checking: false }))
    .catch(() => change({ checking: false }))
let downloading: Worker | undefined
let running: AbortController | undefined
function setup(file?: File) {
  if (state.checking || state.ready || downloading) return
  change({ progress: 0, error: '' })
  const end = (error = '') => {
    downloading?.terminate()
    downloading = undefined
    change({ error, progress: -1, ready: !error })
  }
  try {
    const worker = new Worker(new URL('./download.ts', import.meta.url), { type: 'module' })
    downloading = worker
    worker.onmessage = ({ data }) => {
      if (data.ready || data.error) end(data.error)
      else change({ progress: data.percent })
    }
    worker.onerror = () =>
      end('Could not start the download. Reopen the app in an updated browser.')
    worker.postMessage({ file })
  } catch {
    end('This browser cannot install the model. Try the installed app in the latest iOS.')
  }
}
async function remove() {
  if (state.busy) return
  change({ checking: true })
  try {
    await (await import('./model.ts')).unload()
    await removeModel()
    change({ ready: false, error: '' })
  } catch (e) {
    if (e instanceof Error && e.name === 'NotFoundError') change({ ready: false, error: '' })
    else change({ error: 'Unable to remove the model. Close other copies of the app and retry.' })
  } finally {
    change({ checking: false })
  }
}
async function local(body: RequestData, signal?: AbortSignal) {
  if (!body.consent || !state.ready || state.checking)
    throw Error('Set up on-device AI in the AI tab first.')
  if (running) throw Error('A draft is already in progress. Wait for it to finish.')
  const ctrl = new AbortController()
  running = ctrl
  const cancel = () => ctrl.abort()
  const timeout = setTimeout(cancel, 240000)
  signal?.addEventListener('abort', cancel)
  change({ busy: 'Starting AI…' })
  try {
    signal?.throwIfAborted()
    await readModel().catch(() => {
      change({ ready: false })
      throw Error('Download the model again in the AI tab.')
    })
    return await (
      await import('./model.ts')
    ).generate(body, ctrl.signal, (text) => change({ busy: text }))
  } catch (e) {
    if (ctrl.signal.aborted) throw Error('Generation stopped. Retry with a shorter request.')
    if (e instanceof Error && /^(Shorten|Download the|The model did|Please check)/.test(e.message))
      throw e
    throw Error(
      'On-device AI could not run. Close other apps, reopen LIMITBREAK and try a shorter request.',
    )
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', cancel)
    running = undefined
    change({ busy: '' })
  }
}
// Keep the existing allowlisted draft editors for both inference engines.
export async function draftRequest(path: string, opts: RequestInit) {
  if (pcModel) return fetch(path, opts)
  const body = JSON.parse(String(opts.body))
  if (path === '/api/study-quiz') body.mode = 'quiz'
  return Response.json(await local(body, opts.signal ?? undefined))
}
export function PhoneProgress() {
  const { busy } = usePhone()
  if (pcModel || !busy) return null
  return (
    <div className="stack">
      <small role="status">{busy} Keep LIMITBREAK open.</small>
      <button className="textbtn" onClick={() => running?.abort()}>
        Cancel AI request
      </button>
    </div>
  )
}
export function PhoneSetup() {
  const { ready, progress, error, checking, busy } = usePhone()
  if (pcModel) return null
  return (
    <div className="note stack">
      {checking ? (
        <small>Checking on-device AI…</small>
      ) : ready ? (
        <>
          <strong className="flex">
            <CheckCircle2 size={17} /> On-device AI ready
          </strong>
          {busy ? (
            <>
              <div role="status">{busy} Keep LIMITBREAK open.</div>
              <button className="textbtn" onClick={() => running?.abort()}>
                Stop on-device AI
              </button>
            </>
          ) : (
            <details>
              <summary>Manage on-device AI</summary>
              <p>Qwen 2.5 · 353 MB. Removing the model keeps your character and all saved plans.</p>
              <button className="textbtn" onClick={() => void remove()}>
                Remove AI model
              </button>
            </details>
          )}
        </>
      ) : (
        <>
          <strong>AI on this device</strong>
          <p>
            Download once over Wi-Fi. AI runs offline on this device. Your prompts stay here. Keep
            the app open during setup.
          </p>
          {progress >= 0 ? (
            <>
              <div role="status">Installing AI · {progress}%</div>
              <progress
                style={{ width: '100%', accentColor: '#E3B968' }}
                max={100}
                value={progress}
              />
              <button
                className="textbtn"
                onClick={() => downloading?.postMessage({ cancel: true })}
              >
                Cancel download
              </button>
            </>
          ) : (
            <>
              <button className="primary" onClick={() => setup()}>
                <Download size={17} /> Download AI · 353 MB
              </button>
              <details>
                <summary>Model details & file import</summary>
                <p>
                  Qwen 2.5 0.5B Instruct from Hugging Face. This small model can make mistakes.
                  Review drafts before accepting. If downloading here fails,{' '}
                  <a href={source + '?download=true'} target="_blank" rel="noreferrer">
                    download the model in your browser
                  </a>{' '}
                  and choose the saved file below.
                </p>
                <label className="file">
                  Import AI model
                  <input
                    type="file"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) setup(f)
                      e.target.value = ''
                    }}
                  />
                </label>
              </details>
            </>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
