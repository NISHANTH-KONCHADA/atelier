import type { AgentToken, BuildInfo, PendingEntry, ResumeDoc, ResumeMeta } from '../../shared/types.ts'
import { DEFAULT_BASE_URL } from '../core/ai.ts'
import { HttpError } from '../core/errors.ts'
import type { Bytes, Store, User } from '../core/platform.ts'
import { assertId, MASTER_ID, uniqueId } from '../core/resumes.ts'
import type { Cipher } from './cipher.ts'
import { first, type Database, type Row } from './database.ts'

interface MetaRow extends Row {
  id: string
  name: string
  company: string
  role: string
  folder: string
  source_id: string | null
  created_at: string
  updated_at: string
  build: string | null
}

interface DocRow extends MetaRow {
  tex: string
  base_tex: string | null
  job: string
  notes: string
  has_pdf: number
  share_token: string | null
}

const META = 'id, name, company, role, folder, source_id, created_at, updated_at, build'
const MAX_RESUMES = 200
const MAX_TEX_BYTES = 200_000
const MAX_KNOWLEDGE_BYTES = 500_000
const MAX_PDF_BYTES = 1_500_000

const toMeta = (row: MetaRow): ResumeMeta => ({
  id: row.id,
  name: row.name,
  company: row.company,
  role: row.role,
  folder: row.folder,
  sourceId: row.source_id,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  build: row.build ? (JSON.parse(row.build) as BuildInfo) : null,
})

function toBytes(value: unknown): Bytes | null {
  if (value instanceof ArrayBuffer) return new Uint8Array(value)
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength) as ArrayBuffer)
  return Array.isArray(value) ? Uint8Array.from(value as number[]) : null
}

function assertSize(text: string | undefined, limit: number, what: string): void {
  if (text !== undefined && text.length > limit) throw new HttpError(413, `${what} is too long`)
}

