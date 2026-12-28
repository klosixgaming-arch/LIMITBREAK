import { fields } from './fields.ts'
import { Wllama } from '@wllama/wllama/esm/index.js'
import wasmUrl from '@wllama/wllama/esm/single-thread/wllama.wasm?url'
import { readModel } from './source.ts'
import { instructions, parseDraft, type RequestData } from './prompts.ts'
let model: Wllama | undefined
let timer: ReturnType<typeof setTimeout> | undefined
export async function unload() {
  clearTimeout(timer)
  const previous = model
  model = undefined
  if (previous) await previous.exit().catch(() => {})
}
const quiet = () => {}
export async function generate(
  body: RequestData,
  signal: AbortSignal,
  status: (text: string) => void,
) {
  clearTimeout(timer)
  const plan = !!body.goal
  try {
    if (!model) {
      status('Loading AI into memory…')
      const file = await readModel()
      model = new Wllama(
        { 'single-thread/wllama.wasm': wasmUrl },
        {
          suppressNativeLog: true,
          logger: { log: quiet, warn: quiet, debug: quiet, error: quiet },
        },
      )
      await model.loadModel([file], { n_ctx: 2048, n_batch: 128, n_threads: 1, seed: 42 })
    }
    signal.throwIfAborted()
    const prompt = instructions(body)
    status('Reading your request…')
    const text = JSON.stringify(await fields(model, prompt, plan, signal, status))
    signal.throwIfAborted()
    return parseDraft(text, plan)
  } catch (e) {
    if (!model?.isModelLoaded()) await unload()
    throw e
  } finally {
    timer = setTimeout(() => void unload(), 60000)
  }
}
