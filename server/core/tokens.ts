import type { AgentToken } from '../../shared/types.ts'
import type { Platform, Store, User } from './platform.ts'

const MAX_NAME_LENGTH = 40

const hex = (bytes: Uint8Array): string => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

const random = (length: number): Uint8Array => crypto.getRandomValues(new Uint8Array(length))

export async function hashToken(token: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))))
}

export const newSecret = (): string => btoa(String.fromCharCode(...random(24))).replace(/\+/g, '-').replace(/\//g, '_')

export async function createToken(store: Store, name: string): Promise<{ token: string; info: AgentToken }> {
  const token = `atl_${newSecret()}`
  const info: AgentToken = {
    id: hex(random(6)),
    name: name.trim().slice(0, MAX_NAME_LENGTH) || 'Agent',
    createdAt: new Date().toISOString(),
    lastUsedAt: null,
  }
  await store.addToken({ ...info, hash: await hashToken(token) })
  return { token, info }
}

export async function authenticate(platform: Platform, request: Request): Promise<{ user: User; token: AgentToken } | null> {
  const bearer = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1]
  return bearer ? platform.findToken(await hashToken(bearer)) : null
}
