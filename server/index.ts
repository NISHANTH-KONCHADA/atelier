import fs from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import type { ViteDevServer } from 'vite'
import type { AppInfo, Knowledge, TailorEvent } from '../shared/types.ts'
import { chat, listModels } from './ai.ts'
import { compile, detectEngine } from './latex.ts'
import { handleMcp } from './mcp.ts'
import { createToken, listTokens, loadAi, publicSettings, revokeToken, saveAi, type AiConfig } from './settings.ts'
import {
  duplicateResume,
  ensureMaster,
  getResume,
  HttpError,
  listPending,
  listResumes,
  MASTER_ID,
  readKnowledge,
  removePending,
  removeResume,
  renameFolder,
  resolveFolder,
  resumeDir,
  ROOT,
  updateResume,
  writeKnowledge,
} from './store.ts'
import { tailor } from './tailor.ts'

type Req = http.IncomingMessage
type Res = http.ServerResponse
type Body = Record<string, unknown>

const DEV = process.argv.includes('--dev')
const PORT = Number(process.env.PORT) || 4747
const HOST = '127.0.0.1'
const DIST = path.join(ROOT, 'dist')
const MCP_URL = `http://localhost:${PORT}/mcp`
const MAX_BODY_BYTES = 2_000_000
const MODEL_TEST_TIMEOUT_MS = 25_000
const LOOPBACK_HOST = /^(localhost|127\.0\.0\.1)(:\d+)?$/
const LOOPBACK_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/
const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.map': 'application/json',
  '.woff2': 'font/woff2',
}

let vite: ViteDevServer | null = null

const text = (value: unknown): string => (typeof value === 'string' ? value : '')

const optionalText = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined)

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : 'Unexpected error')

function json(res: Res, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}

function fail(res: Res, error: unknown): void {
  const missing = (error as NodeJS.ErrnoException | null)?.code === 'ENOENT'
  const status = error instanceof HttpError ? error.status : missing ? 404 : 500
  if (status === 500) console.error(error)
  if (res.headersSent) return void res.end()
  json(res, status, { error: missing ? 'Not found' : errorMessage(error) })
}

function isTrusted(req: Req): boolean {
  const origin = req.headers.origin
  return LOOPBACK_HOST.test(req.headers.host ?? '') && (!origin || LOOPBACK_ORIGIN.test(origin))
}

async function readBody(req: Req): Promise<Body> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'Request is too large')
    chunks.push(chunk)
  }
  if (size === 0) return {}
  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Body
  } catch {}
  throw new HttpError(400, 'Invalid JSON body')
}

async function settingsFrom(body: Body): Promise<AiConfig> {
  const saved = await loadAi()
  const baseUrl = text(body.baseUrl).trim() || saved.baseUrl
  if (!/^https?:\/\/\S+$/.test(baseUrl)) throw new HttpError(400, 'The base URL must start with http:// or https://')
  return {
    baseUrl,
    model: text(body.model).trim(),
    apiKey: text(body.apiKey).trim() || (baseUrl === saved.baseUrl ? saved.apiKey : ''),
  }
}

async function sendPdf(res: Res, id: string, download: boolean): Promise<void> {
  const [pdf, { name }] = await Promise.all([fs.readFile(path.join(resumeDir(id), 'resume.pdf')), getResume(id)])
  const filename = `${name.replace(/[^\w .()-]+/g, ' ').trim() || 'resume'}.pdf`
  res.writeHead(200, {
    'Content-Type': 'application/pdf',
    'Content-Length': pdf.length,
    'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${filename}"`,
    'Cache-Control': 'no-store',
  })
  res.end(pdf)
}

async function streamTailor(req: Req, res: Res): Promise<void> {
  const body = await readBody(req)
  const abort = new AbortController()
  res.on('close', () => abort.abort())
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' })
  const emit = (event: TailorEvent) => void res.write(JSON.stringify(event) + '\n')
  try {
    await tailor(
      {
        sourceId: text(body.sourceId) || MASTER_ID,
        jobDescription: text(body.jobDescription),
        company: text(body.company),
        role: text(body.role),
        folder: text(body.folder),
        instructions: text(body.instructions),
      },
      emit,
      abort.signal,
    )
  } catch (error) {
    if (!abort.signal.aborted) emit({ type: 'error', message: errorMessage(error) })
  }
  res.end()
}

