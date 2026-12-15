import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { AgentToken, AiSettings } from '../shared/types.ts'
import { serial } from './store.ts'

export interface AiConfig {
  baseUrl: string
  model: string
  apiKey: string
}

interface StoredToken extends AgentToken {
  hash: string
}

interface StoredSettings extends AiConfig {
  tokens: StoredToken[]
}

const FILE = path.join(process.env.ATELIER_CONFIG ?? path.join(os.homedir(), '.config', 'atelier'), 'settings.json')
const LAST_USED_RESOLUTION_MS = 60_000
const MAX_TOKEN_NAME_LENGTH = 40
const DEFAULTS: StoredSettings = {
  baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
  model: '',
  apiKey: '',
  tokens: [],
}

async function read(): Promise<StoredSettings> {
  const raw = await fs.readFile(FILE, 'utf8').catch(() => null)
  return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<StoredSettings>) } : DEFAULTS
}

function update(change: (current: StoredSettings) => StoredSettings): Promise<StoredSettings> {
  return serial('settings', async () => {
    const next = change(await read())
    await fs.mkdir(path.dirname(FILE), { recursive: true })
    await fs.writeFile(FILE, JSON.stringify(next, null, 2) + '\n', { mode: 0o600 })
    return next
  })
}

const hashToken = (token: string): string => crypto.createHash('sha256').update(token).digest('hex')

const publicToken = ({ id, name, createdAt, lastUsedAt }: StoredToken): AgentToken => ({ id, name, createdAt, lastUsedAt })

export async function loadAi(): Promise<AiConfig> {
  const { baseUrl, model, apiKey } = await read()
  return { baseUrl, model, apiKey }
}

export async function saveAi(ai: AiConfig): Promise<void> {
  await update((current) => ({ ...current, ...ai }))
}

export const publicSettings = ({ baseUrl, model, apiKey }: AiConfig): AiSettings => ({
  baseUrl,
  model,
  hasKey: apiKey !== '',
})

export async function listTokens(): Promise<AgentToken[]> {
  return (await read()).tokens.map(publicToken)
}

export async function createToken(name: string): Promise<{ token: string; info: AgentToken }> {
  const token = `atl_${crypto.randomBytes(24).toString('base64url')}`
  const stored: StoredToken = {
    id: crypto.randomBytes(6).toString('hex'),
    name: name.trim().slice(0, MAX_TOKEN_NAME_LENGTH) || 'Agent',
    hash: hashToken(token),
    createdAt: new Date().toISOString(),
    lastUsedAt: null,
  }
  await update((current) => ({ ...current, tokens: [...current.tokens, stored] }))
  return { token, info: publicToken(stored) }
}

export async function revokeToken(id: string): Promise<void> {
  await update((current) => ({ ...current, tokens: current.tokens.filter((token) => token.id !== id) }))
}

export async function authenticate(token: string): Promise<AgentToken | null> {
  const hash = hashToken(token)
  const found = (await read()).tokens.find((candidate) => candidate.hash === hash)
  if (!found) return null
  if (!found.lastUsedAt || Date.now() - Date.parse(found.lastUsedAt) > LAST_USED_RESOLUTION_MS) {
    const now = new Date().toISOString()
    await update((current) => ({
      ...current,
      tokens: current.tokens.map((candidate) => (candidate.id === found.id ? { ...candidate, lastUsedAt: now } : candidate)),
    }))
  }
  return publicToken(found)
}
