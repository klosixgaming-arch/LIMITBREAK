import type { Wllama } from '@wllama/wllama/esm/index.js'
// The app supplies the structure. Only sample the user-editable text and hour estimate.
export async function fields(
  model: Wllama,
  prompt: string,
  plan: boolean,
  signal: AbortSignal,
  status: (s: string) => void,
) {
  const initial = await model.tokenize(prompt)
  if (initial.length > 1500) throw Error('Shorten your input to fit the on-device model.')
  const config = { temp: 0.32, top_k: 32, top_p: 0.9, penalty_repeat: 1.09 }
  await model.kvClear()
  await model.samplingInit(config)
  async function feed(tokens: number[]) {
    signal.throwIfAborted()
    await model.samplingAccept(tokens)
    await model.decode(tokens, { abortSignal: signal })
  }
  const insert = async (s: string) => feed(await model.tokenize(s, false))
  await feed(initial)
  const decoder = new TextDecoder()
  async function field(prefix: string, max = 15) {
    await insert(prefix)
    const tokens: number[] = []
    for (let i = 0; i < max; i++) {
      signal.throwIfAborted()
      const { token, piece } = await model.samplingSample()
      const str = decoder.decode(piece)
      if (model.isTokenEOG(token)) break
      if (/["\r\n]/.test(str)) {
        const rest = str.split(/["\r\n]/)[0]
        if (rest.trim()) {
          const end = await model.tokenize(rest, false)
          tokens.push(...end)
          await feed(end)
        }
        break
      }
      tokens.push(token)
      await feed([token])
    }
    return (await model.detokenize(tokens, true)).replace(/[\\,;:\s]+$/g, '').trim()
  }
  if (plan) {
    const result: unknown[] = [await field('{"project":"', 12)]
    for (let i = 0; i < 3; i++) {
      status('Planning milestone ' + (i + 1) + ' of 3…')
      const name = await field(i === 0 ? '","milestones":[{"name":"' : ',{"name":"', 12)
      const a = await field('","firstAction":"')
      const b = await field('","secondAction":"')
      await insert('","hours":')
      await model.samplingInit({ ...config, grammar: 'root ::= [1-8]' })
      const h = Number(decoder.decode((await model.samplingSample()).piece))
      result.push([name, a, b, h])
      await model.samplingInit(config)
      if (i < 2) await insert(String(h) + '}')
    }
    return result
  }
  const cards = []
  for (let i = 0; i < 2; i++) {
    status('Writing suggestion ' + (i + 1) + ' of 2…')
    const front = await field(i === 0 ? '[{"heading":"' : '"},{"heading":"', 21)
    const back = await field('","answer":"', 40)
    cards.push([front, back])
  }
  return cards
}
