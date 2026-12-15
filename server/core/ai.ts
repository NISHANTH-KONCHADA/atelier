import { HttpError } from './errors.ts'
import type { AiConfig } from './platform.ts'

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export const DEFAULT_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai'

const TIMEOUT_MS = 240_000
const RETRY_DELAYS_MS = [1500, 4000]
const OVERLOADED_STATUSES = new Set([500, 502, 503, 504, 529])

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

function providerError(body: unknown): string | null {
  const error = (Array.isArray(body) ? body[0] : body)?.error
  if (typeof error === 'string') return error
  return typeof error?.message === 'string' ? error.message : null
}

async function call(settings: AiConfig, route: string, init: RequestInit, signal?: AbortSignal, timeoutMs = TIMEOUT_MS): Promise<unknown> {
  const url = `${settings.baseUrl.replace(/\/+$/, '')}/${route}`
  const timeout = AbortSignal.timeout(timeoutMs)
  const request = {
    ...init,
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: {
      'Content-Type': 'application/json',
      ...(settings.apiKey ? { Authorization: `Bearer ${settings.apiKey}` } : {}),
    },
  }
  for (let attempt = 0; ; attempt++) {
    let status: number
    let text: string
    try {
      const response = await fetch(url, request)
      status = response.status
      text = await response.text()
    } catch (error) {
      if (signal?.aborted) throw error
      if (timeout.aborted) {
        const seconds = Math.round(timeoutMs / 1000)
        throw new HttpError(504, `The model did not answer within ${seconds} seconds. It may be overloaded: try again or choose another model.`)
      }
      throw new HttpError(502, `Could not reach ${url} (${error instanceof Error ? error.message : 'network error'})`)
    }
    if (OVERLOADED_STATUSES.has(status) && attempt < RETRY_DELAYS_MS.length) {
      await pause(RETRY_DELAYS_MS[attempt])
      continue
    }
    let body: unknown = null
    try {
      body = JSON.parse(text)
    } catch {}
    if (status < 200 || status >= 300) {
      throw new HttpError(502, `AI provider error ${status}: ${providerError(body) ?? (text.slice(0, 300) || 'no details given')}`)
    }
    return body
  }
}

export async function chat(settings: AiConfig, messages: ChatMessage[], signal?: AbortSignal, timeoutMs?: number): Promise<string> {
  const body = (await call(
    settings,
    'chat/completions',
    { method: 'POST', body: JSON.stringify({ model: settings.model, messages }) },
    signal,
    timeoutMs,
  )) as { choices?: { message?: { content?: unknown } }[] } | null
  const content = body?.choices?.[0]?.message?.content
  if (typeof content !== 'string' || !content.trim()) throw new HttpError(502, 'The AI provider returned an empty response')
  return content
}

export async function listModels(settings: AiConfig): Promise<string[]> {
  const body = (await call(settings, 'models', { method: 'GET' })) as { data?: { id?: unknown }[] } | null
  return (body?.data ?? [])
    .map((model) => String(model.id ?? '').replace(/^models\//, ''))
    .filter(Boolean)
    .sort()
}
