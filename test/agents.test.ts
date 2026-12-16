import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { sourceLatex, startAtelier, startMockLlm, tailoredReply, type Atelier, type MockLlm } from './helpers.ts'

const BEGIN = String.raw`\begin{document}`
const KNOWLEDGE = '# Projects\n\n## Rate limiter\n- Token bucket in Go\n\n# Skills\nGo, Redis\n'

let atelier: Atelier
let llm: MockLlm
let client: Client
let token: { token: string; info: { id: string } }
let hasEngine = false

async function tool(name: string, args: Record<string, unknown> = {}): Promise<string> {
  const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 120_000 })
  const text = (result.content as { text: string }[]).map((part) => part.text).join('')
  return result.isError ? `[ERROR] ${text}` : text
}

const mcp = (authorization?: string, method = 'POST') =>
  fetch(`${atelier.base}/mcp`, { method, headers: authorization ? { Authorization: authorization } : {} })

before(async () => {
  atelier = await startAtelier()
  llm = await startMockLlm((prompt, call) => {
    const source = sourceLatex(prompt)
    if (call === 1) return tailoredReply(source.replace(BEGIN, `${BEGIN}\n${String.raw`\notARealMacro`}`))
    if (prompt.includes('invent a number')) return tailoredReply(source.replace('Git, Docker, Linux', 'Git, Docker, Linux, used by 4321 people'))
    return tailoredReply(source)
  })
  hasEngine = (await atelier.call('info')).body.engine !== null
  await atelier.call('knowledge', 'PUT', { text: KNOWLEDGE })
  token = (await atelier.call('tokens', 'POST', { name: 'Test agent' })).body
  client = new Client({ name: 'atelier-tests', version: '1.0.0' })
  const headers = { Authorization: `Bearer ${token.token}` }
  await client.connect(new StreamableHTTPClientTransport(new URL(`${atelier.base}/mcp`), { requestInit: { headers } }))
})

after(async () => {
  await client.close().catch(() => {})
  await Promise.all([atelier.stop(), llm.stop()])
})

test('the MCP endpoint refuses requests without a valid token', async () => {
  const anonymous = await mcp()
  assert.equal(anonymous.status, 401)
  assert.equal(anonymous.headers.get('www-authenticate'), 'Bearer')
  assert.equal((await mcp('Bearer atl_wrong')).status, 401)
  assert.equal((await mcp(`Bearer ${token.token}`, 'GET')).status, 405)
})

test('a token is stored only as a hash', async () => {
  const settings = await fs.readFile(path.join(atelier.home, 'config', 'settings.json'), 'utf8')
  assert.equal(settings.includes(token.token), false)
  assert.match(settings, /"hash": "[0-9a-f]{64}"/)
  assert.equal(JSON.stringify((await atelier.call('tokens')).body).includes('hash'), false)
})

