import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Cloud, CloudCheck, CloudAlert, ChevronRight, KeyRound } from 'lucide-react'
import { Dialog, type UI } from './ui.tsx'
import { Preview } from './recovery.tsx'
import { accountState, changeAccount, protectedSave } from './storage.ts'
import {
  list,
  loadCloud,
  makeCode,
  normalize,
  removeCloud,
  synchronize,
  retryCloud,
  type Revision,
} from './cloud.ts'
import type { Save } from './engine.ts'
import './cloud.css'

const Context = createContext({ linked: false, status: 'Checking device…', retry: () => {} })
const message = (err: unknown) => (err instanceof Error ? err.message : 'Try again later.')
export function CloudRoot({ save, children }: { save: Save; children: ReactNode }) {
  const [view, show] = useState({ linked: false, status: 'Checking device…' })
  const [tick, bump] = useState(0)
  const retry = () => bump((t) => t + 1)
  const queued = useRef(false),
    running = useRef(false)
  useEffect(() => {
    for (const name of ['online', 'offline', 'lb-cloud', 'pageshow'])
      window.addEventListener(name, retry)
    return () => {
      for (const name of ['online', 'offline', 'lb-cloud', 'pageshow'])
        window.removeEventListener(name, retry)
    }
  }, [])
  useEffect(() => {
    let active = true
    void accountState()
      .then(({ account, marker }) => {
        if (active && account && marker !== account.head)
          show((old) =>
            old.status.startsWith('Saved to cloud')
              ? { linked: true, status: 'Local changes · Upload pending' }
              : old,
          )
      })
      .catch(() => {})
    const timer = window.setTimeout(async () => {
      if (running.current) {
        queued.current = true
        return
      }
      running.current = true
      try {
        await synchronize((status, linked) => show({ status, linked }))
      } catch (err) {
        show({ status: message(err), linked: true })
      } finally {
        running.current = false
        if (queued.current) {
          queued.current = false
          retry()
        }
      }
    }, 350)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [save, tick])
  return (
    <Context.Provider
      value={{
        ...view,
        retry: () => {
          retryCloud()
          retry()
        },
      }}
    >
      {children}
    </Context.Provider>
  )
}
export function useLinked() {
  return useContext(Context).linked
}
export function CloudLink({ ui }: { ui: UI }) {
  const { status, linked } = useContext(Context)
  const Icon = !linked ? Cloud : status.startsWith('Saved to cloud') ? CloudCheck : CloudAlert
  return (
    <button className="cloud-link" aria-label="Cloud saves" onClick={() => ui.open('cloud')}>
      <Icon size={23} />
      <span className="grow">
        Cloud saves<small>{status}</small>
      </span>
      <ChevronRight size={18} />
    </button>
  )
}
function Code({ code }: { code: string }) {
  const [label, set] = useState('Copy private code')
  return (
    <div className="backup-card">
      <span className="eyebrow">
        <KeyRound size={16} />
        Private recovery code
      </span>
      <code className="cloud-key">{code}</code>
      <button
        className="secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code)
            set('Copied · Keep it private')
          } catch {
            set('Hold the code to copy it')
          }
        }}
      >
        {label}
      </button>
      <p>
        Keep this in a password manager or somewhere safe away from this phone. Anyone with it can
        read or delete your saves. If you lose both your code and your device, there’s no reset.
      </p>
    </div>
  )
}

