import fs from 'node:fs/promises'
import path from 'node:path'
import type { PendingEntry, ResumeDoc, ResumeMeta } from '../../shared/types.ts'
import { HttpError } from '../core/errors.ts'
import type { Bytes, NewResume, ResumePatch } from '../core/platform.ts'
import { assertId, MASTER_ID, uniqueId } from '../core/resumes.ts'

export const ROOT = path.resolve(import.meta.dirname, '..', '..')

const DATA_DIR = path.resolve(process.env.ATELIER_DATA ?? path.join(ROOT, 'data'))
const RESUMES_DIR = path.join(DATA_DIR, 'resumes')
const KNOWLEDGE_FILE = path.join(DATA_DIR, 'knowledge.md')
const INBOX_FILE = path.join(DATA_DIR, 'knowledge-inbox.json')
const TEMPLATE_FILE = path.join(ROOT, 'templates', 'master.tex')
const SHARE_FILE = 'share.txt'

const tails = new Map<string, Promise<unknown>>()

export function serial<T>(key: string, task: () => Promise<T>): Promise<T> {
  const run = (tails.get(key) ?? Promise.resolve()).then(task, task)
  tails.set(key, run)
  return run
}

function resumeDir(id: string): string {
  assertId(id)
  return path.join(RESUMES_DIR, id)
}

const file = (id: string, name: string) => path.join(resumeDir(id), name)

const readText = (p: string): Promise<string | null> => fs.readFile(p, 'utf8').catch(() => null)

async function writeOptional(id: string, name: string, text: string | undefined): Promise<void> {
  if (text !== undefined) await fs.writeFile(file(id, name), text)
}

async function readMeta(id: string): Promise<ResumeMeta | null> {
  const raw = await readText(file(id, 'meta.json'))
  if (raw) {
    const stored = JSON.parse(raw) as Omit<ResumeMeta, 'id' | 'folder'> & { folder?: string }
    return { ...stored, folder: stored.folder ?? '', id }
  }
  const stat = await fs.stat(file(id, 'resume.tex')).catch(() => null)
  if (!stat) return null
  return {
    id,
    name: id === MASTER_ID ? 'Master resume' : id,
    company: '',
    role: '',
    folder: '',
    sourceId: null,
    createdAt: stat.birthtime.toISOString(),
    updatedAt: stat.mtime.toISOString(),
    build: null,
  }
}

async function writeMeta({ id, ...meta }: ResumeMeta): Promise<void> {
  await fs.writeFile(file(id, 'meta.json'), JSON.stringify(meta, null, 2) + '\n')
}

export async function ensureMaster(): Promise<void> {
  await fs.mkdir(resumeDir(MASTER_ID), { recursive: true })
  if ((await readText(file(MASTER_ID, 'resume.tex'))) === null) await fs.copyFile(TEMPLATE_FILE, file(MASTER_ID, 'resume.tex'))
}

export async function listResumes(): Promise<ResumeMeta[]> {
  const entries = await fs.readdir(RESUMES_DIR, { withFileTypes: true })
  const metas = await Promise.all(entries.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((entry) => readMeta(entry.name).catch(() => null)))
  return metas
    .filter((meta) => meta !== null)
    .sort((a, b) => (a.id === MASTER_ID ? -1 : b.id === MASTER_ID ? 1 : b.createdAt.localeCompare(a.createdAt)))
}

export async function getResume(id: string): Promise<ResumeDoc> {
  const dir = resumeDir(id)
  const [meta, tex, baseTex, jobDescription, notes, shareToken, hasPdf] = await Promise.all([
    readMeta(id),
    readText(path.join(dir, 'resume.tex')),
    readText(path.join(dir, 'base.tex')),
    readText(path.join(dir, 'job.md')),
    readText(path.join(dir, 'notes.md')),
    readText(path.join(dir, SHARE_FILE)),
    fs.stat(path.join(dir, 'resume.pdf')).then(() => true, () => false),
  ])
  if (!meta || tex === null) throw new HttpError(404, 'Resume not found')
  return { ...meta, tex, baseTex, jobDescription: jobDescription ?? '', notes: notes ?? '', hasPdf, shareToken: shareToken?.trim() || null }
}

