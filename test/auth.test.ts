import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { createCloudApp } from '../server/cloud/app.ts'
import { createCipher, generateCipherKey } from '../server/cloud/cipher.ts'
import type { Provider } from '../server/cloud/oauth.ts'
import { memoryDatabase } from './sqlite.ts'

const ORIGIN = 'https://atelier.test'
const PROVIDER: Provider = {
  id: 'mock',
  clientId: 'client-id',
  clientSecret: 'client-secret',
  authorizeUrl: 'https://id.test/authorize',
  tokenUrl: 'https://id.test/token',
  userUrl: 'https://id.test/user',
  scope: 'profile',
}

async function setup(t: TestContext, subject = '42') {
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    if (url === PROVIDER.tokenUrl) {
      const sent = new URLSearchParams(String(init?.body))
      const valid = sent.get('code') === 'good-code' && sent.get('client_secret') === PROVIDER.clientSecret
      return Response.json(valid ? { access_token: 'access' } : { error: 'bad_verification_code' })
    }
    return Response.json({ id: subject, login: 'alice', name: 'Alice' })
  })
  const app = createCloudApp({
    db: memoryDatabase(),
    cipher: await createCipher(generateCipherKey()),
    compile: async () => ({ ok: true, pages: 1, output: '', pdf: null }),
    providers: [PROVIDER],
    starterTex: 'starter',
  })
  const call = (path: string, init: { method?: string; cookie?: string; origin?: string } = {}) =>
    app(new Request(`${ORIGIN}${path}`, { method: init.method, headers: { ...(init.cookie ? { cookie: init.cookie } : {}), ...(init.origin ? { origin: init.origin } : {}) } }))
  const cookieFrom = (response: Response, name: string) => response.headers.getSetCookie().find((cookie) => cookie.startsWith(`${name}=`))?.split(';')[0] ?? ''
  const signIn = async () => {
    const start = await call('/auth/mock')
    const state = new URL(start.headers.get('location') ?? '').searchParams.get('state')
    const done = await call(`/auth/mock/callback?code=good-code&state=${state}`, { cookie: cookieFrom(start, 'atelier_oauth_state') })
    return { start, done, session: cookieFrom(done, 'atelier_session') }
  }
  return { call, signIn }
}

test('signing in sends the user to the provider and back into their account', async (t) => {
  const { call, signIn } = await setup(t)
  assert.deepEqual(await (await call('/auth/providers')).json(), ['mock'])
  const { start, done, session } = await signIn()
  const authorize = new URL(start.headers.get('location') ?? '')
  assert.equal(authorize.origin + authorize.pathname, PROVIDER.authorizeUrl)
  assert.equal(authorize.searchParams.get('redirect_uri'), `${ORIGIN}/auth/mock/callback`)
  assert.equal(done.status, 302)
  assert.equal(done.headers.get('location'), '/app')
  assert.match(done.headers.getSetCookie().join('\n'), /atelier_session=[0-9a-f]{64}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=2592000; Secure/)
  assert.deepEqual((await (await call('/api/info', { cookie: session })).json()).user, { name: 'Alice' })
  assert.equal((await (await call('/api/resumes', { cookie: session })).json()).length, 1)
})

test('a callback with the wrong state or a rejected code does not sign anyone in', async (t) => {
  const { call } = await setup(t)
  const start = await call('/auth/mock')
  const stateCookie = start.headers.getSetCookie()[0].split(';')[0]
  const state = stateCookie.split('=')[1]
  for (const path of [`/auth/mock/callback?code=good-code&state=forged`, `/auth/mock/callback?code=bad-code&state=${state}`, '/auth/mock/callback']) {
    const response = await call(path, { cookie: stateCookie })
    assert.equal(response.headers.get('location'), '/login?failed=1')
    assert.equal(response.headers.getSetCookie().some((cookie) => cookie.startsWith('atelier_session=')), false)
  }
  assert.equal((await call('/auth/unknown')).status, 404)
})

test('signing out ends the session', async (t) => {
  const { call, signIn } = await setup(t)
  const { session } = await signIn()
  assert.equal((await call('/auth/logout', { method: 'POST', cookie: session })).status, 200)
  assert.equal((await call('/api/resumes', { cookie: session })).status, 401)
})

test('requests that change data are refused from other sites', async (t) => {
  const { call, signIn } = await setup(t)
  const { session } = await signIn()
  assert.equal((await call('/api/resumes/master/duplicate', { method: 'POST', cookie: session, origin: 'https://evil.example' })).status, 403)
  assert.equal((await call('/api/account', { method: 'DELETE', cookie: session, origin: 'https://evil.example' })).status, 403)
  assert.equal((await call('/api/resumes/master/duplicate', { method: 'POST', cookie: session, origin: ORIGIN })).status, 201)
})

test('a signed-in user can export and delete their account', async (t) => {
  const { call, signIn } = await setup(t)
  const { session } = await signIn()
  assert.equal((await call('/api/account/export')).status, 401)
  const exported = await (await call('/api/account/export', { cookie: session })).json()
  assert.deepEqual(exported.resumes.map((resume: { id: string }) => resume.id), ['master'])
  assert.equal((await call('/api/account', { method: 'DELETE', cookie: session })).status, 200)
  assert.equal((await call('/api/info', { cookie: session }).then((r) => r.json())).user, null)
})