export function CloudDialog({ ui }: { ui: UI }) {
  const { status, retry } = useContext(Context)
  const [device, setDevice] = useState<Awaited<ReturnType<typeof accountState>>>()
  const [mode, go] = useState<
    'start' | 'create' | 'recover' | 'history' | 'show' | 'delete' | 'disconnect'
  >('start')
  const [code, setCode] = useState(''),
    [word, type] = useState('')
  const [checked, check] = useState(false),
    [busy, wait] = useState(false),
    [error, warn] = useState('')
  const [rows, history] = useState<Revision[]>([])
  const [preview, select] = useState<{ save: Save; row: Revision }>()
  const link = device?.account
  function refresh() {
    void accountState()
      .then(setDevice)
      .catch((e) => warn(message(e)))
  }
  useEffect(refresh, [status])
  async function work(task: () => Promise<void>) {
    if (busy) return
    wait(true)
    warn('')
    try {
      await task()
    } catch (err) {
      warn(message(err))
    } finally {
      wait(false)
    }
  }
  function back() {
    select(undefined)
    setCode('')
    type('')
    check(false)
    go('start')
    warn('')
    refresh()
  }
  async function browse(input: string) {
    const key = normalize(input)
    const versions = await list(key)
    setCode(key)
    history(versions)
    go('history')
  }
  return (
    <Dialog
      title="Cloud saves"
      close={() => {
        if (!busy) ui.close()
      }}
    >
      <div className="stack cloud-stack">
        {mode === 'start' && device && (
          <>
            <div className="backup-hero">
              <span className="eyebrow">
                <Cloud size={18} /> {link ? 'Automatic saves on' : 'Free · Optional'}
              </span>
              <h3>{link ? 'Your cloud account' : 'Protect your journey'}</h3>
              {link && <p role="status">{status}</p>}
              <p>
                Play offline. When the game is open, unlocked and online, changes back up
                automatically. Wait for “Saved to cloud” before switching phones.
              </p>
            </div>
            {link ? (
              <>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => work(() => browse(link.code))}
                >
                  Review cloud saves
                </button>
                <button className="secondary" disabled={busy} onClick={retry}>
                  Retry pending upload
                </button>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    setCode(link.code)
                    go('show')
                  }}
                >
                  Show recovery code
                </button>
                <button className="secondary" disabled={busy} onClick={() => go('disconnect')}>
                  Disconnect device
                </button>
                <button
                  className="danger"
                  disabled={busy || link.head === 'none'}
                  onClick={() => go('delete')}
                >
                  Delete cloud account
                </button>
              </>
            ) : (
              <>
                <button
                  className="primary"
                  onClick={() => {
                    setCode(makeCode())
                    go('create')
                  }}
                >
                  Create free account
                </button>
                <button className="secondary" onClick={() => go('recover')}>
                  Recover account
                </button>
              </>
            )}
            <div className="backup-card">
              <h3>Private by design</h3>
              <p>
                Your code is your login. Game data, including journals and photos, is encrypted on
                this device before upload to Cloudflare. Save sizes and times are visible to the
                service. Guild access, duels and the AI download stay local.
              </p>
              <p>
                Use one device at a time. Restore before switching. Changes on two phones won’t
                merge.
              </p>
              <small>
                Up to 4.5 MB compressed per save. Recent, daily and monthly copies share limited
                space. At capacity, cloud writes pause or older versions expire. Local play stays
                free.
              </small>
            </div>
          </>
        )}
        {(mode === 'create' || mode === 'show') && <Code code={code} />}
        {mode === 'create' && (
          <>
            <p>
              This device will remember your code.{' '}
              {protectedSave()
                ? 'Your local passphrase protects it.'
                : 'Use Settings → Protect save with passphrase for extra privacy.'}
            </p>
            <label className="cloud-check">
              <input type="checkbox" checked={checked} onChange={(e) => check(e.target.checked)} />I
              saved my code separately and agree to encrypted cloud backups of my game.
            </label>
            <button
              className="primary"
              disabled={!checked || busy}
              onClick={() =>
                work(async () => {
                  await changeAccount(undefined, { code, head: 'none', at: 0 })
                  back()
                })
              }
            >
              Enable automatic saves
            </button>
          </>
        )}
        {mode === 'recover' && (
          <>
            <label>
              Recovery code
              <input
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                type="password"
                placeholder="10 groups of 4 characters"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
            <button
              className="primary"
              disabled={busy || !code}
              onClick={() => work(() => browse(code))}
            >
              Find saves
            </button>
          </>
        )}
        {mode === 'history' && !preview && (
          <div className="backup-card">
            <h3>Choose a save to preview</h3>
            {rows.map((row, i) => (
              <button
                className="backup-point"
                disabled={busy}
                key={row.rev}
                onClick={() =>
                  work(async () => {
                    select({ save: await loadCloud(code, row.rev), row })
                  })
                }
              >
                <CloudCheck size={20} />
                <span>
                  {i === 0 ? 'Latest cloud save' : 'Earlier cloud save'}
                  <small>{new Date(row.at).toLocaleString()}</small>
                </span>
              </button>
            ))}
          </div>
        )}
        {preview && (
          <>
            <Preview current={ui.save} incoming={preview.save} />
            <p>
              Restore the copy from {new Date(preview.row.at).toLocaleString()} and enable automatic
              saves on this device. This replaces local progress and makes the selected copy
              current. Overdue commitments are checked. Your previous local save stays in Backup
              &amp; recovery until the next restore.
            </p>
            {ui.save.realm.live && (
              <p>This replaces your local guild key. Keep your guild invitation first.</p>
            )}
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                work(async () => {
                  const top = (await list(code))[0]
                  if (top.rev !== rows[0].rev)
                    throw Error('Newer copy available. Go back and open cloud history again.')
                  if ((await accountState()).tag !== device?.tag)
                    throw Error('Device account changed. Reopen Cloud saves.')
                  await ui.replace(preview.save, false, { code, head: top.rev, at: top.at })
                })
              }
            >
              Restore cloud save
            </button>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                select(undefined)
                warn('')
              }}
            >
              Choose another save
            </button>
          </>
        )}
        {mode === 'disconnect' && (
          <>
            <p>
              Keep your code first. This stops automatic saves and forgets the code on this phone.
              Local and cloud progress remain separate. Recover with your code to use this account
              again.
            </p>
            <button
              className="secondary"
              disabled={busy}
              onClick={() =>
                work(async () => {
                  await changeAccount(device?.tag)
                  back()
                })
              }
            >
              Confirm disconnect
            </button>
          </>
        )}
        {mode === 'delete' && link && (
          <>
            <p>
              Remove all saved versions for this account from the cloud. Your game on this device
              stays intact. This cannot be undone.
            </p>
            <label>
              Type DELETE CLOUD to confirm
              <input value={word} autoComplete="off" onChange={(e) => type(e.target.value)} />
            </label>
            <button
              className="danger"
              disabled={busy || word !== 'DELETE CLOUD'}
              onClick={() =>
                work(async () => {
                  await removeCloud(link.code, link.head)
                  await changeAccount(device?.tag)
                  back()
                })
              }
            >
              Permanently delete cloud saves
            </button>
          </>
        )}
        {error && (
          <p role="alert" className="loss">
            {error}
          </p>
        )}
        {busy && <p role="status">Working…</p>}
        {mode !== 'start' && (
          <button className="secondary" disabled={busy} onClick={back}>
            Back
          </button>
        )}
      </div>
    </Dialog>
  )
}