test('an agent can read and search the knowledge base and the resumes', async () => {
  assert.equal((await client.listTools()).tools.length, 7)
  assert.match(await tool('read_knowledge_base'), /Token bucket/)
  assert.match(await tool('search_knowledge_base', { query: 'redis' }), /^# Skills/)
  assert.match(await tool('search_knowledge_base', { query: 'kubernetes' }), /^Nothing in the knowledge base/)
  assert.match(await tool('list_resumes'), /"id": "master"/)
  assert.match(await tool('get_resume', { id: 'master' }), /--- LaTeX ---/)
  assert.equal(await tool('get_resume', { id: 'nope' }), '[ERROR] Resume not found')
})

test('what an agent adds waits for review instead of entering the knowledge base', async () => {
  await tool('add_to_knowledge_base', { title: 'Unreviewed claim', content: 'Built a thing.' })
  const knowledge = (await atelier.call('knowledge')).body
  assert.equal(knowledge.text, KNOWLEDGE)
  assert.equal(knowledge.pending.length, 1)
  assert.equal(knowledge.pending[0].addedBy, 'Test agent')
  assert.equal((await atelier.call('info')).body.pendingKnowledge, 1)
})

test('tailoring needs an AI model', async () => {
  assert.equal(await tool('tailor_resume', { job_description: 'Any job' }), '[ERROR] Choose an AI model in Settings first.')
  const saved = (await atelier.call('settings', 'PUT', { baseUrl: llm.url, apiKey: 'test-key', model: 'mock-1' })).body
  assert.equal(saved.error, null)
  assert.deepEqual((await atelier.call('models', 'POST', { baseUrl: llm.url })).body.models, ['mock-1'])
  assert.equal((await atelier.call('tokens')).body.length, 1)
})

test('tailoring repairs a LaTeX error it introduced and files the new resume', async (t) => {
  if (!hasEngine) return t.skip('Tectonic is not installed')
  const reply = await atelier.call('tailor', 'POST', { jobDescription: 'Platform Intern at Globex', folder: 'Platform' })
  const events = reply.text.trim().split('\n').map((line) => JSON.parse(line))
  assert.equal(events.at(-1).type, 'done')
  assert.ok(events.some((event) => event.message?.startsWith('Fixing a LaTeX error at line')))
  const resume = (await atelier.call(`resumes/${events.at(-1).id}`)).body
  assert.equal(resume.name, 'Globex - Platform Intern')
  assert.equal(resume.folder, 'Platform')
  assert.equal(resume.build.ok, true)
  assert.equal(resume.hasPdf, true)
  assert.match(llm.prompts[0], /Token bucket/)
  assert.equal(llm.prompts[0].includes('Unreviewed claim'), false)
})

test('a number found in neither the resume nor the knowledge base is flagged', async (t) => {
  if (!hasEngine) return t.skip('Tectonic is not installed')
  const reply = await atelier.call('tailor', 'POST', { jobDescription: 'Please invent a number' })
  const done = JSON.parse(reply.text.trim().split('\n').at(-1) ?? '{}')
  const notes: string = (await atelier.call(`resumes/${done.id}`)).body.notes
  assert.match(notes, /^CHECK BEFORE SENDING\n- These values are not in your source resume or knowledge base: 4321/)
})

test('an agent can tailor a resume through MCP', async (t) => {
  if (!hasEngine) return t.skip('Tectonic is not installed')
  const result = await tool('tailor_resume', { job_description: 'Platform Intern at Globex' })
  assert.match(result, /^Created "Globex - Platform Intern"/)
  assert.match(result, /PDF \(1 page\)/)
})

test('an agent can save a resume it wrote, into a new folder, without touching the others', async () => {
  const master = (await atelier.call('resumes/master')).body
  const before = (await atelier.call('resumes')).body.length
  assert.match(await tool('save_resume', { name: 'Broken', latex: 'not a document' }), /^\[ERROR\] latex must be a complete document/)
  assert.equal(await tool('save_resume', { name: 'Lost', latex: master.tex, source_id: 'nope' }), '[ERROR] Resume not found')
  assert.equal((await atelier.call('resumes')).body.length, before)
  const tex = master.tex.replace('\\end{document}', 'Served 98765 users.\n\\end{document}')
  const result = await tool('save_resume', { name: 'Initech - SRE', latex: tex, folder: 'From Claude', job_description: 'SRE at Initech', notes: 'Reordered skills.' })
  assert.match(result, /^Saved "Initech - SRE" with id \S+ in folder "From Claude"\./)
  assert.match(result, /not in your source resume or knowledge base: 98765/)
  const saved = (await atelier.call('resumes')).body.find((resume: { name: string }) => resume.name === 'Initech - SRE')
  const resume = (await atelier.call(`resumes/${saved.id}`)).body
  assert.equal(resume.folder, 'From Claude')
  assert.equal(resume.jobDescription, 'SRE at Initech')
  assert.match(resume.notes, /Written by Test agent\.\n\nReordered skills\./)
  assert.equal((await atelier.call('resumes/master')).body.tex, master.tex)
  if (hasEngine) assert.match(result, /PDF \(1 page\)/)
})

test('a revoked token stops working', async () => {
  assert.equal((await atelier.call(`tokens/${token.info.id}`, 'DELETE')).status, 200)
  assert.equal((await mcp(`Bearer ${token.token}`)).status, 401)
})
