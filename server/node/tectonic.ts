import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { HttpError } from '../core/errors.ts'
import type { CompileOutput } from '../core/platform.ts'

const ENGINE = 'tectonic'
const TIMEOUT_MS = 240_000
const PDFTEX_COMPAT_WRAPPER = String.raw`\ifdefined\pdfgentounicode\else\newcount\pdfgentounicode\fi
\ifdefined\pdfglyphtounicode\else\def\pdfglyphtounicode#1#2{}\fi
\input{resume.tex}
`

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

export async function compileTex(tex: string, timeoutMs = TIMEOUT_MS): Promise<CompileOutput> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'atelier-'))
  try {
    await Promise.all([fs.writeFile(path.join(dir, 'resume.tex'), tex), fs.writeFile(path.join(dir, 'build.tex'), PDFTEX_COMPAT_WRAPPER)])
    const { code, output } = await run(['--untrusted', '--keep-logs', '--color', 'never', 'build.tex'], dir, timeoutMs).catch(() => {
      throw new HttpError(503, 'Tectonic is not installed. Install it and restart Atelier.')
    })
    const ok = code === 0
    const [pdf, log] = await Promise.all([
      ok ? fs.readFile(path.join(dir, 'build.pdf')) : null,
      fs.readFile(path.join(dir, 'build.log'), 'utf8').catch(() => ''),
    ])
    return {
      ok,
      pages: ok ? Number(/Output written on .*\((\d+) pages?/.exec(log)?.[1]) || null : null,
      output: code === null ? `${output}\nerror: Compilation timed out.` : output,
      pdf,
    }
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
}

export async function detectEngine(): Promise<string | null> {
  const result = await run(['--version'], process.cwd(), 20_000).catch(() => null)
  return result?.code === 0 ? result.output.trim() : null
}
