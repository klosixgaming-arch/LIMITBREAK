import { active, apply, day, record, completeLinked, type Save, type Entry } from '../engine.ts'
import { activity } from '../rules.ts'
import { validDay } from '../missions.ts'
import {
  ensure,
  nextReview,
  checkSubject,
  checkNote,
  checkBook,
  checkCard,
  elapsed,
  count,
  cleanISBN,
  sameBook,
  daily,
  idOk,
  rules,
  spent,
  type Book,
  type Note,
  type Subject,
  type Card,
  type Learning,
} from './model.ts'

export type LearnAction =
  | { op: 'book'; book: Book; past?: string }
  | { op: 'finish' | 'deleteBook'; id: string }
  | { op: 'archive'; id: string }
  | { op: 'subject'; subject: Subject }
  | { op: 'note'; note: Note }
  | { op: 'cards'; cards: Card[] }
  | { op: 'review'; id: string; known: boolean }
  | { op: 'removeCard' | 'removeNote' | 'removeSession'; id: string }
  | { op: 'start'; target: string }
  | { op: 'pause' | 'resume' | 'discard' }
  | {
      op: 'log'
      target: string
      seconds: number
      timed: boolean
      position: number
      chapter: string
      note: string
      id: string
    }
  | { op: 'challenge'; goal: number; year: number }
