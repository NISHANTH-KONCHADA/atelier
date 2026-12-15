import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import http from 'node:http'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'

export interface Atelier {
  base: string
  home: string
  call: (route: string, method?: string, body?: unknown, headers?: Record<string, string>) => Promise<Reply>
  stop: () => Promise<void>
}

export interface Reply {
  status: number
  text: string
  body: any
  headers: Headers
}

export interface MockLlm {
  url: string
  prompts: string[]
  stop: () => Promise<void>
}

const ROOT = path.resolve(import.meta.dirname, '..')

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as net.AddressInfo
      probe.close(() => resolve(port))
    })
  })
}

export async function startAtelier(): Promise<Atelier> {
  const [port, home] = await Promise.all([freePort(), fs.mkdtemp(path.join(os.tmpdir(), 'atelier-test-'))])
  const child = spawn(process.execPath, ['server/node/main.ts'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), ATELIER_DATA: path.join(home, 'data'), ATELIER_CONFIG: path.join(home, 'config') },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()))
  await new Promise<void>((resolve, reject) => {
    child.stdout.on('data', (chunk) => String(chunk).includes('Atelier is running') && resolve())
    void exited.then(() => reject(new Error('Atelier stopped before it was ready')))
  })
  const base = `http://localhost:${port}`
  return {
    base,
    home,
    async call(route, method = 'GET', body, headers = {}) {
      const response = await fetch(`${base}/api/${route}`, {
        method,
        headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      })
      const text = await response.text()
      let parsed: unknown = null
      try {
        parsed = JSON.parse(text)
      } catch {}
      return { status: response.status, text, body: parsed, headers: response.headers }
    },
    async stop() {
      child.kill()
      await exited
      await fs.rm(home, { recursive: true, force: true })
    },
  }
}

export async function startMockLlm(reply: (prompt: string, call: number) => string): Promise<MockLlm> {
  const prompts: string[] = []
  const server = http.createServer(async (req, res) => {
    let raw = ''
    for await (const chunk of req) raw += chunk
    const send = (body: unknown) => {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    if (req.url === '/v1/models') return send({ data: [{ id: 'models/mock-1' }] })
    const messages = (JSON.parse(raw) as { messages: { content: string }[] }).messages
    const prompt = messages[1]?.content ?? messages[0].content
    if (prompt.includes('single word')) return send({ choices: [{ message: { content: 'ok' } }] })
    prompts.push(prompt)
    send({ choices: [{ message: { content: reply(prompt, prompts.length) } }] })
  })
  const port = await freePort()
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve))
  return {
    url: `http://127.0.0.1:${port}/v1`,
    prompts,
    stop: () => new Promise((resolve) => server.close(() => resolve())),
  }
}

export function sourceLatex(prompt: string): string {
  const match = /<latex>\n([\s\S]*)\n<\/latex>/.exec(prompt)
  if (!match) throw new Error('The prompt has no source resume')
  return match[1]
}

export const tailoredReply = (latex: string): string =>
  `<company>Globex</company>\n<role>Platform Intern</role>\n<notes>\nCHANGES\n- Reordered skills\n</notes>\n<latex>\n${latex}\n</latex>`
