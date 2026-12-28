import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { relative, join } from 'node:path'

const dir = process.argv[2] || 'dist'
const files = readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile() && d.name !== 'sw.js')
  .map((d) => '/' + relative(dir, join(d.parentPath, d.name)).replaceAll('\\', '/'))
  // APK delivery, HTTP header rules and Android link verification are outside the game shell.
  .filter(
    (path) =>
      !path.startsWith('/android/') && !path.startsWith('/.well-known/') && path !== '/_headers',
  )
  .sort()
const template = readFileSync(new URL('./offline-worker.js', import.meta.url), 'utf8')
const hash = createHash('sha256').update(template)
for (const f of files) hash.update(f).update(readFileSync(dir + f))
const assets = files.filter((f) => f !== '/index.html')
const entry = assets.find((f) => /^\/assets\/index-[\w-]+\.js$/.test(f))
if (!entry || !readFileSync(dir + '/index.html', 'utf8').includes(entry))
  throw Error('Missing LIMITBREAK entry script')
writeFileSync(
  join(dir, 'sw.js'),
  'const version = "limitbreak-' +
    hash.digest('hex').slice(0, 16) +
    '"\n' +
    'const entry = ' +
    JSON.stringify(entry) +
    '\n' +
    'const assets = ' +
    JSON.stringify(assets) +
    '\n' +
    template,
)
