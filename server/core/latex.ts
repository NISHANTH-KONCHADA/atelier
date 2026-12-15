import type { CompileResult, Problem } from '../../shared/types.ts'
import type { Platform, Store } from './platform.ts'

const ENGINE_NOISE = /^(something bad happened inside|the XeTeX engine had|halted on potentially-recoverable)/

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

export async function compileResume(platform: Platform, store: Store, id: string): Promise<CompileResult> {
  const started = Date.now()
  const { tex } = await store.getResume(id)
  const { ok, pages, output, pdf } = await platform.compile(tex)
  if (ok && pdf) await store.putPdf(id, pdf)
  const errors = problems(output, 'error')
  if (!ok && errors.length === 0) errors.push({ line: null, message: 'Compilation failed. See the log.' })
  const info = { ok, pages, at: new Date(started).toISOString(), ms: Date.now() - started }
  await store.updateResume(id, { build: info })
  return {
    ...info,
    errors,
    warnings: problems(output, 'warning'),
    log: output.split(/\r?\n/).filter((line) => !line.startsWith('note: downloading ')).join('\n').trim(),
  }
}
