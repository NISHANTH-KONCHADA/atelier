import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { startAtelier, type Atelier } from './helpers.ts'

const BROKEN_TEX = String.raw`\documentclass{article}
\begin{document}
Hello \nope world
\end{document}
`

let atelier: Atelier
let hasEngine = false

before(async () => {
  atelier = await startAtelier()
  hasEngine = (await atelier.call('info')).body.engine !== null
})

after(() => atelier.stop())

test('a new install starts with one starter resume and no account', async () => {
  const info = (await atelier.call('info')).body
  assert.equal(info.accounts, false)
  assert.deepEqual(info.user, { name: 'You' })
  assert.equal(info.mcpUrl, `${atelier.base}/mcp`)
  assert.deepEqual((await atelier.call('resumes')).body.map((resume: { id: string }) => resume.id), ['master'])
  assert.match((await atelier.call('resumes/master')).body.tex, /Atelier starter resume/)
})

test('the starter resume compiles to a one page PDF', async (t) => {
  if (!hasEngine) return t.skip('Tectonic is not installed')
  const result = (await atelier.call('resumes/master/compile', 'POST')).body
  assert.equal(result.ok, true)
  assert.equal(result.pages, 1)
  const pdf = await fetch(`${atelier.base}/api/resumes/master/pdf?download=1`)
  assert.equal(pdf.headers.get('content-type'), 'application/pdf')
  assert.equal(pdf.headers.get('content-disposition'), 'attachment; filename="Master resume.pdf"')
  assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-')
})

test('a copy can be edited, and a LaTeX error is reported with its line', async (t) => {
  const copy = (await atelier.call('resumes/master/duplicate', 'POST')).body
  assert.equal(copy.sourceId, 'master')
  assert.equal((await atelier.call(`resumes/${copy.id}/pdf`)).status, 404)
  const updated = (await atelier.call(`resumes/${copy.id}`, 'PUT', { name: ' Broken ', tex: BROKEN_TEX })).body
  assert.equal(updated.name, 'Broken')
  const stored = (await atelier.call(`resumes/${copy.id}`)).body
  assert.equal(stored.tex, BROKEN_TEX)
  assert.match(stored.baseTex, /Atelier starter resume/)
  if (!hasEngine) return t.skip('Tectonic is not installed')
  const result = (await atelier.call(`resumes/${copy.id}/compile`, 'POST')).body
  assert.equal(result.ok, false)
  assert.deepEqual(result.errors, [{ line: 3, message: 'Undefined control sequence' }])
})

test('folders match case-insensitively, rename and dissolve', async () => {
  const first = (await atelier.call('resumes/master/duplicate', 'POST')).body
  const second = (await atelier.call('resumes/master/duplicate', 'POST')).body
  const folderOf = async (id: string) => (await atelier.call(`resumes/${id}`)).body.folder
  assert.equal((await atelier.call(`resumes/${first.id}`, 'PUT', { folder: '  Backend   roles ' })).body.folder, 'Backend roles')
  assert.equal((await atelier.call(`resumes/${second.id}`, 'PUT', { folder: 'backend ROLES' })).body.folder, 'Backend roles')
  assert.equal((await atelier.call('resumes/master', 'PUT', { folder: 'Backend roles' })).body.folder, '')
  await atelier.call('folders/rename', 'POST', { from: 'Backend roles', to: 'Backend' })
  assert.deepEqual([await folderOf(first.id), await folderOf(second.id)], ['Backend', 'Backend'])
  await atelier.call('folders/rename', 'POST', { from: 'Backend', to: '' })
  assert.deepEqual([await folderOf(first.id), await folderOf(second.id)], ['', ''])
  assert.equal((await atelier.call('folders/rename', 'POST', { from: '', to: 'X' })).status, 400)
})

test('deleting removes a resume from the list, and the master cannot be deleted', async () => {
  const copy = (await atelier.call('resumes/master/duplicate', 'POST')).body
  assert.equal((await atelier.call('resumes/master', 'DELETE')).status, 400)
  assert.equal((await atelier.call(`resumes/${copy.id}`, 'DELETE')).status, 200)
  assert.equal((await atelier.call(`resumes/${copy.id}`)).status, 404)
  assert.equal((await atelier.call(`resumes/${copy.id}`, 'DELETE')).status, 404)
})

test('bad requests get clear statuses', async () => {
  assert.equal((await atelier.call('resumes/..%2Fx')).status, 400)
  assert.equal((await atelier.call('resumes/nope')).status, 404)
  assert.equal((await atelier.call('whatever')).status, 404)
  assert.equal((await atelier.call('resumes/master', 'PUT', '{oops')).status, 400)
  assert.equal((await atelier.call('knowledge', 'PUT', { nope: 1 })).status, 400)
  assert.equal((await atelier.call('knowledge', 'PUT', { text: 'x'.repeat(2_100_000) })).status, 413)
})

test('only pages served from this computer may call the API', async () => {
  assert.equal((await atelier.call('resumes', 'GET', undefined, { Origin: 'https://evil.example' })).status, 403)
  assert.equal((await atelier.call('resumes', 'GET', undefined, { Origin: 'http://localhost.evil.example' })).status, 403)
  assert.equal((await atelier.call('resumes', 'GET', undefined, { Origin: 'http://127.0.0.1:59689' })).status, 200)
})

test('the knowledge base is stored as written', async () => {
  const text = '# Projects\n\n## Rate limiter\n- Token bucket in Go\n'
  assert.equal((await atelier.call('knowledge', 'PUT', { text })).status, 200)
  assert.deepEqual((await atelier.call('knowledge')).body, { text, pending: [] })
})

test('a new resume starts from the starter template or from another resume', async () => {
  const blank = (await atelier.call('resumes', 'POST', { name: ' Data engineer ', folder: 'Data' })).body
  assert.equal(blank.name, 'Data engineer')
  assert.equal(blank.folder, 'Data')
  assert.equal(blank.sourceId, null)
  assert.match((await atelier.call(`resumes/${blank.id}`)).body.tex, /Atelier starter resume/)
  await atelier.call(`resumes/${blank.id}`, 'PUT', { tex: 'changed' })
  const copy = await atelier.call('resumes', 'POST', { name: 'Copy', sourceId: blank.id })
  assert.equal(copy.status, 201)
  const stored = (await atelier.call(`resumes/${copy.body.id}`)).body
  assert.equal(stored.tex, 'changed')
  assert.equal(stored.baseTex, 'changed')
  assert.equal(stored.sourceId, blank.id)
  assert.equal((await atelier.call('resumes', 'POST', { name: 'X', sourceId: 'nope' })).status, 404)
})

test('a share link works on a local install and stops when it is turned off', async (t) => {
  if (!hasEngine) return t.skip('Tectonic is not installed')
  const { token } = (await atelier.call('resumes/master/share', 'POST')).body
  assert.equal((await atelier.call('resumes/master')).body.shareToken, token)
  assert.equal((await atelier.call(`share/${token}`)).body.name, 'Master resume')
  assert.equal((await atelier.call(`share/${token}/pdf`)).headers.get('content-type'), 'application/pdf')
  assert.equal((await atelier.call('resumes/master/share', 'DELETE')).status, 200)
  assert.equal((await atelier.call(`share/${token}/pdf`)).status, 404)
  assert.equal((await atelier.call('resumes/master')).body.shareToken, null)
})
