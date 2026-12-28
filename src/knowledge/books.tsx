import { useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  ImagePlus,
  Plus,
  Search,
  Star,
  Trophy,
} from 'lucide-react'
import { Bar, Dialog, type UI } from '../ui.tsx'
import { Cover, LogControls, Minutes, positionLabel, send, type SheetProps } from './shared.tsx'
import {
  blankBook,
  cleanISBN,
  duration,
  formats,
  isAudio,
  kinds,
  shelves,
  spent,
  uid,
  validISBN,
  type Book,
  type Note,
  type Shelf,
} from './model.ts'
async function imageFile(blob: Blob) {
  if (blob.size > 15000000) throw Error()
  const img = await createImageBitmap(blob)
  const canvas = document.createElement('canvas'),
    scale = Math.min(1, 560 / Math.max(img.width, img.height))
  canvas.width = Math.max(1, Math.round(img.width * scale))
  canvas.height = Math.max(1, Math.round(img.height * scale))
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  img.close()
  return canvas.toDataURL('image/jpeg', 0.85)
}
export function BookEditor({
  ui,
  close,
  book,
  open,
}: SheetProps & { book?: Book; open: (id: string) => void }) {
  const [b, set] = useState(book ?? blankBook()),
    [busy, lock] = useState(false),
    [msg, warn] = useState(''),
    [past, date] = useState(ui.today),
    [version] = useState(ui.save.learning.revision)
  const patch = (v: Partial<Book>) => set((prev) => ({ ...prev, ...v }))
  const locked = !!b.finished
  async function lookup() {
    const isbn = cleanISBN(b.isbn)
    if (!validISBN(isbn)) {
      warn('Enter a valid ISBN-10 or ISBN-13.')
      return
    }
    lock(true)
    warn('')
    try {
      const key = 'ISBN:' + isbn
      const res = await fetch(
        'https://openlibrary.org/api/books?bibkeys=' + key + '&format=json&jscmd=data',
        { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(9000) },
      )
      const data = (await res.json())[key]
      if (!data?.title) throw Error()
      const metadata: Partial<Book> = {
        title: String(data.title).slice(0, 200),
        author:
          data.authors
            ?.map((a: { name: string }) => a.name)
            .join(', ')
            .slice(0, 200) || b.author,
        published: String(data.publish_date || b.published).slice(0, 80),
      }
      if (!isAudio(b) && Number.isSafeInteger(data.number_of_pages))
        metadata.total = data.number_of_pages
      if (data.cover?.medium && !b.cover) {
        try {
          const url = new URL(data.cover.medium)
          if (url.protocol === 'https:' && url.hostname === 'covers.openlibrary.org')
            metadata.cover = await imageFile(
              await (
                await fetch(url, {
                  referrerPolicy: 'no-referrer',
                  signal: AbortSignal.timeout(6000),
                })
              ).blob(),
            )
        } catch {
          /* The metadata can still be used offline. */
        }
      }
      patch(metadata)
      warn('Review the Open Library details before saving.')
    } catch {
      warn('Lookup unavailable or ISBN unknown. Enter the details manually.')
    } finally {
      lock(false)
    }
  }
  async function photo(file?: File) {
    if (!file) return
    lock(true)
    warn('')
    try {
      patch({ cover: await imageFile(file) })
    } catch {
      warn('Choose a smaller JPEG or PNG image.')
    } finally {
      lock(false)
    }
  }
  const save = async () => {
    lock(true)
    if (
      await send(
        ui,
        { op: 'book', book: b, past: !book && b.shelf === 'Completed' ? past : undefined },
        version,
      )
    ) {
      close()
      open(b.id)
    }
    lock(false)
  }
  return (
    <Dialog title={book ? 'Edit book' : 'Add book'} close={close}>
      <div className="stack">
        <div className="between">
          <Cover book={b} />
          <div className="grow stack">
            <label className="file">
              <ImagePlus size={17} />
              Choose cover
              <input
                type="file"
                disabled={busy}
                accept="image/*"
                onChange={(e) => photo(e.target.files?.[0])}
              />
            </label>
            {b.cover && (
              <button className="textbtn" onClick={() => patch({ cover: '' })}>
                Remove cover
              </button>
            )}
          </div>
        </div>
        <label>
          Title
          <input
            maxLength={200}
            disabled={locked || busy}
            value={b.title}
            onChange={(e) => patch({ title: e.target.value })}
          />
        </label>
        <label>
          Author
          <input
            maxLength={200}
            disabled={locked || busy}
            value={b.author}
            onChange={(e) => patch({ author: e.target.value })}
          />
        </label>
        <div className="between">
          <label className="grow">
            ISBN
            <input
              disabled={locked || busy}
              maxLength={20}
              value={b.isbn}
              onChange={(e) => patch({ isbn: e.target.value })}
            />
          </label>
          {!locked && (
            <button className="secondary" disabled={busy || !b.isbn} onClick={lookup}>
              Look up
            </button>
          )}
        </div>
        <small>
          {locked
            ? 'Completed title, author and ISBN are locked to preserve the first completion.'
            : 'Optional lookup sends the ISBN to Open Library and requests the cover. Review details before saving.'}
        </small>
        {msg && <p className="note">{msg}</p>}
        <div className="dates">
          <label>
            Format
            <select
              disabled={busy || locked || ui.save.learning.sessions.some((x) => x.target === b.id)}
              value={b.format}
              onChange={(e) => patch({ format: e.target.value as Book['format'] })}
            >
              {formats.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <label>
            Shelf
            <select value={b.shelf} onChange={(e) => patch({ shelf: e.target.value as Shelf })}>
              {shelves
                .filter((x) => !book || locked || x !== 'Completed')
                .map((x) => (
                  <option key={x}>{x}</option>
                ))}
            </select>
          </label>
        </div>
        {!book && b.shelf === 'Completed' && (
          <>
            <label>
              Finished on
              <input
                type="date"
                value={past}
                max={ui.today}
                onChange={(e) => date(e.target.value)}
              />
            </label>
            <small>Past completions count toward the challenge and earn no retroactive XP.</small>
          </>
        )}
        <div className="dates">
          <Minutes
            label={isAudio(b) ? 'Total minutes' : 'Total pages'}
            value={b.total}
            set={(total) => patch({ total })}
          />
          {b.shelf !== 'Completed' && (
            <Minutes
              label={isAudio(b) ? 'Current minute' : 'Current page'}
              value={b.position}
              set={(position) => patch({ position })}
            />
          )}
        </div>
        <label>
          Chapter
          <input
            value={b.chapter}
            maxLength={120}
            onChange={(e) => patch({ chapter: e.target.value })}
          />
        </label>
        <div className="dates">
          <label>
            Genre
            <input
              value={b.genre}
              maxLength={200}
              onChange={(e) => patch({ genre: e.target.value })}
            />
          </label>
          <label>
            Published
            <input
              value={b.published}
              maxLength={80}
              onChange={(e) => patch({ published: e.target.value })}
            />
          </label>
        </div>
        <label>
          Rating
          <select value={b.rating} onChange={(e) => patch({ rating: +e.target.value })}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <option key={i} value={i}>
                {i ? '★'.repeat(i) : 'Unrated'}
              </option>
            ))}
          </select>
        </label>
        <label>
          Reflection
          <textarea
            value={b.reflection}
            maxLength={8000}
            onChange={(e) => patch({ reflection: e.target.value })}
          />
        </label>
        <button
          className="primary"
          disabled={busy || !b.title.trim() || (!book && b.shelf === 'Completed' && !past)}
          onClick={save}
        >
          Save book
        </button>
      </div>
    </Dialog>
  )
}
export function Notes({ ui, book }: { ui: UI; book?: Book }) {
  const l = ui.save.learning
  const [q, find] = useState(''),
    [kind, filter] = useState('All entries'),
    [note, edit] = useState<Note>()
  const list = l.notes
    .filter(
      (n) =>
        (!book || n.book === book.id) &&
        (kind === 'All entries' || n.kind === kind) &&
        [n.body, n.location, l.books.find((b) => b.id === n.book)?.title]
          .join(' ')
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .reverse()
  return (
    <section className="panel stack">
      <div className="between">
        <h2>Notebook</h2>
        {book && (
          <button
            className="textbtn"
            onClick={() =>
              edit({
                id: uid(),
                book: book.id,
                kind: 'Note',
                body: '',
                date: ui.today,
                location: book.chapter || positionLabel(book),
              })
            }
          >
            <Plus size={16} />
            Add entry
          </button>
        )}
      </div>
      {!book && (
        <div className="dates">
          <input
            type="search"
            aria-label="Search notebook"
            placeholder="Search notes"
            value={q}
            onChange={(e) => find(e.target.value)}
          />
          <select aria-label="Filter entries" value={kind} onChange={(e) => filter(e.target.value)}>
            {['All entries', ...kinds].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
      )}
      {!list.length && (
        <p>
          {book
            ? 'Keep a note, highlight or favorite quote here.'
            : 'Open a book to add notes, highlights and favorite quotes.'}
        </p>
      )}
      {list.map((x) => (
        <button key={x.id} className="inscription" onClick={() => edit(x)}>
          <small>
            {x.kind} · {x.date}
          </small>
          {!book && <strong>{l.books.find((b) => b.id === x.book)?.title}</strong>}
          <span className="pre">{x.body}</span>
          <small>{x.location}</small>
        </button>
      ))}
      {note && (
        <Dialog title="Notebook entry" close={() => edit(undefined)}>
          <div className="stack">
            <label>
              Entry type
              <select
                value={note.kind}
                onChange={(e) => edit({ ...note, kind: e.target.value as Note['kind'] })}
              >
                {kinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Location
              <input
                value={note.location}
                maxLength={120}
                onChange={(e) => edit({ ...note, location: e.target.value })}
              />
            </label>
            <label>
              Text
              <textarea
                maxLength={8000}
                rows={6}
                value={note.body}
                onChange={(e) => edit({ ...note, body: e.target.value })}
              />
            </label>
            <button
              className="primary"
              disabled={!note.body.trim()}
              onClick={async () => {
                if (await send(ui, { op: 'note', note })) edit(undefined)
              }}
            >
              Save entry
            </button>
            {l.notes.some((x) => x.id === note.id) && (
              <button
                className="danger"
                onClick={async () => {
                  if (
                    confirm('Delete this entry?') &&
                    (await send(ui, { op: 'removeNote', id: note.id }))
                  )
                    edit(undefined)
                }}
              >
                Delete entry
              </button>
            )}
          </div>
        </Dialog>
      )}
    </section>
  )
}
export function ShelfList({
  ui,
  open,
  add,
}: {
  ui: UI
  open: (id: string) => void
  add: () => void
}) {
  const [q, find] = useState(''),
    [shelf, filter] = useState('All books')
  const l = ui.save.learning
  const books = l.books
    .filter(
      (b) =>
        b.archived === (shelf === 'Archive') &&
        (['All books', 'Archive'].includes(shelf) || b.shelf === shelf) &&
        [b.title, b.author, b.genre, b.isbn].join(' ').toLowerCase().includes(q.toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(b.shelf === 'Currently Reading') - Number(a.shelf === 'Currently Reading') ||
        a.title.localeCompare(b.title),
    )
  return (
    <section className="panel stack">
      <div className="between">
        <h2>
          <BookOpen size={21} />
          Bookshelves
        </h2>
        <button className="textbtn" onClick={add}>
          <Plus size={17} />
          Add book
        </button>
      </div>
      <div className="dates">
        <label className="finder">
          <Search size={17} />
          <input
            type="search"
            aria-label="Search books"
            placeholder="Search"
            value={q}
            onChange={(e) => find(e.target.value)}
          />
        </label>
        <select aria-label="Filter shelf" value={shelf} onChange={(e) => filter(e.target.value)}>
          {['All books', ...shelves, 'Archive'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      {!books.length && (
        <div className="empty-shelf">
          <BookOpen size={35} />
          <h3>{l.books.length ? 'No matching books' : 'Your first volume'}</h3>
          <p>
            {l.books.length
              ? 'Change the shelf or search terms.'
              : 'Add a book or audiobook to track progress, save quotes and begin your yearly challenge.'}
          </p>
        </div>
      )}
      <div className="book-grid">
        {books.map((b) => (
          <button key={b.id} className="book-cell" onClick={() => open(b.id)}>
            <Cover book={b} />
            <span className="grow">
              <small>{b.shelf}</small>
              <strong>{b.title}</strong>
              <small>{b.author}</small>
              {!!b.total && <Bar value={b.position / b.total} />}
              <small>{positionLabel(b)}</small>
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
      </div>
    </section>
  )
}
export function Volume({
  ui,
  b,
  back,
  edit,
  log,
}: {
  ui: UI
  b: Book
  back: () => void
  edit: () => void
  log: () => void
}) {
  const [confirming, confirmFinish] = useState(false)
  const l = ui.save.learning,
    rows = l.sessions.filter((x) => x.target === b.id)
  return (
    <>
      <div className="between">
        <button className="textbtn" onClick={back}>
          <ArrowLeft size={16} />
          All books
        </button>
        <button className="textbtn" onClick={edit}>
          Edit book
        </button>
      </div>
      <div className="split training-split">
        <section className="panel stack">
          <div className="book-face">
            <Cover book={b} />
            <div className="grow">
              <span className="eyebrow">{b.archived ? 'Archived' : b.shelf}</span>
              <h2>{b.title}</h2>
              <p>{b.author}</p>
              <small>{[b.format, b.genre, b.published].filter(Boolean).join(' · ')}</small>
              {!!b.rating && (
                <span className="gold">
                  <Star size={14} /> {b.rating} / 5
                </span>
              )}
            </div>
          </div>
          <div>
            <div className="between">
              <strong>{positionLabel(b)}</strong>
              {!!b.total && (
                <span className="gold">{Math.floor((100 * b.position) / b.total)}%</span>
              )}
            </div>
            {!!b.total && <Bar value={b.position / b.total} />}
          </div>
          <small>
            {rows.length} {rows.length === 1 ? 'session' : 'sessions'} · {duration(spent(rows))}{' '}
            logged{b.finished ? ' · Finished ' + b.finished.date : ''}
          </small>
          {b.reflection && <p className="pre">{b.reflection}</p>}
          {!b.archived && b.shelf !== 'Completed' && (
            <>
              <LogControls ui={ui} id={b.id} log={log} />
              {!!rows.length && l.timer?.target !== b.id && (
                <button className="secondary" onClick={() => confirmFinish(true)}>
                  <Trophy size={16} />
                  Finish book
                </button>
              )}
            </>
          )}
          {b.shelf === 'Completed' && (
            <button className="secondary" onClick={edit}>
              Rate & reflect
            </button>
          )}
          <button
            className="textbtn"
            disabled={l.timer?.target === b.id}
            onClick={async () => {
              if (await send(ui, { op: 'archive', id: b.id })) back()
            }}
          >
            {b.archived ? 'Restore book' : 'Archive book'}
          </button>
          {!rows.length && l.timer?.target !== b.id && !b.finished?.tx && (
            <button
              className="danger"
              onClick={async () => {
                if (
                  confirm('Permanently delete this book, its notes and any past completion?') &&
                  (await send(ui, { op: 'deleteBook', id: b.id }))
                )
                  back()
              }}
            >
              Delete book
            </button>
          )}
        </section>
        <Notes ui={ui} book={b} />
      </div>
      {confirming && (
        <Dialog title="Finish book?" close={() => confirmFinish(false)}>
          <div className="stack">
            <p>
              Confirm you finished {b.title}.{' '}
              {b.finished
                ? 'The first completion is already recorded.'
                : 'One-time bonus if finished now · +' + ui.reward(150) + ' XP.'}
            </p>
            <button
              className="primary"
              onClick={async () => {
                if (await send(ui, { op: 'finish', id: b.id })) confirmFinish(false)
              }}
            >
              Confirm completion
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
