import type { AiSettings, AppInfo, Knowledge, SharedResume, TailorEvent } from '../../shared/types.ts'
import { chat, listModels } from './ai.ts'
import { errorMessage, HttpError } from './errors.ts'
import { compileResume } from './latex.ts'
import { handleMcp } from './mcp.ts'
import type { AiConfig, Platform, Store, User } from './platform.ts'
import { duplicateResume, MASTER_ID, renameFolder, resolveFolder } from './resumes.ts'
import { tailor } from './tailor.ts'
import { createToken, newSecret } from './tokens.ts'

type Body = Record<string, unknown>

const MAX_BODY_BYTES = 2_000_000
const MODEL_TEST_TIMEOUT_MS = 25_000
const MAX_NAME_LENGTH = 80
const SHARE_ROUTE = /^\/api\/share\/([\w-]{32})(\/pdf)?$/
const SHARE_GONE = 'This link does not exist or has been turned off'
const NO_AI: AiSettings = { baseUrl: '', model: '', hasKey: false }

const text = (value: unknown): string => (typeof value === 'string' ? value : '')

const optionalText = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined)

const publicAi = ({ baseUrl, model, apiKey }: AiConfig): AiSettings => ({ baseUrl, model, hasKey: apiKey !== '' })

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

function failure(error: unknown): Response {
  const status = error instanceof HttpError ? error.status : 500
  if (status === 500) console.error(error)
  return json(status, { error: errorMessage(error) })
}

async function readBody(request: Request): Promise<Body> {
  const raw = await request.text()
  if (raw.length > MAX_BODY_BYTES) throw new HttpError(413, 'Request is too large')
  if (raw === '') return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Body
  } catch {}
  throw new HttpError(400, 'Invalid JSON body')
}

async function aiFrom(store: Store, body: Body): Promise<AiConfig> {
  const saved = await store.loadAi()
  const baseUrl = text(body.baseUrl).trim() || saved.baseUrl
  if (!/^https?:\/\/\S+$/.test(baseUrl)) throw new HttpError(400, 'The base URL must start with http:// or https://')
  return {
    baseUrl,
    model: text(body.model).trim(),
    apiKey: text(body.apiKey).trim() || (baseUrl === saved.baseUrl ? saved.apiKey : ''),
  }
}

async function describe(platform: Platform, user: User | null, origin: string): Promise<AppInfo> {
  const shared = { engine: platform.engine, mcpUrl: `${origin}/mcp`, accounts: platform.accounts }
  if (!user) return { ...shared, ai: NO_AI, pendingKnowledge: 0, user: null }
  const store = platform.storeFor(user)
  const [ai, pending] = await Promise.all([store.loadAi(), store.listPending()])
  return { ...shared, ai: publicAi(ai), pendingKnowledge: pending.length, user: { name: user.name } }
}

async function pdfResponse(store: Store, id: string, download: boolean): Promise<Response> {
  const [pdf, { name }] = await Promise.all([store.getPdf(id), store.getResume(id)])
  if (!pdf) throw new HttpError(404, 'This resume has no PDF yet')
  const filename = `${name.replace(/[^\w .()-]+/g, ' ').trim() || 'resume'}.pdf`
  return new Response(pdf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${filename}"`,
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  })
}

async function sharedResponse(platform: Platform, request: Request, url: URL): Promise<Response> {
  const [, token, wantsPdf] = (request.method === 'GET' && SHARE_ROUTE.exec(url.pathname)) || []
  const found = token ? await platform.findShare(token) : null
  if (!found) throw new HttpError(404, SHARE_GONE)
  const store = platform.storeFor(found.user)
  if (wantsPdf) return pdfResponse(store, found.id, url.searchParams.has('download'))
  const shared: SharedResume = { name: (await store.getResume(found.id)).name }
  return json(200, shared)
}

function tailorResponse(platform: Platform, store: Store, request: Request, body: Body): Response {
  const cancelled = new AbortController()
  const signal = AbortSignal.any([request.signal, cancelled.signal])
  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: TailorEvent) => {
        if (!signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'))
      }
      try {
        await tailor(
          platform,
          store,
          {
            sourceId: text(body.sourceId) || MASTER_ID,
            jobDescription: text(body.jobDescription),
            company: text(body.company),
            role: text(body.role),
            folder: text(body.folder),
            instructions: text(body.instructions),
          },
          emit,
          signal,
        )
      } catch (error) {
        emit({ type: 'error', message: errorMessage(error) })
      }
      if (!signal.aborted) controller.close()
    },
    cancel() {
      cancelled.abort()
    },
  })
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' } })
}

