import type { AgentToken } from '../../shared/types.ts'
import type { Store, User } from '../core/platform.ts'
import { MASTER_ID } from '../core/resumes.ts'
import { hashToken } from '../core/tokens.ts'
import { first, type Database, type Row } from './database.ts'

interface UserRow extends Row {
  id: string
  name: string
}

interface AgentRow extends Row, AgentToken {
  userId: string
  userName: string
}

const SESSION_MS = 30 * 86_400_000
const LAST_USED_RESOLUTION_MS = 60_000
const MAX_NAME_LENGTH = 80
const USER_TABLES = ['sessions', 'tokens', 'pending', 'resumes', 'password_resets']

const newSecret = (): string => Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('')

export async function signIn(db: Database, provider: string, subject: string, name: string, starterTex: string): Promise<User> {
  const now = new Date().toISOString()
  const displayName = name.trim().slice(0, MAX_NAME_LENGTH) || 'You'
  await db.run(
    'INSERT INTO users (id, provider, subject, name, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (provider, subject) DO NOTHING',
    crypto.randomUUID(),
    provider,
    subject,
    displayName,
    now,
  )
  const user = await first<UserRow>(db, 'SELECT id, name FROM users WHERE provider = ? AND subject = ?', provider, subject)
  if (!user) throw new Error('The account could not be created')
  await db.run(
    `INSERT INTO resumes (user_id, id, name, created_at, updated_at, tex) VALUES (?, '${MASTER_ID}', 'Master resume', ?, ?, ?) ON CONFLICT (user_id, id) DO NOTHING`,
    user.id,
    now,
    now,
    starterTex,
  )
  return { id: user.id, name: user.name }
}

export async function startSession(db: Database, userId: string): Promise<string> {
  const secret = newSecret()
  await db.run('INSERT INTO sessions (hash, user_id, expires_at) VALUES (?, ?, ?)', await hashToken(secret), userId, new Date(Date.now() + SESSION_MS).toISOString())
  return secret
}

export async function sessionUser(db: Database, secret: string): Promise<User | null> {
  const user = await first<UserRow>(
    db,
    'SELECT users.id, users.name FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.hash = ? AND sessions.expires_at > ?',
    await hashToken(secret),
    new Date().toISOString(),
  )
  return user && { id: user.id, name: user.name }
}

export async function endSession(db: Database, secret: string): Promise<void> {
  await db.run('DELETE FROM sessions WHERE hash = ?', await hashToken(secret))
}

export async function findAgent(db: Database, hash: string): Promise<{ user: User; token: AgentToken } | null> {
  const row = await first<AgentRow>(
    db,
    'SELECT tokens.id, tokens.name, tokens.created_at AS createdAt, tokens.last_used_at AS lastUsedAt, users.id AS userId, users.name AS userName FROM tokens JOIN users ON users.id = tokens.user_id WHERE tokens.hash = ?',
    hash,
  )
  if (!row) return null
  if (!row.lastUsedAt || Date.now() - Date.parse(row.lastUsedAt) > LAST_USED_RESOLUTION_MS) {
    await db.run('UPDATE tokens SET last_used_at = ? WHERE hash = ?', new Date().toISOString(), hash)
  }
  return {
    user: { id: row.userId, name: row.userName },
    token: { id: row.id, name: row.name, createdAt: row.createdAt, lastUsedAt: row.lastUsedAt },
  }
}

export async function findShared(db: Database, token: string): Promise<{ user: User; id: string } | null> {
  const row = await first<UserRow & { resumeId: string }>(
    db,
    'SELECT resumes.id AS resumeId, users.id, users.name FROM resumes JOIN users ON users.id = resumes.user_id WHERE resumes.share_token = ?',
    token,
  )
  return row && { user: { id: row.id, name: row.name }, id: row.resumeId }
}

export async function deleteAccount(db: Database, userId: string): Promise<void> {
  for (const table of USER_TABLES) await db.run(`DELETE FROM ${table} WHERE user_id = ?`, userId)
  await db.run('DELETE FROM users WHERE id = ?', userId)
}

export async function exportAccount(store: Store): Promise<unknown> {
  const [knowledge, pending, resumes] = await Promise.all([store.readKnowledge(), store.listPending(), store.listResumes()])
  const documents = await Promise.all(resumes.map(({ id }) => store.getResume(id)))
  return {
    exportedAt: new Date().toISOString(),
    knowledge,
    pendingKnowledge: pending,
    resumes: documents.map(({ hasPdf: _hasPdf, ...resume }) => resume),
  }
}