export function createCloudStore(db: Database, cipher: Cipher, user: User): Store {
  const uid = user.id

  async function meta(id: string): Promise<ResumeMeta> {
    const row = await first<MetaRow>(db, `SELECT ${META} FROM resumes WHERE user_id = ? AND id = ?`, uid, id)
    if (!row) throw new HttpError(404, 'Resume not found')
    return toMeta(row)
  }

  return {
    async listResumes() {
      const rows = await db.all<MetaRow>(`SELECT ${META} FROM resumes WHERE user_id = ? ORDER BY id = '${MASTER_ID}' DESC, created_at DESC`, uid)
      return rows.map(toMeta)
    },

    async getResume(id): Promise<ResumeDoc> {
      assertId(id)
      const row = await first<DocRow>(
        db,
        `SELECT ${META}, tex, base_tex, job, notes, share_token, pdf IS NOT NULL AS has_pdf FROM resumes WHERE user_id = ? AND id = ?`,
        uid,
        id,
      )
      if (!row) throw new HttpError(404, 'Resume not found')
      return { ...toMeta(row), tex: row.tex, baseTex: row.base_tex, jobDescription: row.job, notes: row.notes, hasPdf: row.has_pdf === 1, shareToken: row.share_token }
    },

    async createResume(input) {
      assertSize(input.tex, MAX_TEX_BYTES, 'The resume')
      const taken = (await db.all<{ id: string }>('SELECT id FROM resumes WHERE user_id = ?', uid)).map((row) => row.id)
      if (taken.length >= MAX_RESUMES) throw new HttpError(409, `You have reached the limit of ${MAX_RESUMES} resumes. Delete some first.`)
      const id = uniqueId(input.name, new Set(taken))
      const now = new Date().toISOString()
      await db.run(
        'INSERT INTO resumes (user_id, id, name, company, role, folder, source_id, created_at, updated_at, tex, base_tex, job, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        uid,
        id,
        input.name,
        input.company ?? '',
        input.role ?? '',
        input.folder ?? '',
        input.sourceId,
        now,
        now,
        input.tex,
        input.baseTex ?? null,
        input.jobDescription ?? '',
        input.notes ?? '',
      )
      return meta(id)
    },

    async updateResume(id, patch) {
      assertId(id)
      assertSize(patch.tex, MAX_TEX_BYTES, 'The resume')
      const changes: [string, unknown][] = []
      if (patch.tex !== undefined) changes.push(['tex', patch.tex], ['updated_at', new Date().toISOString()])
      if (patch.name?.trim()) changes.push(['name', patch.name.trim()])
      if (patch.folder !== undefined) changes.push(['folder', patch.folder])
      if (patch.notes !== undefined) changes.push(['notes', patch.notes])
      if (patch.build) changes.push(['build', JSON.stringify(patch.build)])
      if (changes.length > 0) {
        const assignments = changes.map(([column]) => `${column} = ?`).join(', ')
        await db.run(`UPDATE resumes SET ${assignments} WHERE user_id = ? AND id = ?`, ...changes.map(([, value]) => value), uid, id)
      }
      return meta(id)
    },

    async removeResume(id) {
      assertId(id)
      if ((await db.run('DELETE FROM resumes WHERE user_id = ? AND id = ?', uid, id)) === 0) throw new HttpError(404, 'Resume not found')
    },

    async getPdf(id) {
      assertId(id)
      return toBytes((await first(db, 'SELECT pdf FROM resumes WHERE user_id = ? AND id = ?', uid, id))?.pdf)
    },

    async putPdf(id, pdf) {
      if (pdf.length > MAX_PDF_BYTES) throw new HttpError(413, 'The PDF is too large to store')
      await db.run('UPDATE resumes SET pdf = ? WHERE user_id = ? AND id = ?', pdf, uid, id)
    },

    async setShare(id, token) {
      assertId(id)
      if ((await db.run('UPDATE resumes SET share_token = ? WHERE user_id = ? AND id = ?', token, uid, id)) === 0) throw new HttpError(404, 'Resume not found')
    },

    async readKnowledge() {
      return (await first<{ knowledge: string }>(db, 'SELECT knowledge FROM users WHERE id = ?', uid))?.knowledge ?? ''
    },

    async writeKnowledge(text) {
      assertSize(text, MAX_KNOWLEDGE_BYTES, 'The knowledge base')
      await db.run('UPDATE users SET knowledge = ? WHERE id = ?', text, uid)
    },

    listPending: () =>
      db.all<PendingEntry & Row>('SELECT id, title, content, added_at AS addedAt, added_by AS addedBy FROM pending WHERE user_id = ? ORDER BY added_at', uid),

    async addPending(entry) {
      await db.run('INSERT INTO pending (user_id, id, title, content, added_at, added_by) VALUES (?, ?, ?, ?, ?, ?)', uid, entry.id, entry.title, entry.content, entry.addedAt, entry.addedBy)
    },

    async removePending(id) {
      await db.run('DELETE FROM pending WHERE user_id = ? AND id = ?', uid, id)
    },

    async loadAi() {
      const row = await first<{ ai_base_url: string; ai_model: string; ai_key: string }>(db, 'SELECT ai_base_url, ai_model, ai_key FROM users WHERE id = ?', uid)
      return { baseUrl: row?.ai_base_url || DEFAULT_BASE_URL, model: row?.ai_model ?? '', apiKey: row ? await cipher.open(row.ai_key, uid) : '' }
    },

    async saveAi(ai) {
      await db.run('UPDATE users SET ai_base_url = ?, ai_model = ?, ai_key = ? WHERE id = ?', ai.baseUrl, ai.model, await cipher.seal(ai.apiKey, uid), uid)
    },

    listTokens: () =>
      db.all<AgentToken & Row>('SELECT id, name, created_at AS createdAt, last_used_at AS lastUsedAt FROM tokens WHERE user_id = ? ORDER BY created_at', uid),

    async addToken(token) {
      await db.run('INSERT INTO tokens (hash, user_id, id, name, created_at) VALUES (?, ?, ?, ?, ?)', token.hash, uid, token.id, token.name, token.createdAt)
    },

    async removeToken(id) {
      await db.run('DELETE FROM tokens WHERE user_id = ? AND id = ?', uid, id)
    },
  }
}
