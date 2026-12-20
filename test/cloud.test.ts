import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deleteAccount, endSession, exportAccount, findAgent, findShared, sessionUser, signIn, startSession } from '../server/cloud/accounts.ts'
import { createCipher, generateCipherKey } from '../server/cloud/cipher.ts'
import type { Database } from '../server/cloud/database.ts'
import { createCloudStore } from '../server/cloud/store.ts'
import { createApp } from '../server/core/app.ts'
import type { Platform } from '../server/core/platform.ts'
import { createToken, hashToken } from '../server/core/tokens.ts'
import { memoryDatabase } from './sqlite.ts'

const STARTER = 'starter resume'
const PDF = new Uint8Array([37, 80, 68, 70])

async function setup() {
  const db = memoryDatabase()
  const cipher = await createCipher(generateCipherKey())
  const [alice, bob] = [await signIn(db, 'github', '1', 'Alice', STARTER), await signIn(db, 'github', '2', 'Bob', STARTER)]
  return { db, cipher, alice, bob, hers: createCloudStore(db, cipher, alice), his: createCloudStore(db, cipher, bob) }
}

function appFor(db: Database, store: (user: { id: string; name: string }) => ReturnType<typeof createCloudStore>) {
  const platform: Platform = {
    accounts: true,
    engine: 'test',
    starterTex: STARTER,
    userFor: async (request) => sessionUser(db, request.headers.get('cookie')?.replace('session=', '') ?? ''),
    storeFor: store,
    findToken: (hash) => findAgent(db, hash),
    findShare: (token) => findShared(db, token),
    compile: async () => ({ ok: true, pages: 1, output: '', pdf: PDF }),
  }
  const app = createApp(platform)
  return (path: string, cookie?: string, method = 'GET') =>
    app(new Request(`https://atelier.test${path}`, { method, headers: cookie ? { cookie: `session=${cookie}` } : {} }))
}

test('signing in creates an account with a starter resume, once', async () => {
  const { db, alice, hers } = await setup()
  assert.deepEqual((await hers.listResumes()).map((resume) => resume.id), ['master'])
  assert.equal((await hers.getResume('master')).tex, STARTER)
  await hers.updateResume('master', { tex: 'edited' })
  assert.equal((await signIn(db, 'github', '1', 'Alice again', STARTER)).id, alice.id)
  assert.equal((await hers.getResume('master')).tex, 'edited')
})

test('one user cannot see or change another user\'s resumes', async () => {
  const { hers, his } = await setup()
  const secret = await hers.createResume({ name: 'Secret', sourceId: null, tex: 'private tex' })
  await hers.putPdf(secret.id, PDF)
  assert.deepEqual((await his.listResumes()).map((resume) => resume.id), ['master'])
  await assert.rejects(his.getResume(secret.id), { status: 404 })
  await assert.rejects(his.updateResume(secret.id, { tex: 'overwritten' }), { status: 404 })
  await assert.rejects(his.removeResume(secret.id), { status: 404 })
  await his.putPdf(secret.id, new Uint8Array([1]))
  assert.equal(await his.getPdf(secret.id), null)
  assert.equal((await hers.getResume(secret.id)).tex, 'private tex')
  assert.deepEqual([...((await hers.getPdf(secret.id)) ?? [])], [...PDF])
})

test('knowledge, review entries and agent tokens stay with their owner', async () => {
  const { db, alice, hers, his } = await setup()
  await hers.writeKnowledge('alice knows')
  await hers.addPending({ id: 'p1', title: 'T', content: 'C', addedAt: new Date().toISOString(), addedBy: 'agent' })
  const { token, info } = await createToken(hers, 'Her agent')
  assert.equal(await his.readKnowledge(), '')
  assert.deepEqual(await his.listPending(), [])
  assert.deepEqual(await his.listTokens(), [])
  await his.removePending('p1')
  await his.removeToken(info.id)
  assert.equal((await hers.listPending()).length, 1)
  assert.equal((await findAgent(db, await hashToken(token)))?.user.id, alice.id)
  await hers.removeToken(info.id)
  assert.equal(await findAgent(db, await hashToken(token)), null)
})

test('an API key is stored sealed and cannot be opened from another account', async () => {
  const { db, alice, bob, hers, his } = await setup()
  await hers.saveAi({ baseUrl: 'https://api.example/v1', model: 'm', apiKey: 'sk-secret-123' })
  const [row] = await db.all<{ ai_key: string }>('SELECT ai_key FROM users WHERE id = ?', alice.id)
  assert.equal(row.ai_key.includes('sk-secret-123'), false)
  assert.equal((await hers.loadAi()).apiKey, 'sk-secret-123')
  assert.equal((await his.loadAi()).apiKey, '')
  await db.run('UPDATE users SET ai_key = ? WHERE id = ?', row.ai_key, bob.id)
  await assert.rejects(his.loadAi())
})

test('sessions expire and can be ended', async () => {
  const { db, alice } = await setup()
  const session = await startSession(db, alice.id)
  assert.equal((await sessionUser(db, session))?.id, alice.id)
  assert.equal(await sessionUser(db, 'not-a-session'), null)
  await db.run('UPDATE sessions SET expires_at = ?', new Date(Date.now() - 1000).toISOString())
  assert.equal(await sessionUser(db, session), null)
  const second = await startSession(db, alice.id)
  await endSession(db, second)
  assert.equal(await sessionUser(db, second), null)
})

