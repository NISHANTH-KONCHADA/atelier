import { fromBase64 } from './base64.ts'
import { HttpError } from './errors.ts'
import type { CompileOutput } from './platform.ts'
import { sign } from './signing.ts'

interface RemoteResult {
  ok: boolean
  pages: number | null
  output: string
  pdf: string | null
}

const TIMEOUT_MS = 150_000
const UNAVAILABLE = 'The PDF engine is waking up or busy. Try again in a minute.'

export function remoteCompiler(url: string, privateKey: string): (tex: string) => Promise<CompileOutput> {
  const endpoint = `${url.replace(/\/+$/, '')}/compile`
  return async (tex) => {
    const body = JSON.stringify({ tex })
    const headers = { 'Content-Type': 'application/json', ...(await sign(privateKey, body)) }
    const response = await fetch(endpoint, { method: 'POST', headers, body, signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => null)
    if (!response?.ok) throw new HttpError(503, UNAVAILABLE)
    const result = (await response.json()) as RemoteResult
    return { ok: result.ok, pages: result.pages, output: result.output, pdf: result.pdf ? fromBase64(result.pdf) : null }
  }
}