async function resumeRoute(platform: Platform, store: Store, request: Request, id: string, action: string, query: URLSearchParams): Promise<Response | null> {
  switch (`${request.method} ${action}`) {
    case 'GET /':
      return json(200, await store.getResume(id))
    case 'PUT /': {
      const body = await readBody(request)
      const folder = typeof body.folder === 'string' && id !== MASTER_ID ? await resolveFolder(store, body.folder) : undefined
      return json(200, await store.updateResume(id, { tex: optionalText(body.tex), name: optionalText(body.name), folder }))
    }
    case 'DELETE /':
      if (id === MASTER_ID) throw new HttpError(400, 'The master resume cannot be deleted')
      await store.removeResume(id)
      return json(200, { ok: true })
    case 'POST /duplicate':
      return json(201, await duplicateResume(store, id))
    case 'POST /compile':
      return json(200, await compileResume(platform, store, id))
    case 'GET /pdf':
      return pdfResponse(store, id, query.has('download'))
    case 'POST /share': {
      const { hasPdf, shareToken } = await store.getResume(id)
      if (!hasPdf) throw new HttpError(409, 'Compile this resume first, so there is a PDF to share')
      const token = shareToken ?? newSecret()
      if (!shareToken) await store.setShare(id, token)
      return json(201, { token })
    }
    case 'DELETE /share':
      await store.setShare(id, null)
      return json(200, { ok: true })
  }
  return null
}

async function api(platform: Platform, store: Store, request: Request, url: URL): Promise<Response> {
  const { pathname } = url
  const resume = /^\/api\/resumes\/([^/]+)(\/[a-z]+)?$/.exec(pathname)
  const found = resume ? await resumeRoute(platform, store, request, resume[1], resume[2] ?? '/', url.searchParams) : null
  if (found) return found

  if (request.method === 'DELETE' && pathname.startsWith('/api/tokens/')) {
    await store.removeToken(pathname.slice('/api/tokens/'.length))
    return json(200, { ok: true })
  }
  if (request.method === 'DELETE' && pathname.startsWith('/api/knowledge/pending/')) {
    await store.removePending(pathname.slice('/api/knowledge/pending/'.length))
    return json(200, { ok: true })
  }

  switch (`${request.method} ${pathname}`) {
    case 'GET /api/resumes':
      return json(200, await store.listResumes())
    case 'POST /api/resumes': {
      const body = await readBody(request)
      const source = text(body.sourceId) ? await store.getResume(text(body.sourceId)) : null
      const created = await store.createResume({
        name: text(body.name).trim().slice(0, MAX_NAME_LENGTH) || 'Untitled resume',
        folder: await resolveFolder(store, text(body.folder)),
        sourceId: source ? source.id : null,
        tex: source ? source.tex : platform.starterTex,
        baseTex: source?.tex,
      })
      return json(201, created)
    }
    case 'POST /api/models':
      return json(200, { models: await listModels(await aiFrom(store, await readBody(request))) })
    case 'PUT /api/settings': {
      const ai = await aiFrom(store, await readBody(request))
      await store.saveAi(ai)
      const started = Date.now()
      const error = ai.model
        ? await chat(ai, [{ role: 'user', content: 'Reply with the single word: ok' }], undefined, MODEL_TEST_TIMEOUT_MS).then(() => null, errorMessage)
        : 'Choose a model.'
      return json(200, { ai: publicAi(ai), error, seconds: (Date.now() - started) / 1000 })
    }
    case 'GET /api/knowledge': {
      const [stored, pending] = await Promise.all([store.readKnowledge(), store.listPending()])
      const knowledge: Knowledge = { text: stored, pending }
      return json(200, knowledge)
    }
    case 'PUT /api/knowledge': {
      const knowledge = optionalText((await readBody(request)).text)
      if (knowledge === undefined) throw new HttpError(400, 'Missing text')
      await store.writeKnowledge(knowledge)
      return json(200, { ok: true })
    }
    case 'GET /api/tokens':
      return json(200, await store.listTokens())
    case 'POST /api/tokens':
      return json(201, await createToken(store, text((await readBody(request)).name)))
    case 'POST /api/folders/rename': {
      const body = await readBody(request)
      await renameFolder(store, text(body.from), text(body.to))
      return json(200, await store.listResumes())
    }
    case 'POST /api/tailor':
      return tailorResponse(platform, store, request, await readBody(request))
  }
  throw new HttpError(404, 'Not found')
}

export function createApp(platform: Platform): (request: Request) => Promise<Response> {
  return async (request) => {
    try {
      const url = new URL(request.url)
      if (url.pathname === '/mcp') return await handleMcp(platform, request)
      if (url.pathname.startsWith('/api/share/')) return await sharedResponse(platform, request, url)
      const user = await platform.userFor(request)
      if (url.pathname === '/api/info' && request.method === 'GET') return json(200, await describe(platform, user, url.origin))
      if (!user) throw new HttpError(401, 'Sign in to continue')
      return await api(platform, platform.storeFor(user), request, url)
    } catch (error) {
      return failure(error)
    }
  }
}
