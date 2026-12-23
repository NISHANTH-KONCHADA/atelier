import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { createCloudApp } from '../server/cloud/app.ts'
import { createCipher, generateCipherKey } from '../server/cloud/cipher.ts'
import { memoryDatabase } from './sqlite.ts'

const ORIGIN = 'https://atelier.test'

async function setup(t: TestContext) {
  const app = createCloudApp({
    db: memoryDatabase(),
    cipher: await createCipher(generateCipherKey()),
    compile: async () => ({ ok: true, pages: 1, output: '', pdf: null }),
    providers: [],
    starterTex: 'starter',
  })
  const call = (path: string, body?: unknown, init: { method?: string; cookie?: string; origin?: string } = {}) =>
    app(
      new Request(`${ORIGIN}${path}`, {
        method: init.method ?? (body === undefined ? 'GET' : 'POST'),
        headers: {
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(init.cookie ? { cookie: init.cookie } : {}),
          ...(init.origin ? { origin: init.origin } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    )
  const cookieFrom = (response: Response, name: string) => response.headers.getSetCookie().find((cookie) => cookie.startsWith(`${name}=`))?.split(';')[0] ?? ''
  return { call, cookieFrom }
}

test('signing up with email and password creates the account and signs in', async (t) => {
  const { call, cookieFrom } = await setup(t)
  const response = await call('/auth/password/signup', { email: ' Alice@Example.com ', name: 'Alice', password: 'correct horse' })
  assert.equal(response.status, 200)
  const session = cookieFrom(response, 'atelier_session')
  assert.match(session, /^atelier_session=[0-9a-f]{64}/)
  const info = await (await call('/api/info', undefined, { cookie: session })).json()
  assert.deepEqual(info.user, { name: 'Alice' })
  assert.equal((await (await call('/api/resumes', undefined, { cookie: session })).json()).length, 1)
})

test('signing up twice with the same email is refused', async (t) => {
  const { call } = await setup(t)
  const body = { email: 'alice@example.com', name: 'Alice', password: 'correct horse' }
  assert.equal((await call('/auth/password/signup', body)).status, 200)
  assert.equal((await call('/auth/password/signup', { ...body, password: 'another password' })).status, 409)
})

test('logging in needs the right password', async (t) => {
  const { call } = await setup(t)
  await call('/auth/password/signup', { email: 'alice@example.com', password: 'correct horse' })
  assert.equal((await call('/auth/password/login', { email: 'alice@example.com', password: 'wrong password' })).status, 401)
  assert.equal((await call('/auth/password/login', { email: 'nobody@example.com', password: 'correct horse' })).status, 401)
  const response = await call('/auth/password/login', { email: 'ALICE@example.com', password: 'correct horse' })
  assert.equal(response.status, 200)
})

test('bad emails and short passwords are refused', async (t) => {
  const { call } = await setup(t)
  assert.equal((await call('/auth/password/signup', { email: 'not-an-email', password: 'correct horse' })).status, 400)
  assert.equal((await call('/auth/password/signup', { email: 'a@example.com', password: 'short' })).status, 400)
  assert.equal((await call('/auth/password/signup', { email: 'a@example.com' })).status, 400)
})

test('repeated wrong passwords lock the attempt for a while', async (t) => {
  const { call } = await setup(t)
  await call('/auth/password/signup', { email: 'alice@example.com', password: 'correct horse' })
  for (let attempt = 0; attempt < 8; attempt++) {
    assert.equal((await call('/auth/password/login', { email: 'alice@example.com', password: 'wrong password' })).status, 401)
  }
  assert.equal((await call('/auth/password/login', { email: 'alice@example.com', password: 'correct horse' })).status, 429)
})

test('password sign-up is refused from other sites', async (t) => {
  const { call } = await setup(t)
  const response = await call('/auth/password/signup', { email: 'a@example.com', password: 'correct horse' }, { origin: 'https://evil.example' })
  assert.equal(response.status, 403)
})
