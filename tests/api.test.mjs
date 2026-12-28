import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { plannerMiddleware } from '../server/planner.mjs'
async function serve(t, handler, available = true) {
  const middleware = plannerMiddleware(handler, () => available)
  const server = createServer((req, res) => middleware(req, res, () => res.end()))
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  t.after(() => server.close())
  const origin = 'http://127.0.0.1:' + server.address().port
  const url = origin + '/api/quest-builder'
  const post = (patch = {}, headers = {}) =>
    fetch(url, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', ...headers },
      body: JSON.stringify({
        goal: 'Make a demo',
        answers: 'Small game',
        previous: '',
        revision: '',
        consent: true,
        ...patch,
      }),
    })
  return { url, post }
}
test('local endpoint rejects foreign origin, excessive input and no consent before inference', async (t) => {
  const { post } = await serve(t, () => assert.fail('Should not invoke model'))
  assert.equal((await post({}, { origin: 'https://example.com' })).status, 403)
  assert.equal((await post({ consent: false })).status, 400)
  assert.equal((await post({ goal: 'a'.repeat(601) })).status, 400)
  assert.equal((await post({ answers: 'a'.repeat(18000) })).status, 413)
})
test('model response cannot set rewards, private context is excluded, bounded use', async (t) => {
  let prompt
  const { post } = await serve(t, async (x) => {
    prompt = x
    return {
      title: 'First',
      xp: 700,
      commands: ['award'],
      milestones: [{ title: 'Start', xp: 200, coins: 10 }],
    }
  })
  const reply = await post({ privateNotes: 'very private', avatar: 'very private' })
  assert.equal(reply.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await reply.json(), { title: 'First', milestones: [{ title: 'Start' }] })
  assert.ok(!prompt.includes('very private'))
  for (let i = 1; i < 20; i++) assert.equal((await post()).status, 200)
  assert.equal((await post()).status, 429)
})
test('absence and model failures are safe and explicit', async (t) => {
  const offline = await serve(t, () => {}, false)
  assert.equal((await offline.post()).status, 503)
  const { post } = await serve(t, () => {
    throw Error('internal error with private text')
  })
  const response = await post()
  assert.equal(response.status, 502)
  assert.ok(!(await response.text()).includes('private text'))
})
test('quiz restricts input and output to approved passage and reviewed fields', async (t) => {
  let calls = 0
  const { url } = await serve(t, async (input, signal, quiz) => {
    calls++
    assert(quiz)
    assert.equal(input, 'Passage: ' + passage)
    return {
      cards: [
        { front: 'Why?', back: 'Because.', xp: 500 },
        { front: 'Who?', back: 'Jane.' },
      ],
    }
  })
  const passage = 'The city library opens its doors on Monday morning to welcome new readers.'
  const post = (patch = {}) =>
    fetch(url.replace('quest-builder', 'study-quiz'), {
      method: 'POST',
      headers: { origin: new URL(url).origin, 'content-type': 'application/json' },
      body: JSON.stringify({ consent: true, passage, ...patch }),
    })
  assert.equal((await post({ consent: false })).status, 400)
  assert.equal((await post({ passage: 'Too short' })).status, 400)
  assert.equal((await post({ passage: 'x'.repeat(2401) })).status, 400)
  const res = await post()
  assert.equal(res.status, 200)
  const data = await res.json()
  assert.equal(data.cards.length, 2)
  assert.equal(data.cards[0].xp, undefined)
  assert.equal(calls, 1)
})

test('life drafts reject unsupported modes, excessive context, external origins and missing consent', async (t) => {
  const { url } = await serve(t, () => assert.fail('unapproved model call'))
  const endpoint = new URL('/api/life-draft', url)
  const request = async (patch, origin = endpoint.origin) =>
    fetch(endpoint, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'family', passage: 'Indoor ideas', consent: true, ...patch }),
    })
  assert.equal((await request({ consent: false })).status, 400)
  assert.equal((await request({ mode: 'award' })).status, 400)
  assert.equal((await request({ passage: 'x'.repeat(2401) })).status, 400)
  assert.equal((await request({}, 'https://example.com')).status, 403)
})
test('the four life assistants only receive approved context and can only return draft text', async (t) => {
  const seen = []
  const cards = [
    { front: 'First', back: 'One' },
    { front: 'Second', back: 'Two' },
  ]
  const { url } = await serve(t, async (input, signal, mode) => {
    seen.push([mode, input])
    return { xp: 45, commands: ['reward'], cards: cards.map((x) => ({ ...x, coins: 500 })) }
  })
  const endpoint = new URL('/api/life-draft', url)
  const modes = ['reflect', 'review', 'fitness', 'family']
  for (const mode of modes) {
    const answer = await fetch(endpoint, {
      method: 'POST',
      headers: { origin: endpoint.origin, 'content-type': 'application/json' },
      body: JSON.stringify({
        mode,
        passage: 'Approved text',
        consent: true,
        journal: 'never forward',
        photo: 'never forward',
        latitude: 10,
      }),
    })
    assert.equal(answer.status, 200)
    assert.deepEqual(await answer.json(), { cards })
  }
  assert.deepEqual(
    seen,
    modes.map((m) => [m, 'Passage: Approved text']),
  )
})
