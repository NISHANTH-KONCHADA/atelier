import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { CompileResult, Problem } from '../shared/types.ts'
import { HttpError, resumeDir, serial, updateResume } from './store.ts'

const ENGINE = 'tectonic'
const TIMEOUT_MS = 240_000
const PDFTEX_COMPAT_WRAPPER = String.raw`\ifdefined\pdfgentounicode\else\newcount\pdfgentounicode\fi
\ifdefined\pdfglyphtounicode\else\def\pdfglyphtounicode#1#2{}\fi
\input{resume.tex}
`
const ENGINE_NOISE = /^(something bad happened inside|the XeTeX engine had|halted on potentially-recoverable)/

function run(args: string[], cwd: string, timeoutMs: number): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(ENGINE, args, { cwd, windowsHide: true })
    let output = ''
    child.stdout.on('data', (chunk) => (output += chunk))
    child.stderr.on('data', (chunk) => (output += chunk))
    const timer = setTimeout(() => child.kill(), timeoutMs)
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ code, output })
    })
  })
}

function problems(output: string, kind: 'error' | 'warning'): Problem[] {
  const found = new Map<string, Problem>()
  for (const line of output.split(/\r?\n/)) {
    const match = /^(error|warning): (?:resume\.tex:(\d+): )?(.+)$/.exec(line)
    if (!match || match[1] !== kind) continue
    const problem = { line: match[2] ? Number(match[2]) : null, message: match[3] }
    if (kind === 'warning' ? problem.line === null : ENGINE_NOISE.test(problem.message)) continue
    found.set(`${problem.line}:${problem.message}`, problem)
  }
  return [...found.values()]
}

async function build(id: string): Promise<CompileResult> {
  const started = Date.now()
  const source = resumeDir(id)
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'atelier-'))
  try {
    await Promise.all([
      fs.copyFile(path.join(source, 'resume.tex'), path.join(dir, 'resume.tex')),
      fs.writeFile(path.join(dir, 'build.tex'), PDFTEX_COMPAT_WRAPPER),
    ])

    const { code, output } = await run(['--untrusted', '--keep-logs', '--color', 'never', 'build.tex'], dir, TIMEOUT_MS).catch(() => {
      throw new HttpError(503, 'Tectonic is not installed. Install it with "scoop install tectonic" and restart.')
    })
    const ok = code === 0
    if (ok) await fs.copyFile(path.join(dir, 'build.pdf'), path.join(source, 'resume.pdf'))

    const texLog = await fs.readFile(path.join(dir, 'build.log'), 'utf8').catch(() => '')
    const pages = ok ? Number(/Output written on .*\((\d+) pages?/.exec(texLog)?.[1]) || null : null
    const errors = problems(output, 'error')
    if (!ok && errors.length === 0) {
      errors.push({ line: null, message: code === null ? 'Compilation timed out.' : 'Compilation failed. See the log.' })
    }
    const info = { ok, pages, at: new Date(started).toISOString(), ms: Date.now() - started }
    await updateResume(id, { build: info })
    return {
      ...info,
      errors,
      warnings: problems(output, 'warning'),
      log: output.split(/\r?\n/).filter((line) => !line.startsWith('note: downloading ')).join('\n').trim(),
    }
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
}

export const compile = (id: string): Promise<CompileResult> => serial(`build:${id}`, () => build(id))

export async function detectEngine(): Promise<string | null> {
  const result = await run(['--version'], process.cwd(), 20_000).catch(() => null)
  return result?.code === 0 ? result.output.trim() : null
}
