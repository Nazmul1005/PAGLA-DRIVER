import assert from 'node:assert/strict'
import { readFile, readdir, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const config = JSON.parse(await readFile('wrangler.jsonc', 'utf8'))
const root = resolve(config.assets.directory)
let count = 0, largest = 0
async function check(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    assert(!['.git', '.wrangler', 'node_modules', 'PAGLA-DRIVER-source.zip'].includes(entry.name), 'Unexpected deployed file: ' + entry.name)
    const file = join(directory, entry.name)
    if (entry.isDirectory()) await check(file)
    else {
      const { size } = await stat(file)
      assert(size <= 25 * 1024 * 1024, 'Cloudflare static asset exceeds 25 MiB: ' + file)
      largest = Math.max(largest, size)
      count++
    }
  }
}
await check(root)
assert((await readFile(join(root, 'PAGLA-DRIVER.html'))).equals(await readFile('dist/PAGLA-DRIVER.html')), 'Deployment does not contain the current game build')
assert((await readFile(join(root, 'index.html'), 'utf8')).includes('PAGLA-DRIVER.html'))
assert((await readFile(join(root, '_headers'), 'utf8')).includes('must-revalidate'))
console.log('Cloudflare deployment verified:', count, 'files; largest', (largest / 1e6).toFixed(1), 'MB')
