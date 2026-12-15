import fs from 'node:fs/promises'
import path from 'node:path'
import { compileTex } from '../server/node/tectonic.ts'

const dir = path.join(import.meta.dirname, 'warmup')
const FIRST_DOWNLOAD_TIMEOUT_MS = 30 * 60_000

for (const name of (await fs.readdir(dir)).filter((file) => file.endsWith('.tex'))) {
  const { ok, pages, output } = await compileTex(await fs.readFile(path.join(dir, name), 'utf8'), FIRST_DOWNLOAD_TIMEOUT_MS)
  if (!ok) {
    console.error(output)
    throw new Error(`${name} did not compile`)
  }
  console.log(`${name}: ${pages} page(s)`)
}
