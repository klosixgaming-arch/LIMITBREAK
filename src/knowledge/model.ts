import { day, shift, type Entry } from '../engine.ts'
import { branches } from '../rules.ts'
import { validDay } from '../missions.ts'

export const shelves = ['Want to Read', 'Currently Reading', 'Completed', 'Abandoned'] as const
export const formats = ['Print', 'E-book', 'Audiobook'] as const
export const kinds = ['Note', 'Highlight', 'Favorite quote'] as const
export type Shelf = (typeof shelves)[number]
export type Book = {
  id: string
  title: string
  author: string
  isbn: string
  format: (typeof formats)[number]
  genre: string
  published: string
  cover: string
  total: number
  position: number
  chapter: string
  shelf: Shelf
  rating: number
  reflection: string
  archived: boolean
  finished?: { date: string; tx?: string; previous: number }
}
export type Subject = {
  id: string
  name: string
  skill: string
  target: number
  due: string
  objective: string
  archived: boolean
}
export type Note = {
  id: string
  book: string
  kind: (typeof kinds)[number]
  body: string
  location: string
  date: string
}
export type Card = {
  id: string
  subject: string
  front: string
  back: string
  due: string
  box: number
}
export type Review = { card: string; at: number; date: string; known: boolean; subject: string }
export type Timer = { target: string; start: number; paused: number; elapsed: number }
export type Session = {
  id: string
  target: string
  date: string
  seconds: number
  at: number
  note: string
  from: number
  to: number
  chapter: string
  priorChapter: string
}
export type Learning = {
  revision: number
  books: Book[]
  subjects: Subject[]
  sessions: Session[]
  cards: Card[]
  notes: Note[]
  reviews: Review[]
  timer?: Timer
  challenges: { year: number; goal: number }[]
}
export const newLearning = (): Learning => ({
  revision: 0,
  books: [],
  subjects: [],
  sessions: [],
  cards: [],
  notes: [],
  reviews: [],
  challenges: [],
})
export const rules = { read: 1200, study: 600 }
export const uid = () => crypto.randomUUID()
export const isAudio = (b: Book) => b.format === 'Audiobook'
export const units = (b: Book) => (isAudio(b) ? 'min' : 'pages')
export function blankBook(): Book {
  return {
    id: uid(),
    title: '',
    author: '',
    genre: '',
    published: '',
    isbn: '',
    format: 'Print',
    cover: '',
    total: 0,
    position: 0,
    chapter: '',
    shelf: 'Want to Read',
    rating: 0,
    reflection: '',
    archived: false,
  }
}
export function blankSubject(): Subject {
  return {
    id: uid(),
    name: '',
    skill: 'Specialized knowledge',
    target: 120,
    due: '',
    objective: '',
    archived: false,
  }
}
export const targetName = (l: Learning, id: string) =>
  l.books.find((b) => b.id === id)?.title ?? l.subjects.find((x) => x.id === id)?.name ?? ''
export const isReading = (l: Learning, id: string) => l.books.some((b) => b.id === id)
export const elapsed = (t: Timer, now: number) =>
  Math.max(0, Math.floor((t.elapsed + (t.paused ? 0 : now - t.start)) / 1000))
export function duration(seconds: number) {
  const m = Math.floor(seconds / 60),
    h = Math.floor(m / 60)
  return h
    ? h + 'h ' + (m % 60) + 'm'
    : m
      ? m + 'm' + (seconds % 60 ? ' ' + (seconds % 60) + 's' : '')
      : seconds + 's'
}
export const clock = (sec: number) =>
  [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60]
    .map((x) => String(x).padStart(2, '0'))
    .join(':')
export const spent = (rows: Session[]) => rows.reduce((n, x) => n + x.seconds, 0)
export const daily = (l: Learning, date: string, kind: 'read' | 'study') =>
  spent(l.sessions.filter((x) => x.date === date && isReading(l, x.target) === (kind === 'read')))
