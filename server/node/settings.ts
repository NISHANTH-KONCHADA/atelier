import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { AgentToken } from '../../shared/types.ts'
import { DEFAULT_BASE_URL } from '../core/ai.ts'
import type { AiConfig, StoredToken } from '../core/platform.ts'
import { serial } from './files.ts'

interface StoredSettings extends AiConfig {
  tokens: StoredToken[]
}

const FILE = path.join(process.env.ATELIER_CONFIG ?? path.join(os.homedir(), '.config', 'atelier'), 'settings.json')
const LAST_USED_RESOLUTION_MS = 60_000
const DEFAULTS: StoredSettings = {
  baseUrl: DEFAULT_BASE_URL,
  model: '',
  apiKey: '',
  tokens: [],
}

async function read(): Promise<StoredSettings> {
  const raw = await fs.readFile(FILE, 'utf8').catch(() => null)
  return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<StoredSettings>) } : DEFAULTS
}

function update(change: (current: StoredSettings) => StoredSettings): Promise<void> {
  return serial('settings', async () => {
    const next = change(await read())
    await fs.mkdir(path.dirname(FILE), { recursive: true })
    await fs.writeFile(FILE, JSON.stringify(next, null, 2) + '\n', { mode: 0o600 })
  })
}

const publicToken = ({ id, name, createdAt, lastUsedAt }: StoredToken): AgentToken => ({ id, name, createdAt, lastUsedAt })

export async function loadAi(): Promise<AiConfig> {
  const { baseUrl, model, apiKey } = await read()
  return { baseUrl, model, apiKey }
}

export const saveAi = (ai: AiConfig): Promise<void> => update((current) => ({ ...current, ...ai }))

export const listTokens = async (): Promise<AgentToken[]> => (await read()).tokens.map(publicToken)

export const addToken = (token: StoredToken): Promise<void> => update((current) => ({ ...current, tokens: [...current.tokens, token] }))

export const removeToken = (id: string): Promise<void> =>
  update((current) => ({ ...current, tokens: current.tokens.filter((token) => token.id !== id) }))

export async function findToken(hash: string): Promise<AgentToken | null> {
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
