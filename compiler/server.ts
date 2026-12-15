import http from 'node:http'
import { errorMessage, HttpError } from '../server/core/errors.ts'
import { isSigned } from '../server/core/signing.ts'
import { compileTex } from '../server/node/tectonic.ts'

const PORT = Number(process.env.PORT) || 8080
const HOST = process.env.HOST ?? '0.0.0.0'
const PUBLIC_KEY = process.env.COMPILER_PUBLIC_KEY ?? ''
const MAX_BODY_BYTES = 1_000_000
const MAX_WAITING = 4
const COMPILE_TIMEOUT_MS = 120_000

let waiting = 0
let last: Promise<unknown> = Promise.resolve()

function queued<T>(task: () => Promise<T>): Promise<T> {
  if (waiting >= MAX_WAITING) throw new HttpError(503, 'The PDF engine is busy')
  waiting++
  const run = last.then(task, task).finally(() => waiting--)
  last = run.catch(() => {})
  return run
}

async function readBody(req: http.IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size <= MAX_BODY_BYTES) chunks.push(chunk)
  }
  if (size > MAX_BODY_BYTES) throw new HttpError(413, 'Document is too large')
  return Buffer.concat(chunks).toString('utf8')
}

async function compile(req: http.IncomingMessage): Promise<unknown> {
  const body = await readBody(req)
  const signature = { timestamp: String(req.headers['x-atelier-timestamp'] ?? ''), signature: String(req.headers['x-atelier-signature'] ?? '') }
  if (!(await isSigned(PUBLIC_KEY, signature, body))) throw new HttpError(401, 'Unsigned request')
  const { tex } = JSON.parse(body) as { tex?: unknown }
  if (typeof tex !== 'string') throw new HttpError(400, 'Missing tex')
  const { pdf, ...result } = await queued(() => compileTex(tex, COMPILE_TIMEOUT_MS))
  return { ...result, pdf: pdf ? Buffer.from(pdf).toString('base64') : null }
}

function send(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}

http
  .createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/health') return send(res, 200, { ok: true })
    if (req.method !== 'POST' || req.url !== '/compile') return send(res, 404, { error: 'Not found' })
    compile(req).then(
      (result) => send(res, 200, result),
      (error) => send(res, error instanceof HttpError ? error.status : 500, { error: errorMessage(error) }),
    )
  })
  .listen(PORT, HOST, () => console.log(`Atelier compiler is listening on ${HOST}:${PORT}${PUBLIC_KEY ? '' : ' (no COMPILER_PUBLIC_KEY set: every request will be refused)'}`))