export function statistics(l: Learning, from: string, through: string) {
  const inRange = (d: string) => d >= from && d <= through
  const rows = l.sessions.filter((x) => inRange(x.date)),
    read = rows.filter((x) => isReading(l, x.target))
  const pages = read
    .filter((x) => !isAudio(l.books.find((b) => b.id === x.target)!))
    .reduce((sum, x) => sum + Math.max(0, x.to - x.from), 0)
  const reviews = l.reviews.filter((x) => inRange(x.date))
  return {
    rows,
    books: l.books.filter((b) => b.finished && inRange(b.finished.date)),
    pages,
    read: spent(read),
    study: spent(rows) - spent(read),
    reviews,
    known: reviews.filter((x) => x.known).length,
    days: new Set(rows.map((x) => x.date)).size,
  }
}
export function ensure(value: unknown, message = 'Invalid learning data.'): asserts value {
  if (!value) throw Error(message)
}
export const cleanISBN = (s: string) => s.replace(/[\s-]/g, '').toUpperCase()
export function validISBN(s: string) {
  if (/^\d{9}[\dX]$/.test(s))
    return [...s].reduce((n, d, i) => n + (d === 'X' ? 10 : +d) * (10 - i), 0) % 11 === 0
  return (
    /^97[89]\d{10}$/.test(s) && [...s].reduce((n, d, i) => n + +d * (i % 2 ? 3 : 1), 0) % 10 === 0
  )
}
function isbnKey(isbn: string) {
  return isbn.length === 10 ? '978' + isbn.slice(0, -1) : isbn.slice(0, -1)
}
function sameTitle(a: Book, b: Book) {
  const norm = (s: string) =>
    s
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, '')
  return norm(a.title) === norm(b.title) && norm(a.author) === norm(b.author)
}
export function sameBook(a: Book, b: Book) {
  return a.id !== b.id && (sameTitle(a, b) || (!!a.isbn && isbnKey(a.isbn) === isbnKey(b.isbn)))
}
export const idOk = (s: string) => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(s)
const str = (s: string, max = 200) => typeof s === 'string' && s.length <= max
const required = (s: string, max = 200) => str(s, max) && !!s.trim()
export const count = (v: number, max = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(v) && v >= 0 && v <= max
export function checkBook(b: Book) {
  ensure(
    idOk(b.id) &&
      required(b.title) &&
      str(b.author) &&
      str(b.genre) &&
      str(b.published, 80) &&
      formats.includes(b.format) &&
      shelves.includes(b.shelf) &&
      typeof b.archived === 'boolean',
    'Enter a title and valid format.',
  )
  ensure(str(b.isbn, 13) && (!b.isbn || validISBN(b.isbn)), 'Check the ISBN-10 or ISBN-13.')
  ensure(
    str(b.cover, 800000) && (!b.cover || /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(b.cover)),
    'Use a smaller JPEG or PNG cover.',
  )
  ensure(
    count(b.total, 1000000) &&
      count(b.position, 1000000) &&
      (!b.total || b.position <= b.total) &&
      str(b.chapter, 120),
    'Position cannot exceed the total.',
  )
  ensure(count(b.rating, 5) && str(b.reflection, 8000))
  ensure(b.shelf !== 'Completed' || b.finished)
  if (b.finished)
    ensure(
      validDay(b.finished.date) &&
        count(b.finished.previous, 1000000) &&
        (b.finished.tx === undefined || required(b.finished.tx)),
    )
}
export function checkSubject(x: Subject) {
  ensure(
    idOk(x.id) &&
      required(x.name, 100) &&
      str(x.objective, 1200) &&
      count(x.target, 1000000) &&
      x.target > 0 &&
      branches.knowledge.includes(x.skill) &&
      (!x.due || validDay(x.due)) &&
      typeof x.archived === 'boolean',
    'Enter a subject and a positive minute goal.',
  )
}
export function checkCard(x: Card) {
  ensure(
    idOk(x.id) &&
      required(x.front, 1200) &&
      required(x.back, 3000) &&
      validDay(x.due) &&
      count(x.box, 5),
    'Every card needs a question and an answer.',
  )
}
export function checkNote(x: Note) {
  ensure(
    idOk(x.id) &&
      kinds.includes(x.kind) &&
      required(x.body, 8000) &&
      str(x.location, 120) &&
      validDay(x.date),
    'Write a note before saving.',
  )
}
export function checkLearning(l: Learning, awards: Map<string, Entry>) {
  ensure(count(l.revision))
  for (const a of [l.books, l.sessions, l.subjects, l.notes, l.cards, l.reviews, l.challenges])
    ensure(Array.isArray(a))
  const ids = [...l.books, ...l.subjects, ...l.sessions, ...l.notes, ...l.cards].map((x) => x.id)
  ensure(ids.every(idOk) && new Set(ids).size === ids.length)
  const targets = new Set([...l.books, ...l.subjects].map((x) => x.id))
  for (const b of l.books) {
    checkBook(b)
    ensure(!l.books.some((x) => sameBook(x, b)))
    if (b.finished?.tx) {
      const e = awards.get(b.finished.tx)
      ensure(e && e.item === 'book' && e.source === 'book/' + b.id && e.day === b.finished.date)
    }
  }
  l.subjects.forEach(checkSubject)
  for (const s of l.sessions) {
    ensure(
      targets.has(s.target) &&
        validDay(s.date) &&
        count(s.at) &&
        count(s.seconds, 86400) &&
        s.seconds > 0 &&
        str(s.note, 3000) &&
        str(s.chapter, 120) &&
        str(s.priorChapter, 120) &&
        count(s.from, 1000000) &&
        count(s.to, 1000000),
    )
  }
  for (const n of l.notes) {
    checkNote(n)
    ensure(isReading(l, n.book))
  }
  for (const x of l.cards) {
    checkCard(x)
    ensure(l.subjects.some((s) => s.id === x.subject))
  }
  for (const r of l.reviews)
    ensure(
      idOk(r.card) &&
        l.subjects.some((s) => s.id === r.subject) &&
        typeof r.known === 'boolean' &&
        validDay(r.date) &&
        count(r.at),
    )
  for (const x of l.challenges)
    ensure(count(x.year, 9999) && x.year >= 1 && count(x.goal, 10000) && x.goal > 0)
  ensure(new Set(l.challenges.map((x) => x.year)).size === l.challenges.length)
  const t = l.timer
  if (t)
    ensure(
      targets.has(t.target) &&
        count(t.start) &&
        count(t.paused) &&
        count(t.elapsed) &&
        ![...l.books, ...l.subjects].some(
          (x) => x.id === t.target && (x.archived || ('shelf' in x && x.shelf === 'Completed')),
        ),
    )
  for (const e of awards.values()) {
    if (e.subject !== undefined)
      ensure(e.item === 'study' && l.subjects.some((x) => x.id === e.subject))
    if (e.learning)
      ensure((e.item === 'read' || e.item === 'study') && daily(l, e.day, e.item) >= rules[e.item])
    if (e.item === 'book') ensure(l.books.some((b) => b.finished?.tx === e.id))
    if (e.source.startsWith('learning/')) {
      ensure(e.item === 'read' || e.item === 'study')
      const i = Number(e.source.split('/').at(-1))
      ensure(
        e.source === 'learning/' + e.item + '/' + e.day + '/' + i &&
          count(i) &&
          i >= 2 &&
          daily(l, e.day, e.item) >= i * rules[e.item],
      )
    }
  }
}
export function nextReview(c: Card, known: boolean, now: Date) {
  const box = known ? Math.min(5, c.box + 1) : 0
  return { ...c, box, due: shift(day(now), [0, 1, 3, 7, 14, 30][box]) }
}