test('the API requires a session and serves each session its own data', async () => {
  const { db, cipher, alice, bob, hers } = await setup()
  const call = appFor(db, (user) => createCloudStore(db, cipher, user))
  const [herSession, hisSession] = [await startSession(db, alice.id), await startSession(db, bob.id)]
  const secret = await hers.createResume({ name: 'Secret', sourceId: null, tex: 'private tex' })
  assert.equal((await call('/api/resumes')).status, 401)
  assert.deepEqual(await (await call('/api/info')).json(), { engine: 'test', mcpUrl: 'https://atelier.test/mcp', accounts: true, ai: { baseUrl: '', model: '', hasKey: false }, pendingKnowledge: 0, user: null })
  assert.equal((await (await call('/api/info', herSession)).json()).user.name, 'Alice')
  assert.equal((await (await call('/api/resumes', herSession)).json()).length, 2)
  assert.equal((await (await call('/api/resumes', hisSession)).json()).length, 1)
  assert.equal((await call(`/api/resumes/${secret.id}`, hisSession)).status, 404)
  assert.equal((await call(`/api/resumes/${secret.id}`, hisSession, 'DELETE')).status, 404)
  assert.equal((await call(`/api/resumes/${secret.id}/compile`, herSession, 'POST')).status, 200)
  assert.equal((await call(`/api/resumes/${secret.id}/pdf`, hisSession)).status, 404)
  assert.equal((await call(`/api/resumes/${secret.id}/pdf`, herSession)).headers.get('content-type'), 'application/pdf')
})

test('an account can be exported, and deleting it removes only that account', async () => {
  const { db, alice, hers, his } = await setup()
  await hers.writeKnowledge('alice knows')
  await his.writeKnowledge('bob knows')
  const exported = (await exportAccount(hers)) as { knowledge: string; resumes: { id: string; tex: string }[] }
  assert.equal(exported.knowledge, 'alice knows')
  assert.deepEqual(exported.resumes.map((resume) => resume.id), ['master'])
  const session = await startSession(db, alice.id)
  await deleteAccount(db, alice.id)
  assert.equal(await sessionUser(db, session), null)
  assert.deepEqual(await db.all('SELECT id FROM resumes WHERE user_id = ?', alice.id), [])
  assert.equal(await his.readKnowledge(), 'bob knows')
  assert.equal((await his.listResumes()).length, 1)
})

test('documents over the size limits are refused', async () => {
  const { hers } = await setup()
  await assert.rejects(hers.updateResume('master', { tex: 'x'.repeat(200_001) }), { status: 413 })
  await assert.rejects(hers.writeKnowledge('x'.repeat(500_001)), { status: 413 })
})

test('a share link serves one PDF without a session until it is turned off', async () => {
  const { db, cipher, alice, bob, hers, his } = await setup()
  const call = appFor(db, (user) => createCloudStore(db, cipher, user))
  const [her, him] = [await startSession(db, alice.id), await startSession(db, bob.id)]
  const share = async (id: string, cookie: string): Promise<string> => (await (await call(`/api/resumes/${id}/share`, cookie, 'POST')).json()).token

  assert.equal((await call('/api/resumes/master/share', her, 'POST')).status, 409)
  const other = await hers.createResume({ name: 'Other', sourceId: null, tex: 'private tex' })
  await Promise.all([hers.putPdf('master', PDF), hers.putPdf(other.id, new Uint8Array([9])), his.putPdf('master', new Uint8Array([7]))])

  const token = await share('master', her)
  assert.match(token, /^[\w-]{32}$/)
  assert.equal(await share('master', her), token)
  assert.equal((await hers.getResume('master')).shareToken, token)
  assert.notEqual(await share('master', him), token)

  const pdf = await call(`/api/share/${token}/pdf`)
  assert.equal(pdf.headers.get('content-type'), 'application/pdf')
  assert.deepEqual([...new Uint8Array(await pdf.arrayBuffer())], [...PDF])
  assert.deepEqual(await (await call(`/api/share/${token}`)).json(), { name: 'Master resume' })

  for (const path of [`/api/share/${token}/tex`, `/api/share/${token}/pdf/x`, `/api/share/${'a'.repeat(32)}/pdf`, '/api/share/', `/api/share/${token.slice(0, 31)}`]) {
    assert.equal((await call(path)).status, 404, path)
  }
  assert.equal((await call(`/api/share/${token}/pdf`, undefined, 'POST')).status, 404)
  for (const path of ['/api/resumes', '/api/knowledge', `/api/resumes/${other.id}/pdf`, '/api/resumes/master']) {
    assert.equal((await call(path)).status, 401, path)
  }

  assert.equal((await call('/api/resumes/master/share', him, 'DELETE')).status, 200)
  assert.equal((await call(`/api/resumes/${other.id}/share`, him, 'POST')).status, 404)
  assert.equal((await call(`/api/share/${token}/pdf`)).status, 200)

  assert.equal((await call('/api/resumes/master/share', her, 'DELETE')).status, 200)
  assert.equal((await call(`/api/share/${token}/pdf`)).status, 404)
  assert.equal((await call(`/api/share/${token}`)).status, 404)
  assert.notEqual(await share('master', her), token)
  assert.equal((await call(`/api/share/${token}/pdf`)).status, 404)

  const second = await share(other.id, her)
  assert.equal((await call(`/api/share/${second}/pdf`)).status, 200)
  await hers.removeResume(other.id)
  assert.equal((await call(`/api/share/${second}/pdf`)).status, 404)

  const last = await share('master', her)
  await deleteAccount(db, alice.id)
  assert.equal((await call(`/api/share/${last}/pdf`)).status, 404)
})
