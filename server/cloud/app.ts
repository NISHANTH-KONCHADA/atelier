import { createApp } from '../core/app.ts'
import { errorMessage, HttpError } from '../core/errors.ts'
import type { Platform, User } from '../core/platform.ts'
import { deleteAccount, endSession, exportAccount, findAgent, findShared, sessionUser, signIn, startSession } from './accounts.ts'
import type { Cipher } from './cipher.ts'
import type { Database } from './database.ts'
import { authorizeUrl, identify, type Provider } from './oauth.ts'
import { attemptKey, checkPassword, clearFailures, createReset, normalizeEmail, passwordAccount, passwordLocked, passwordUser, recordFailure, resetPassword, signUpPassword } from './passwords.ts'
import { createCloudStore } from './store.ts'

export interface CloudConfig {
  db: Database
  cipher: Cipher
  compile: Platform['compile']
  providers: Provider[]
  starterTex: string
  sendResetEmail?: (to: string, link: string) => Promise<void>
}

const SESSION_COOKIE = 'atelier_session'
const STATE_COOKIE = 'atelier_oauth_state'
const SESSION_SECONDS = 30 * 86_400
const STATE_SECONDS = 600

const json = (status: number, body: unknown, headers: HeadersInit = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } })

function readCookie(request: Request, name: string): string | null {
  const pair = (request.headers.get('cookie') ?? '').split(';').map((part) => part.trim().split('=')).find(([key]) => key === name)
  return pair?.[1] || null
}

function setCookie(url: URL, name: string, value: string, seconds: number): string {
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${url.protocol === 'https:' ? '; Secure' : ''}`
}

function redirect(location: string, cookies: string[]): Response {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' })
  for (const cookie of cookies) headers.append('Set-Cookie', cookie)
  return new Response(null, { status: 302, headers })
}

export function createCloudApp({ db, cipher, compile, providers, starterTex, sendResetEmail }: CloudConfig): (request: Request) => Promise<Response> {
  const storeFor = (user: User) => createCloudStore(db, cipher, user)
  const currentUser = async (request: Request): Promise<User | null> => {
    const secret = readCookie(request, SESSION_COOKIE)
    return secret ? sessionUser(db, secret) : null
  }
  const app = createApp({ accounts: true, engine: 'Tectonic', starterTex, userFor: currentUser, storeFor, findToken: (hash) => findAgent(db, hash), findShare: (token) => findShared(db, token), compile })

  async function auth(request: Request, url: URL): Promise<Response> {
    const [, , providerId, step] = url.pathname.split('/')
    if (providerId === 'providers') return json(200, providers.map((provider) => provider.id))
    if (providerId === 'logout' && request.method === 'POST') {
      const secret = readCookie(request, SESSION_COOKIE)
      if (secret) await endSession(db, secret)
      return json(200, { ok: true }, { 'Set-Cookie': setCookie(url, SESSION_COOKIE, '', 0) })
    }
    if (providerId === 'password' && request.method === 'POST') return await passwordAuth(request, url, step)
    const provider = providers.find((candidate) => candidate.id === providerId)
    if (!provider || request.method !== 'GET') throw new HttpError(404, 'Not found')
    const callback = `${url.origin}/auth/${provider.id}/callback`
    if (step === undefined) {
      const state = crypto.randomUUID()
      return redirect(authorizeUrl(provider, callback, state), [setCookie(url, STATE_COOKIE, state, STATE_SECONDS)])
    }
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state')
    const forgetState = setCookie(url, STATE_COOKIE, '', 0)
    if (step !== 'callback' || !code || !state || state !== readCookie(request, STATE_COOKIE)) return redirect('/login?failed=1', [forgetState])
    const identity = await identify(provider, code, callback).catch(() => null)
    if (!identity) return redirect('/login?failed=1', [forgetState])
    const user = await signIn(db, provider.id, identity.subject, identity.name, starterTex)
    return redirect('/app', [forgetState, setCookie(url, SESSION_COOKIE, await startSession(db, user.id), SESSION_SECONDS)])
  }

  async function passwordAuth(request: Request, url: URL, step: string | undefined): Promise<Response> {
    let body: { email?: unknown; name?: unknown; password?: unknown; token?: unknown }
    try {
      body = await request.json()
    } catch {
      throw new HttpError(400, 'That request could not be read')
    }
    const openSession = async (userId: string) => json(200, { ok: true }, { 'Set-Cookie': setCookie(url, SESSION_COOKIE, await startSession(db, userId), SESSION_SECONDS) })
    if (step === 'signup') {
      const email = normalizeEmail(body?.email)
      const name = typeof body?.name === 'string' ? body.name : ''
      const user = await signUpPassword(db, email, name, checkPassword(body?.password), starterTex)
      return openSession(user.id)
    }
    if (step === 'login') {
      const email = normalizeEmail(body?.email)
      const key = await attemptKey(request.headers.get('cf-connecting-ip') ?? 'local', email)
      if (await passwordLocked(db, key)) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.')
      const password = typeof body?.password === 'string' ? body.password : ''
      const user = await passwordUser(db, email, password)
      if (!user) {
        await recordFailure(db, key)
        throw new HttpError(401, 'Wrong email or password')
      }
      await clearFailures(db, key)
      return openSession(user.id)
    }
    if (step === 'forgot') {
      const key = await attemptKey(request.headers.get('cf-connecting-ip') ?? 'local', 'password-reset')
      if (await passwordLocked(db, key)) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.')
      await recordFailure(db, key)
      let email = ''
      try {
        email = normalizeEmail(body?.email)
      } catch {}
      if (email && sendResetEmail) {
        const account = await passwordAccount(db, email)
        if (account) {
          const link = `${url.origin}/login?reset=${await createReset(db, account.id)}`
          await sendResetEmail(email, link).then(
            () => clearFailures(db, key),
            (error) => console.error('The password reset email could not be sent', error),
          )
        }
      }
      return json(200, { ok: true })
    }
    if (step === 'reset') {
      const token = typeof body?.token === 'string' ? body.token : ''
      const user = await resetPassword(db, token, checkPassword(body?.password))
      if (!user) throw new HttpError(400, 'That reset link is invalid or has expired. Request a new one.')
      return openSession(user.id)
    }
    throw new HttpError(404, 'Not found')
  }

  async function account(request: Request, url: URL): Promise<Response> {
    const user = await currentUser(request)
    if (!user) throw new HttpError(401, 'Sign in to continue')
    if (request.method === 'GET' && url.pathname === '/api/account/export') {
      return json(200, await exportAccount(storeFor(user)), { 'Content-Disposition': 'attachment; filename="atelier-export.json"' })
    }
    if (request.method === 'DELETE' && url.pathname === '/api/account') {
      await deleteAccount(db, user.id)
      return json(200, { ok: true }, { 'Set-Cookie': setCookie(url, SESSION_COOKIE, '', 0) })
    }
    throw new HttpError(404, 'Not found')
  }

  return async (request) => {
    const url = new URL(request.url)
    const origin = request.headers.get('origin')
    try {
      if (request.method !== 'GET' && origin && origin !== url.origin) throw new HttpError(403, 'Forbidden')
      if (url.pathname.startsWith('/auth/')) return await auth(request, url)
      if (url.pathname.startsWith('/api/account')) return await account(request, url)
      return await app(request)
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500
      if (status === 500) console.error(error)
      return json(status, { error: status === 500 ? 'Unexpected error' : errorMessage(error) })
    }
  }
}