export type LearningCommand = { type: 'learning'; revision: number; action: LearnAction }
const put = <T extends { id: string }>(list: T[], next: T) => {
  const i = list.findIndex((x) => x.id === next.id)
  if (i < 0) list.push(next)
  else list[i] = next
}
function usable(l: Learning, target: string) {
  const x = [...l.books, ...l.subjects].find((x) => x.id === target)
  ensure(
    x && !x.archived && (!('shelf' in x) || x.shelf !== 'Completed'),
    'Reopen this title or subject before logging.',
  )
  return x
}
function source(item: string, date: string, block: number) {
  return block === 1 ? date + '/' + item : 'learning/' + item + '/' + date + '/' + block
}
function awardTime(s: Save, now: Date, target: string, before: number, after: number) {
  const l = s.learning,
    subject = l.subjects.find((x) => x.id === target)
  const item = subject ? 'study' : 'read',
    date = day(now)
  for (let i = Math.floor(before / rules[item]) + 1; i <= Math.floor(after / rules[item]); i++) {
    const key = source(item, date, i)
    if (active(s).some((e) => e.source === key)) continue
    if (i === 1) {
      apply(s, { type: 'log', item, source: key, subjectId: subject?.id }, now)
    } else {
      record(
        s,
        now,
        item,
        key,
        'award',
        activity(item).xp,
        undefined,
        undefined,
        undefined,
        undefined,
        subject?.id,
      )
      completeLinked(s, now, item)
    }
    const e = s.ledger.findLast((e) => e.source === key)!
    e.learning = true
    e.label = subject
      ? 'Study · ' + subject.name
      : 'Reading · ' + l.books.find((x) => x.id === target)!.title
  }
}
export function reverseLearning(s: Save, e: Entry) {
  const l = s.learning
  const b = l.books.find((x) => x.finished?.tx === e.id)
  if (b) {
    if (b.shelf === 'Completed') {
      b.shelf = 'Currently Reading'
      b.position = b.total ? Math.min(b.total, b.finished!.previous) : b.finished!.previous
    }
    delete b.finished
    l.revision++
  }
}
export function learn(s: Save, cmd: LearningCommand, now: Date) {
  const l = s.learning,
    c = cmd.action,
    date = day(now)
  ensure(cmd.revision === l.revision, 'Your library changed. Reopen this screen and try again.')
  switch (c.op) {
    case 'book': {
      const old = l.books.find((x) => x.id === c.book.id)
      const b = {
        ...c.book,
        title: c.book.title.trim(),
        author: c.book.author.trim(),
        isbn: cleanISBN(c.book.isbn),
        archived: old?.archived ?? false,
        finished: old?.finished,
      }
      if (c.past) {
        ensure(!old && validDay(c.past) && c.past <= date, 'Choose a past completion date.')
        b.finished = { date: c.past, previous: b.position }
        b.shelf = 'Completed'
      }
      if (b.shelf === 'Completed') {
        ensure(l.timer?.target !== b.id, 'End this book’s timer before marking it completed.')
        ensure(b.finished, 'Use Finish book to confirm completion.')
        if (b.total) b.position = b.total
      }
      checkBook(b)
      ensure(
        !l.books.some((x) => sameBook(x, b)),
        'This book is already in your library. Check the archive too.',
      )
      ensure(!l.subjects.some((x) => x.id === b.id))
      if (old) {
        if (l.sessions.some((x) => x.target === b.id) || b.finished) {
          ensure(b.format === old.format, 'Keep the original format after logging sessions.')
          ensure(
            !b.total ||
              l.sessions
                .filter((x) => x.target === b.id)
                .every((x) => Math.max(x.to, x.from) <= b.total),
            'Total is below a previously logged position.',
          )
        }
        if (old.finished)
          ensure(
            old.title === b.title && old.author === b.author && old.isbn === b.isbn,
            'Completed book identity is locked.',
          )
      }
      put(l.books, b)
      break
    }
    case 'deleteBook': {
      const b = l.books.find((x) => x.id === c.id)
      ensure(
        b &&
          !b.finished?.tx &&
          l.timer?.target !== c.id &&
          !l.sessions.some((x) => x.target === c.id),
        'Archive a book with logged time to keep your records.',
      )
      l.notes = l.notes.filter((x) => x.book !== c.id)
      l.books = l.books.filter((x) => x.id !== c.id)
      break
    }
    case 'finish': {
      const b = l.books.find((x) => x.id === c.id)
      ensure(
        b && !b.archived && b.shelf !== 'Completed' && l.timer?.target !== b.id,
        'Finish the current session first.',
      )
      ensure(
        l.sessions.some((x) => x.target === b.id),
        'Log a session before finishing this book.',
      )
      if (!b.finished) {
        record(s, now, 'book', 'book/' + b.id, 'award', activity('book').xp)
        const e = s.ledger.at(-1)!
        e.label = 'Book completed · ' + b.title
        b.finished = { tx: e.id, date, previous: b.position }
      }
      b.shelf = 'Completed'
      if (b.total) b.position = b.total
      break
    }
    case 'archive': {
      const x = [...l.books, ...l.subjects].find((x) => x.id === c.id)
      ensure(x && l.timer?.target !== c.id, 'Close the active timer first.')
      x.archived = !x.archived
      break
    }
    case 'subject': {
      const x = { ...c.subject, name: c.subject.name.trim() }
      checkSubject(x)
      ensure(
        !l.books.some((b) => b.id === x.id) &&
          !l.subjects.some((y) => y.id !== x.id && y.name.toLowerCase() === x.name.toLowerCase()),
        'Choose a unique subject name.',
      )
      put(l.subjects, x)
      break
    }
    case 'note': {
      checkNote(c.note)
      ensure(l.books.some((b) => b.id === c.note.book))
      put(l.notes, c.note)
      break
    }
    case 'cards': {
      ensure(c.cards.length > 0 && c.cards.length <= 20)
      for (const card of c.cards) {
        checkCard(card)
        ensure(l.subjects.some((x) => x.id === card.subject))
        const prev = l.cards.find((x) => x.id === card.id)
        ensure(
          !l.cards.some(
            (x) =>
              x.subject === card.subject &&
              x.id !== card.id &&
              x.front.trim().toLowerCase() === card.front.trim().toLowerCase(),
          ),
          'Duplicate question in this subject.',
        )
        put(l.cards, { ...card, box: prev?.box ?? 0, due: prev?.due ?? date })
      }
      break
    }
    case 'removeCard':
      l.cards = l.cards.filter((x) => x.id !== c.id)
      break
    case 'removeNote':
      l.notes = l.notes.filter((x) => x.id !== c.id)
      break
    case 'review': {
      const x = l.cards.find((x) => x.id === c.id)
      ensure(x && x.due <= date, 'This card is not due yet.')
      l.reviews.push({ card: x.id, subject: x.subject, at: +now, date, known: c.known })
      put(l.cards, nextReview(x, c.known, now))
      break
    }
    case 'start': {
      ensure(!l.timer, 'A timer is already active.')
      usable(l, c.target)
      l.timer = { target: c.target, start: +now, paused: 0, elapsed: 0 }
      break
    }
    case 'pause':
      ensure(l.timer && !l.timer.paused && +now >= l.timer.start)
      l.timer.elapsed += +now - l.timer.start
      l.timer.paused = +now
      break
    case 'resume':
      ensure(l.timer?.paused)
      l.timer.start = +now
      l.timer.paused = 0
      break
    case 'discard':
      ensure(l.timer)
      delete l.timer
      break
    case 'log': {
      usable(l, c.target)
      const b = l.books.find((x) => x.id === c.target),
        item = b ? 'read' : 'study'
      ensure(idOk(c.id) && !l.sessions.some((x) => x.id === c.id), 'Session already saved.')
      ensure(c.timed ? l.timer?.target === c.target : !l.timer, 'Finish the active timer first.')
      const seconds = c.timed ? elapsed(l.timer!, +now) : c.seconds
      ensure(
        count(seconds, 86400) &&
          seconds > 0 &&
          spent(l.sessions.filter((x) => x.date === date)) + seconds <= 86400,
        'Log a positive time within one day.',
      )
      ensure(
        typeof c.note === 'string' &&
          c.note.length <= 3000 &&
          typeof c.chapter === 'string' &&
          c.chapter.length <= 120,
      )
      const before = daily(l, date, item)
      if (b)
        ensure(
          count(c.position, 1000000) && (!b.total || c.position <= b.total),
          'Check your ending position against the book length.',
        )
      l.sessions.push({
        id: c.id,
        date,
        at: +now,
        target: c.target,
        seconds,
        note: c.note,
        chapter: c.chapter,
        priorChapter: b?.chapter ?? '',
        from: b?.position ?? 0,
        to: b ? c.position : 0,
      })
      if (b) {
        b.position = c.position
        b.chapter = c.chapter
        b.shelf = 'Currently Reading'
      }
      delete l.timer
      awardTime(s, now, c.target, before, before + seconds)
      break
    }
    case 'removeSession': {
      const x = l.sessions.find((x) => x.id === c.id)
      ensure(
        x && l.sessions.findLast((y) => y.target === x.target) === x,
        'Remove the latest session for this title or subject first.',
      )
      const b = l.books.find((y) => y.id === x.target),
        item = b ? 'read' : 'study'
      ensure(
        !b?.finished?.tx || l.sessions.filter((y) => y.target === x.target).length > 1,
        'Undo the book award in XP history before removing the last session.',
      )
      if (b && b.shelf !== 'Completed') {
        b.position = x.from
        b.chapter = x.priorChapter
      }
      const before = daily(l, x.date, item)
      l.sessions = l.sessions.filter((y) => y !== x)
      for (
        let i = Math.floor(before / rules[item]);
        i > Math.floor((before - x.seconds) / rules[item]);
        i--
      ) {
        const e = active(s).find((e) => e.source === source(item, x.date, i))
        if (e?.learning) apply(s, { type: 'undo', id: e.id }, now)
      }
      break
    }
    case 'challenge': {
      ensure(
        count(c.goal, 10000) && c.goal && c.year === now.getFullYear(),
        'Choose an annual target of 1–10,000 books.',
      )
      l.challenges = [
        ...l.challenges.filter((x) => x.year !== c.year),
        { year: c.year, goal: c.goal },
      ]
      break
    }
  }
  l.revision++
}
