import { useState } from 'react'
import type { UI } from '../ui.tsx'
import { currency } from './model.ts'
import { act, NumberBox } from './shared.tsx'

export function Options(ui: UI) {
  const r = ui.save.realm
  const [p, set] = useState({
      alerts: r.alerts,
      sound: r.sound,
      bonus: r.bonus,
      currency: r.currency,
      cue: r.cue,
    }),
    [error, warn] = useState('')
  async function file(f?: File) {
    if (!f) return
    if (
      f.size > 500000 ||
      !['audio/wav', 'audio/mpeg', 'audio/x-wav', 'audio/mp4'].includes(f.type)
    ) {
      warn('Choose a WAV, M4A or MP3 under 500 KB.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      set({ ...p, cue: String(reader.result), sound: true })
      warn('')
    }
    reader.onerror = () => warn('Audio file was unreadable.')
    reader.readAsDataURL(f)
  }
  return (
    <details>
      <summary>Rewards, sound & notifications</summary>
      <div className="stack">
        <label>
          Currency display
          <select value={p.currency} onChange={(e) => set({ ...p, currency: e.target.value })}>
            {currency.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <small>Changes the label only. Amounts are never converted or sent to a bank.</small>
        <NumberBox
          label="Coins per future automatic trophy (0–100)"
          whole
          value={p.bonus}
          set={(bonus) => set({ ...p, bonus })}
        />
        <label className="toggle">
          <input
            type="checkbox"
            checked={p.alerts}
            onChange={(e) => set({ ...p, alerts: e.target.checked })}
          />
          In-app achievement notifications
        </label>
        <label className="file">
          Choose a short achievement sound
          <input
            type="file"
            accept="audio/wav,audio/mpeg,audio/mp4"
            onChange={(e) => file(e.target.files?.[0])}
          />
        </label>
        {p.cue && (
          <>
            <audio src={p.cue} controls preload="none" />
            <label className="toggle">
              <input
                type="checkbox"
                checked={p.sound}
                onChange={(e) => set({ ...p, sound: e.target.checked })}
              />
              Play on achievements and level ups
            </label>
            <button className="textbtn" onClick={() => set({ ...p, cue: undefined, sound: false })}>
              Remove sound
            </button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button
          className="secondary"
          disabled={p.bonus > 100}
          onClick={() => act(ui, { op: 'prefs', ...p })}
        >
          Save reward settings
        </button>
      </div>
    </details>
  )
}