async function api(req: Req, res: Res, pathname: string, query: URLSearchParams): Promise<void> {
  const resume = /^\/api\/resumes\/([^/]+)(\/[a-z]+)?$/.exec(pathname)
  if (resume) {
    const id = resume[1]
    switch (`${req.method} ${resume[2] ?? '/'}`) {
      case 'GET /':
        return json(res, 200, await getResume(id))
      case 'PUT /': {
        const body = await readBody(req)
        const folder = typeof body.folder === 'string' ? await resolveFolder(body.folder) : undefined
        return json(res, 200, await updateResume(id, { tex: optionalText(body.tex), name: optionalText(body.name), folder }))
      }
      case 'DELETE /':
        await removeResume(id)
        return json(res, 200, { ok: true })
      case 'POST /duplicate':
        return json(res, 201, await duplicateResume(id))
      case 'POST /compile':
        return json(res, 200, await compile(id))
      case 'GET /pdf':
        return sendPdf(res, id, query.has('download'))
    }
  }

  for (const [prefix, remove] of [
    ['/api/tokens/', revokeToken],
    ['/api/knowledge/pending/', removePending],
  ] as const) {
    if (req.method === 'DELETE' && pathname.startsWith(prefix)) {
      await remove(pathname.slice(prefix.length))
      return json(res, 200, { ok: true })
    }
  }

  switch (`${req.method} ${pathname}`) {
    case 'GET /api/info': {
      const [ai, pending] = await Promise.all([loadAi(), listPending()])
      const info: AppInfo = { engine, ai: publicSettings(ai), mcpUrl: MCP_URL, pendingKnowledge: pending.length, accounts: false }
      return json(res, 200, info)
    }
    case 'GET /api/resumes':
      return json(res, 200, await listResumes())
    case 'POST /api/models':
      return json(res, 200, { models: await listModels(await settingsFrom(await readBody(req))) })
    case 'PUT /api/settings': {
      const settings = await settingsFrom(await readBody(req))
      await saveAi(settings)
      const started = Date.now()
      const error = settings.model
        ? await chat(settings, [{ role: 'user', content: 'Reply with the single word: ok' }], undefined, MODEL_TEST_TIMEOUT_MS).then(() => null, errorMessage)
        : 'Choose a model.'
      return json(res, 200, { ai: publicSettings(settings), error, seconds: (Date.now() - started) / 1000 })
    }
    case 'GET /api/knowledge': {
      const [stored, pending] = await Promise.all([readKnowledge(), listPending()])
      const knowledge: Knowledge = { text: stored, pending }
      return json(res, 200, knowledge)
    }
    case 'GET /api/tokens':
      return json(res, 200, await listTokens())
    case 'POST /api/tokens':
      return json(res, 201, await createToken(text((await readBody(req)).name)))
    case 'PUT /api/knowledge': {
      const knowledge = optionalText((await readBody(req)).text)
      if (knowledge === undefined) throw new HttpError(400, 'Missing text')
      await writeKnowledge(knowledge)
      return json(res, 200, { ok: true })
    }
    case 'POST /api/folders/rename': {
      const body = await readBody(req)
      await renameFolder(text(body.from), text(body.to))
      return json(res, 200, await listResumes())
    }
    case 'POST /api/tailor':
      return streamTailor(req, res)
  }
  throw new HttpError(404, 'Not found')
}

async function serveStatic(res: Res, pathname: string): Promise<void> {
  const requested = path.join(DIST, decodeURIComponent(pathname))
  const isAsset = requested.startsWith(DIST + path.sep) && (await fs.stat(requested).then((stat) => stat.isFile(), () => false))
  const target = isAsset ? requested : path.join(DIST, 'index.html')
  const body = await fs.readFile(target).catch(() => null)
  if (!body) throw new HttpError(503, 'The app is not built yet. Run "npm start".')
  res.writeHead(200, {
    'Content-Type': CONTENT_TYPES[path.extname(target)] ?? 'application/octet-stream',
    'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  res.end(body)
}

async function handle(req: Req, res: Res): Promise<void> {
  if (!isTrusted(req)) throw new HttpError(403, 'Forbidden')
  const url = new URL(req.url ?? '/', `http://${HOST}`)
  if (url.pathname === '/mcp') return handleMcp(req, res)
  if (url.pathname.startsWith('/api/')) return api(req, res, url.pathname, url.searchParams)
  if (vite) return void vite.middlewares(req, res, () => fail(res, new HttpError(404, 'Not found')))
  return serveStatic(res, url.pathname)
}

await ensureMaster()
const engine = await detectEngine()
const server = http.createServer((req, res) => {
  handle(req, res).catch((error) => fail(res, error))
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
  if (!engine) console.log('Tectonic was not found, so PDFs cannot be compiled. Install it with: scoop install tectonic')
})
