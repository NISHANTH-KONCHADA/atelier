import type {
  AgentToken,
  AiSettings,
  AppInfo,
  CompileResult,
  Knowledge,
  ResumeDoc,
  ResumeMeta,
  TailorEvent,
  TailorRequest,
} from '../shared/types'
import { navigate } from './router'

export interface AiForm {
  baseUrl: string
  apiKey: string
  model: string
}

async function request<T>(path: string, method = 'GET', body?: unknown, keepalive = false): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method,
    keepalive,
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  const data = await response.json().catch(() => null)
  if (response.status === 401) navigate('/login', true)
  if (!response.ok) throw new Error(data?.error ?? `Request failed (${response.status})`)
  return data as T
}

export const pdfUrl = (id: string): string => `/api/resumes/${id}/pdf`

export const errorText = (error: unknown): string => (error instanceof Error ? error.message : 'Something went wrong')

const passwordRequest = async (step: 'signup' | 'login', body: unknown): Promise<{ ok: true }> => {
  const response = await fetch(`/auth/password/${step}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.error ?? `Request failed (${response.status})`)
  return data
}

export const api = {
  info: () => request<AppInfo>('info'),
  providers: () => fetch('/auth/providers').then((response) => response.json() as Promise<string[]>),
  passwordSignup: (input: { email: string; name: string; password: string }) => passwordRequest('signup', input),
  passwordLogin: (input: { email: string; password: string }) => passwordRequest('login', input),
  passwordForgot: (input: { email: string }) => passwordRequest('forgot', input),
  passwordReset: (input: { token: string; password: string }) => passwordRequest('reset', input),
  signOut: () => fetch('/auth/logout', { method: 'POST' }),
  deleteAccount: () => request<{ ok: true }>('account', 'DELETE'),
  list: () => request<ResumeMeta[]>('resumes'),
  create: (input: { name: string; sourceId: string; folder: string }) => request<ResumeMeta>('resumes', 'POST', input),
  get: (id: string) => request<ResumeDoc>(`resumes/${id}`),
  update: (id: string, patch: { tex?: string; name?: string; folder?: string }, keepalive = false) =>
    request<ResumeMeta>(`resumes/${id}`, 'PUT', patch, keepalive),
  duplicate: (id: string) => request<ResumeMeta>(`resumes/${id}/duplicate`, 'POST'),
  remove: (id: string) => request<{ ok: true }>(`resumes/${id}`, 'DELETE'),
  compile: (id: string) => request<CompileResult>(`resumes/${id}/compile`, 'POST'),
  share: (id: string) => request<{ token: string }>(`resumes/${id}/share`, 'POST'),
  unshare: (id: string) => request<{ ok: true }>(`resumes/${id}/share`, 'DELETE'),
  renameFolder: (from: string, to: string) => request<ResumeMeta[]>('folders/rename', 'POST', { from, to }),
  knowledge: () => request<Knowledge>('knowledge'),
  removePending: (id: string) => request<{ ok: true }>(`knowledge/pending/${id}`, 'DELETE'),
  tokens: () => request<AgentToken[]>('tokens'),
  createToken: (name: string) => request<{ token: string; info: AgentToken }>('tokens', 'POST', { name }),
  revokeToken: (id: string) => request<{ ok: true }>(`tokens/${id}`, 'DELETE'),
  saveKnowledge: (text: string, keepalive = false) => request<{ ok: true }>('knowledge', 'PUT', { text }, keepalive),
  models: (form: AiForm) => request<{ models: string[] }>('models', 'POST', form),
  saveSettings: (form: AiForm) => request<{ ai: AiSettings; error: string | null; seconds: number }>('settings', 'PUT', form),

  async tailor(body: TailorRequest, onEvent: (event: TailorEvent) => void, signal: AbortSignal): Promise<void> {
    const response = await fetch('/api/tailor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    })
    if (!response.ok || !response.body) throw new Error(`Request failed (${response.status})`)
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    let buffer = ''
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      const lines = (buffer + value).split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) if (line) onEvent(JSON.parse(line) as TailorEvent)
    }
  },
}
