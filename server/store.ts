import fs from 'node:fs/promises'
import path from 'node:path'
import type { BuildInfo, PendingEntry, ResumeDoc, ResumeMeta } from '../shared/types.ts'

export const ROOT = path.resolve(import.meta.dirname, '..')
export const MASTER_ID = 'master'

const DATA_DIR = path.resolve(process.env.ATELIER_DATA ?? path.join(ROOT, 'data'))
const RESUMES_DIR = path.join(DATA_DIR, 'resumes')
const KNOWLEDGE_FILE = path.join(DATA_DIR, 'knowledge.md')
const INBOX_FILE = path.join(DATA_DIR, 'knowledge-inbox.json')
const TEMPLATE_FILE = path.join(ROOT, 'templates', 'master.tex')
const MAX_PENDING = 100
const MAX_FOLDER_LENGTH = 40
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,80}$/

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export interface NewResume {
  name: string
  company?: string
  role?: string
  folder?: string
  sourceId: string | null
  tex: string
  baseTex?: string
  jobDescription?: string
  notes?: string
}

export interface ResumePatch {
  tex?: string
  name?: string
  folder?: string
  notes?: string
  build?: BuildInfo
}

const tails = new Map<string, Promise<unknown>>()

export function serial<T>(key: string, task: () => Promise<T>): Promise<T> {
  const run = (tails.get(key) ?? Promise.resolve()).then(task, task)
  tails.set(key, run)
  return run
}

export function resumeDir(id: string): string {
  if (!ID_PATTERN.test(id)) throw new HttpError(400, 'Invalid resume id')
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

async function newId(name: string): Promise<string> {
  const now = new Date()
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-/, '').slice(0, 48).replace(/-$/, '')
  const base = slug ? `${day}-${slug}` : day
  const taken = new Set(await fs.readdir(RESUMES_DIR))
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}-${n}`
    if (!taken.has(id)) return id
  }
}

export async function ensureMaster(): Promise<void> {
  await fs.mkdir(resumeDir(MASTER_ID), { recursive: true })
  if ((await readText(file(MASTER_ID, 'resume.tex'))) === null) await fs.copyFile(TEMPLATE_FILE, file(MASTER_ID, 'resume.tex'))
}

export async function listResumes(): Promise<ResumeMeta[]> {
  const entries = await fs.readdir(RESUMES_DIR, { withFileTypes: true })
  const metas = await Promise.all(entries.filter((e) => e.isDirectory() && ID_PATTERN.test(e.name)).map((e) => readMeta(e.name)))
  return metas
    .filter((m) => m !== null)
    .sort((a, b) => (a.id === MASTER_ID ? -1 : b.id === MASTER_ID ? 1 : b.createdAt.localeCompare(a.createdAt)))
}

export async function getResume(id: string): Promise<ResumeDoc> {
  const dir = resumeDir(id)
  const [meta, tex, baseTex, jobDescription, notes, hasPdf] = await Promise.all([
    readMeta(id),
    readText(path.join(dir, 'resume.tex')),
    readText(path.join(dir, 'base.tex')),
    readText(path.join(dir, 'job.md')),
    readText(path.join(dir, 'notes.md')),
    fs.stat(path.join(dir, 'resume.pdf')).then(() => true, () => false),
  ])
  if (!meta || tex === null) throw new HttpError(404, 'Resume not found')
  return { ...meta, tex, baseTex, jobDescription: jobDescription ?? '', notes: notes ?? '', hasPdf }
}

export async function createResume(input: NewResume): Promise<ResumeMeta> {
  const id = await newId(input.name)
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

export async function duplicateResume(id: string): Promise<ResumeMeta> {
  const source = await getResume(id)
  return createResume({
    name: `${source.name} copy`,
    company: source.company,
    role: source.role,
    folder: source.folder,
    sourceId: id,
    tex: source.tex,
    baseTex: source.tex,
    jobDescription: source.jobDescription,
  })
}

export function updateResume(id: string, patch: ResumePatch): Promise<ResumeMeta> {
  return serial(`meta:${id}`, async () => {
    const meta = await readMeta(id)
    if (!meta) throw new HttpError(404, 'Resume not found')
    await Promise.all([writeOptional(id, 'resume.tex', patch.tex), writeOptional(id, 'notes.md', patch.notes)])
    const next: ResumeMeta = {
      ...meta,
      name: patch.name?.trim() || meta.name,
      folder: id === MASTER_ID || patch.folder === undefined ? meta.folder : patch.folder,
      build: patch.build ?? meta.build,
      updatedAt: patch.tex === undefined ? meta.updatedAt : new Date().toISOString(),
    }
    await writeMeta(next)
    return next
  })
}

export async function resolveFolder(name: string, ignore?: string): Promise<string> {
  const wanted = name.replace(/\s+/g, ' ').trim().slice(0, MAX_FOLDER_LENGTH)
  const key = wanted.toLowerCase()
  const match = wanted ? (await listResumes()).find((resume) => resume.folder !== ignore && resume.folder.toLowerCase() === key) : undefined
  return match ? match.folder : wanted
}

export async function renameFolder(from: string, to: string): Promise<void> {
  if (!from) throw new HttpError(400, 'Choose a folder to rename')
  const target = await resolveFolder(to, from)
  const members = (await listResumes()).filter((resume) => resume.folder === from)
  await Promise.all(members.map(({ id }) => updateResume(id, { folder: target })))
}

export const readKnowledge = async (): Promise<string> => (await readText(KNOWLEDGE_FILE)) ?? ''

export const writeKnowledge = (text: string): Promise<void> => serial('knowledge', () => fs.writeFile(KNOWLEDGE_FILE, text))

export async function listPending(): Promise<PendingEntry[]> {
  const raw = await readText(INBOX_FILE)
  return raw ? (JSON.parse(raw) as PendingEntry[]) : []
}

const writePending = (entries: PendingEntry[]): Promise<void> => fs.writeFile(INBOX_FILE, JSON.stringify(entries, null, 2) + '\n')

export function addPending(title: string, content: string, addedBy: string): Promise<PendingEntry> {
  return serial('inbox', async () => {
    const entries = await listPending()
    if (entries.length >= MAX_PENDING) throw new HttpError(409, 'Too many entries are waiting for review. Ask the user to review them in Atelier first.')
    const entry: PendingEntry = { id: crypto.randomUUID(), title, content, addedAt: new Date().toISOString(), addedBy }
    await writePending([...entries, entry])
    return entry
  })
}

export function removePending(id: string): Promise<void> {
  return serial('inbox', async () => writePending((await listPending()).filter((entry) => entry.id !== id)))
}

export async function removeResume(id: string): Promise<void> {
  if (id === MASTER_ID) throw new HttpError(400, 'The master resume cannot be deleted')
  const trash = path.join(RESUMES_DIR, '.trash')
  await fs.mkdir(trash, { recursive: true })
  await fs.rename(resumeDir(id), path.join(trash, `${id}-${Date.now()}`))
}
