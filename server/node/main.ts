import fs from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import type { ViteDevServer } from 'vite'
import { createApp } from '../core/app.ts'
import type { Platform, Store, User } from '../core/platform.ts'
import {
  addPending,
  createResume,
  ensureMaster,
  findShare,
  getPdf,
  getResume,
  listPending,
  listResumes,
  putPdf,
  readKnowledge,
  removePending,
  removeResume,
  ROOT,
  setShare,
  updateResume,
  writeKnowledge,
} from './files.ts'
import { addToken, findToken, listTokens, loadAi, removeToken, saveAi } from './settings.ts'
import { compileTex, detectEngine } from './tectonic.ts'

type Req = http.IncomingMessage
type Res = http.ServerResponse

const DEV = process.argv.includes('--dev')
const PORT = Number(process.env.PORT) || 4747
const HOST = '127.0.0.1'
const DIST = path.join(ROOT, 'dist')
const MAX_BODY_BYTES = 2_000_000
const LOOPBACK_HOST = /^(localhost|127\.0\.0\.1)(:\d+)?$/
const LOOPBACK_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/
const LOCAL_USER: User = { id: 'local', name: 'You' }
const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.map': 'application/json',
  '.woff2': 'font/woff2',
}

const store: Store = {
  listResumes,
  getResume,
  createResume,
  updateResume,
  removeResume,
  getPdf,
  putPdf,
  setShare,
  readKnowledge,
  writeKnowledge,
  listPending,
  addPending,
  removePending,
  loadAi,
  saveAi,
  listTokens,
  addToken,
  removeToken,
}

let vite: ViteDevServer | null = null

const refusal = (status: number, error: string): Response => Response.json({ error }, { status })

function isTrusted(req: Req): boolean {
  const origin = req.headers.origin
  return LOOPBACK_HOST.test(req.headers.host ?? '') && (!origin || LOOPBACK_ORIGIN.test(origin))
}

async function toRequest(req: Req): Promise<Request | null> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size <= MAX_BODY_BYTES) chunks.push(chunk)
  }
  if (size > MAX_BODY_BYTES) return null
  const headers = new Headers()
  for (const [name, value] of Object.entries(req.headers)) {
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value)
  }
  return new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers, body: size > 0 ? Buffer.concat(chunks) : undefined })
}

async function send(res: Res, response: Response): Promise<void> {
  res.writeHead(response.status, Object.fromEntries(response.headers))
  if (!response.body) return void res.end()
  const reader = response.body.getReader()
  res.on('close', () => void reader.cancel().catch(() => {}))
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    res.write(value)
  }
  res.end()
}

async function serveStatic(res: Res, pathname: string): Promise<void> {
  const requested = path.join(DIST, decodeURIComponent(pathname))
  const isAsset = requested.startsWith(DIST + path.sep) && (await fs.stat(requested).then((stat) => stat.isFile(), () => false))
  const target = isAsset ? requested : path.join(DIST, 'index.html')
  const body = await fs.readFile(target).catch(() => null)
  if (!body) return send(res, refusal(503, 'The app is not built yet. Run "npm start".'))
  res.writeHead(200, {
    'Content-Type': CONTENT_TYPES[path.extname(target)] ?? 'application/octet-stream',
    'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  res.end(body)
}

await ensureMaster()
const engine = await detectEngine()
const starterTex = await fs.readFile(path.join(ROOT, 'templates', 'master.tex'), 'utf8')
const platform: Platform = {
  accounts: false,
  engine,
  starterTex,
  userFor: async () => LOCAL_USER,
  storeFor: () => store,
  findToken: async (hash) => {
    const token = await findToken(hash)
    return token && { user: LOCAL_USER, token }
  },
  findShare: async (token) => {
    const id = await findShare(token)
    return id === null ? null : { user: LOCAL_USER, id }
  },
  compile: compileTex,
}
const app = createApp(platform)

async function handle(req: Req, res: Res): Promise<void> {
  if (!isTrusted(req)) return send(res, refusal(403, 'Forbidden'))
  const { pathname } = new URL(req.url ?? '/', `http://${HOST}`)
  if (pathname === '/mcp' || pathname.startsWith('/api/')) {
    const request = await toRequest(req)
    return send(res, request ? await app(request) : refusal(413, 'Request is too large'))
  }
  if (vite) return void vite.middlewares(req, res, () => void send(res, refusal(404, 'Not found')))
  return serveStatic(res, pathname)
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((error) => {
    console.error(error)
    if (res.headersSent) res.end()
    else void send(res, refusal(500, 'Unexpected error'))
  })
})

if (DEV) {
  const { createServer } = await import('vite')
  vite = await createServer({ root: ROOT, appType: 'spa', server: { middlewareMode: true, ws: { server } } })
}

server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(error.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Start with another one, e.g. PORT=4848 npm start` : error)
  process.exit(1)
})
server.listen(PORT, HOST, () => {
  console.log(`Atelier is running at http://localhost:${PORT}`)
  if (!engine) console.log('Tectonic was not found, so PDFs cannot be compiled. Install it and restart.')
})
