import type { User } from '../core/platform.ts'
import { HttpError } from '../core/errors.ts'
import { MASTER_ID } from '../core/resumes.ts'
import { hashToken } from '../core/tokens.ts'
import { first, type Database, type Row } from './database.ts'

const ITERATIONS = 100_000
const KEY_BYTES = 32
const SALT_BYTES = 16
const WINDOW_MS = 15 * 60_000
const MAX_FAILURES = 8
const LOCK_MS = 15 * 60_000
const RESET_MS = 60 * 60_000
const MAX_EMAIL = 254
const MIN_PASSWORD = 8
const MAX_PASSWORD = 200
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

interface CredentialRow extends Row {
  id: string
  name: string
  password_hash: string | null
}

interface AttemptRow extends Row {
  failures: number
  window_start: string
  locked_until: string | null
}

const toBase64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes))
const fromBase64 = (text: string): Uint8Array => Uint8Array.from(atob(text), (char) => char.charCodeAt(0))

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, key, KEY_BYTES * 8)
  return new Uint8Array(bits)
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES))
  const hash = await derive(password, salt, ITERATIONS)
  return `pbkdf2$${ITERATIONS}$${toBase64(salt)}$${toBase64(hash)}`
}

function sameSecret(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let difference = 0
  for (let index = 0; index < a.length; index++) difference |= a[index] ^ b[index]
  return difference === 0
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, iterationsText, saltText, hashText] = stored.split('$')
  const iterations = Number(iterationsText)
  if (scheme !== 'pbkdf2' || !iterations || !saltText || !hashText) return false
  try {
    const expected = fromBase64(hashText)
    const actual = await derive(password, fromBase64(saltText), iterations)
    return sameSecret(actual, expected)
  } catch {
    return false
  }
}

export function normalizeEmail(value: unknown): string {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if (!email || email.length > MAX_EMAIL || !EMAIL.test(email)) throw new HttpError(400, 'Enter a valid email address')
  return email
}

export function checkPassword(value: unknown): string {
  const password = typeof value === 'string' ? value : ''
  if (password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) throw new HttpError(400, `Use a password of ${MIN_PASSWORD} to ${MAX_PASSWORD} characters`)
  return password
}

export async function signUpPassword(db: Database, email: string, name: string, password: string, starterTex: string): Promise<User> {
  const now = new Date().toISOString()
  const displayName = name.trim().slice(0, 80) || email.split('@')[0]
  const inserted = await db.run(
    "INSERT INTO users (id, provider, subject, name, password_hash, created_at) VALUES (?, 'password', ?, ?, ?, ?) ON CONFLICT (provider, subject) DO NOTHING",
    crypto.randomUUID(),
    email,
    displayName,
    await hashPassword(password),
    now,
  )
  if (!inserted) throw new HttpError(409, 'An account with that email already exists')
  const user = await first<CredentialRow>(db, "SELECT id, name FROM users WHERE provider = 'password' AND subject = ?", email)
  if (!user) throw new Error('The account could not be created')
  await db.run(
    `INSERT INTO resumes (user_id, id, name, created_at, updated_at, tex) VALUES (?, ?, 'Master resume', ?, ?, ?) ON CONFLICT (user_id, id) DO NOTHING`,
    user.id,
    MASTER_ID,
    now,
    now,
    starterTex,
  )
  return { id: user.id, name: user.name }
}

const attemptKey = async (ip: string, email: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${ip}|${email}`))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function passwordLocked(db: Database, key: string): Promise<boolean> {
  const row = await first<AttemptRow>(db, 'SELECT locked_until FROM login_attempts WHERE key = ?', key)
  return Boolean(row?.locked_until && Date.parse(row.locked_until) > Date.now())
}

export async function recordFailure(db: Database, key: string): Promise<void> {
  const now = Date.now()
  const row = await first<AttemptRow>(db, 'SELECT failures, window_start, locked_until FROM login_attempts WHERE key = ?', key)
  const fresh = !row || now - Date.parse(row.window_start) > WINDOW_MS
  const failures = fresh ? 1 : row.failures + 1
  const locked = failures >= MAX_FAILURES ? new Date(now + LOCK_MS).toISOString() : null
  await db.run(
    'INSERT INTO login_attempts (key, failures, window_start, locked_until) VALUES (?, ?, ?, ?) ON CONFLICT (key) DO UPDATE SET failures = excluded.failures, window_start = excluded.window_start, locked_until = excluded.locked_until',
    key,
    failures,
    fresh ? new Date(now).toISOString() : row.window_start,
    locked ?? (fresh ? null : row.locked_until),
  )
}

export async function clearFailures(db: Database, key: string): Promise<void> {
  await db.run('DELETE FROM login_attempts WHERE key = ?', key)
}

export async function passwordUser(db: Database, email: string, password: string): Promise<User | null> {
  const row = await first<CredentialRow>(db, "SELECT id, name, password_hash FROM users WHERE provider = 'password' AND subject = ?", email)
  if (!row?.password_hash || !(await verifyPassword(password, row.password_hash))) return null
  return { id: row.id, name: row.name }
}

export async function passwordAccount(db: Database, email: string): Promise<User | null> {
  const row = await first<CredentialRow>(db, "SELECT id, name FROM users WHERE provider = 'password' AND subject = ?", email)
  return row && { id: row.id, name: row.name }
}

export async function createReset(db: Database, userId: string): Promise<string> {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('')
  await db.run('INSERT INTO password_resets (hash, user_id, expires_at) VALUES (?, ?, ?)', await hashToken(token), userId, new Date(Date.now() + RESET_MS).toISOString())
  return token
}

export async function resetPassword(db: Database, token: string, password: string): Promise<User | null> {
  if (!/^[0-9a-f]{64}$/.test(token)) return null
  const row = await first<CredentialRow & { expires_at: string }>(
    db,
    'SELECT users.id, users.name, password_resets.expires_at FROM password_resets JOIN users ON users.id = password_resets.user_id WHERE password_resets.hash = ?',
    await hashToken(token),
  )
  if (!row || Date.parse(row.expires_at) < Date.now()) return null
  await db.run('UPDATE users SET password_hash = ? WHERE id = ?', await hashPassword(password), row.id)
  await db.run('DELETE FROM password_resets WHERE hash = ?', await hashToken(token))
  await db.run('DELETE FROM sessions WHERE user_id = ?', row.id)
  return { id: row.id, name: row.name }
}

export { attemptKey }
