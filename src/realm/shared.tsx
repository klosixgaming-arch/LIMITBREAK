import { pcModel } from '../device.ts'
import { draftRequest } from '../phone/ai.tsx'
import { useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { Dialog, type UI } from '../ui.tsx'
import { Editor } from '../editor.tsx'
import { createDraft, type Draft } from '../missions.ts'
import { isFin, isMind, type Log, type Action } from './model.ts'

export const act = (ui: UI, action: Action, revision = ui.save.realm.revision) =>
  ui.run({ type: 'realm', action, revision })
export const cash = (ui: UI, n: number) =>
  n.toLocaleString(undefined, {
    style: 'currency',
    currency: ui.save.realm.currency,
    maximumFractionDigits: 2,
  })
export function NumberBox({
  label,
  value,
  set,
  whole = false,
}: {
  label: string
  value: number
  set: (n: number) => void
  whole?: boolean
}) {
  const [raw, change] = useState<string>()
  return (
    <label>
      {label}
      <input
        inputMode={whole ? 'numeric' : 'decimal'}
        placeholder="0"
        value={raw ?? (value || '')}
        onBlur={() => change(undefined)}
        onChange={(e) => {
          const x = e.target.value.replace(',', '.')
          if ((whole ? /^\d{0,9}$/ : /^\d{0,12}(\.\d{0,2})?$/).test(x)) {
            change(x)
            set(Number(x) || 0)
          }
        }}
      />
    </label>
  )
}
export function Picture({ src, set }: { src: string; set: (s: string) => void }) {
  const [error, warn] = useState(''),
    [busy, wait] = useState(false)
  async function file(f?: File) {
    if (!f) return
    wait(true)
    try {
      const im = await createImageBitmap(f),
        canvas = document.createElement('canvas')
      const scale = Math.min(1, 1100 / Math.max(im.width, im.height))
      canvas.width = Math.max(1, Math.round(im.width * scale))
      canvas.height = Math.max(1, Math.round(im.height * scale))
      canvas.getContext('2d')!.drawImage(im, 0, 0, canvas.width, canvas.height)
      im.close()
      set(canvas.toDataURL('image/jpeg', 0.82))
      warn('')
    } catch {
      warn('Try a smaller JPEG or PNG.')
    } finally {
      wait(false)
    }
  }
  return (
    <>
      {src ? (
        <>
          <img className="realm-photo" alt="Saved attachment" src={src} />
          <button className="textbtn" onClick={() => set('')}>
            Remove image
          </button>
        </>
      ) : (
        <label className="file">
          <ImagePlus size={17} />
          {busy ? 'Processing…' : 'Add image'}
          <input
            type="file"
            disabled={busy}
            accept="image/*"
            onChange={(e) => file(e.target.files?.[0])}
          />
        </label>
      )}
      {error && <small className="loss">{error}</small>}
    </>
  )
}
export function questFor(ui: UI, x: Log) {
  const d = createDraft(
    x.kind === 'Business' ? 'Project' : 'Quest',
    ui.today,
    isFin(x.kind) ? 'financial' : isMind(x.kind) ? 'mental' : 'family',
  )
  d.title = x.title.slice(0, 120)
  d.description = x.notes.slice(0, 600)
  d.skill =
    x.kind === 'Business'
      ? 'Entrepreneurship'
      : x.kind === 'Education'
        ? 'Investing knowledge'
        : isMind(x.kind)
          ? 'Mindfulness'
          : isFin(x.kind)
            ? 'Budgeting'
            : x.circle === 'Family'
              ? 'Family time'
              : x.circle
  d.xp = x.kind === 'Business' ? 500 : 15
  if (x.date > ui.today) d.due = x.date
  return d
}
export function QuestSheet({ ui, initial, close }: { ui: UI; initial: Draft; close: () => void }) {
  const [draft, set] = useState(initial)
  return (
    <Dialog title="Review quest" close={close}>
      <Editor
        ui={ui}
        draft={draft}
        update={set}
        onSaved={() => {
          close()
          ui.go('Quests')
        }}
      />
    </Dialog>
  )
}
export async function assist(mode: string, passage: string) {
  const r = await draftRequest('/api/life-draft', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode, passage, consent: true }),
    signal: pcModel ? AbortSignal.timeout(95000) : undefined,
  })
  if (!r.ok || !r.headers.get('content-type')?.includes('application/json')) throw Error()
  const data = await r.json()
  return data.cards as { front: string; back: string }[]
}
export function Trend({
  data,
  limit = 1,
}: {
  limit?: number
  data: { label: string; n: number; text: string }[]
}) {
  const max = Math.max(...data.map((x) => Math.abs(x.n)), limit)
  return (
    <div className="stack">
      {data.map((x, i) => (
        <div key={i}>
          <div className="between">
            <small>{x.label}</small>
            <strong>{x.text}</strong>
          </div>
          <div className="time-chart">
            <i
              style={{
                width: (Math.abs(x.n) / max) * 100 + '%',
                background: x.n < 0 ? '#fa8cab' : 'var(--accent,var(--gold))',
              }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}
