// Generate a revisioned precache from Vite's complete static output, including lazy imports.
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'

const files = (await readdir('dist', { recursive: true, withFileTypes: true }))
  .filter(file => file.isFile() && file.name !== 'sw.js')
  .map(file => (file.parentPath + '/' + file.name).replaceAll('\\', '/').slice('dist/'.length))
  .sort()
const source = await readFile('scripts/worker.js', 'utf8')
const hash = createHash('sha256').update(source)
for (const file of files) hash.update(file).update(await readFile('dist/' + file))
const revision = hash.digest('hex').slice(0, 16)
await writeFile('dist/sw.js', 'const assets = ' + JSON.stringify(files) +
  '\nconst revision = "' + revision + '"\n' + source)