export async function createResume(input: NewResume): Promise<ResumeMeta> {
  const id = uniqueId(input.name, new Set(await fs.readdir(RESUMES_DIR)))
  const now = new Date().toISOString()
  const meta: ResumeMeta = {
    id,
    name: input.name,
    company: input.company ?? '',
    role: input.role ?? '',
    folder: input.folder ?? '',
    sourceId: input.sourceId,
    createdAt: now,
    updatedAt: now,
    build: null,
  }
  await fs.mkdir(resumeDir(id))
  await Promise.all([
    writeMeta(meta),
    writeOptional(id, 'resume.tex', input.tex),
    writeOptional(id, 'base.tex', input.baseTex),
    writeOptional(id, 'job.md', input.jobDescription || undefined),
    writeOptional(id, 'notes.md', input.notes || undefined),
  ])
  return meta
}

export function updateResume(id: string, patch: ResumePatch): Promise<ResumeMeta> {
  return serial(`meta:${id}`, async () => {
    const meta = await readMeta(id)
    if (!meta) throw new HttpError(404, 'Resume not found')
    await Promise.all([writeOptional(id, 'resume.tex', patch.tex), writeOptional(id, 'notes.md', patch.notes)])
    const next: ResumeMeta = {
      ...meta,
      name: patch.name?.trim() || meta.name,
      folder: patch.folder ?? meta.folder,
      build: patch.build ?? meta.build,
      updatedAt: patch.tex === undefined ? meta.updatedAt : new Date().toISOString(),
    }
    await writeMeta(next)
    return next
  })
}

export async function removeResume(id: string): Promise<void> {
  const trash = path.join(RESUMES_DIR, '.trash')
  await fs.mkdir(trash, { recursive: true })
  await fs.rename(resumeDir(id), path.join(trash, `${id}-${Date.now()}`)).catch(() => {
    throw new HttpError(404, 'Resume not found')
  })
}

export const getPdf = (id: string): Promise<Bytes | null> => fs.readFile(file(id, 'resume.pdf')).catch(() => null)

export const putPdf = (id: string, pdf: Bytes): Promise<void> => fs.writeFile(file(id, 'resume.pdf'), pdf)

export async function setShare(id: string, token: string | null): Promise<void> {
  if (!(await readMeta(id))) throw new HttpError(404, 'Resume not found')
  await (token ? fs.writeFile(file(id, SHARE_FILE), token) : fs.rm(file(id, SHARE_FILE), { force: true }))
}

export async function findShare(token: string): Promise<string | null> {
  for (const { id } of await listResumes()) {
    if ((await readText(file(id, SHARE_FILE)))?.trim() === token) return id
  }
  return null
}

export const readKnowledge = async (): Promise<string> => (await readText(KNOWLEDGE_FILE)) ?? ''

export const writeKnowledge = (text: string): Promise<void> => serial('knowledge', () => fs.writeFile(KNOWLEDGE_FILE, text))

export async function listPending(): Promise<PendingEntry[]> {
  const raw = await readText(INBOX_FILE)
  return raw ? (JSON.parse(raw) as PendingEntry[]) : []
}

const writePending = (entries: PendingEntry[]): Promise<void> => fs.writeFile(INBOX_FILE, JSON.stringify(entries, null, 2) + '\n')

export const addPending = (entry: PendingEntry): Promise<void> => serial('inbox', async () => writePending([...(await listPending()), entry]))

export const removePending = (id: string): Promise<void> =>
  serial('inbox', async () => writePending((await listPending()).filter((entry) => entry.id !== id)))
