import type { AiConfig } from './settings.ts'
import { HttpError } from './store.ts'

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

const TIMEOUT_MS = 240_000

function providerError(body: unknown): string | null {
  const error = (Array.isArray(body) ? body[0] : body)?.error
  if (typeof error === 'string') return error
  return typeof error?.message === 'string' ? error.message : null
}

async function call(settings: AiConfig, route: string, init: RequestInit, signal?: AbortSignal): Promise<unknown> {
  const url = `${settings.baseUrl.replace(/\/+$/, '')}/${route}`
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  const response = await fetch(url, {
    ...init,
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: {
      'Content-Type': 'application/json',
      ...(settings.apiKey ? { Authorization: `Bearer ${settings.apiKey}` } : {}),
    },
  }).catch((error: Error) => {
    if (signal?.aborted) throw error
    throw new HttpError(502, `Could not reach ${url} (${error.name === 'TimeoutError' ? 'timed out' : error.message})`)
  })
  const text = await response.text()
  let body: unknown = null
  try {
    body = JSON.parse(text)
  } catch {}
  if (!response.ok) {
    throw new HttpError(502, `AI provider error ${response.status}: ${providerError(body) ?? (text.slice(0, 300) || response.statusText)}`)
  }
  return body
}

export async function chat(settings: AiConfig, messages: ChatMessage[], signal?: AbortSignal): Promise<string> {
  const body = (await call(
    settings,
    'chat/completions',
    { method: 'POST', body: JSON.stringify({ model: settings.model, messages }) },
    signal,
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
