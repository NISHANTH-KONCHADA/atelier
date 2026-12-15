import type { ResumeMeta } from '../../shared/types.ts'
import { HttpError } from './errors.ts'
import type { Store } from './platform.ts'

export const MASTER_ID = 'master'

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,80}$/
const MAX_FOLDER_LENGTH = 40

export function assertId(id: string): void {
  if (!ID_PATTERN.test(id)) throw new HttpError(400, 'Invalid resume id')
}

export function uniqueId(name: string, taken: Set<string>): string {
  const now = new Date()
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-/, '').slice(0, 48).replace(/-$/, '')
  const base = slug ? `${day}-${slug}` : day
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}-${n}`
    if (!taken.has(id)) return id
  }
}

export async function resolveFolder(store: Store, name: string, ignore?: string): Promise<string> {
  const wanted = name.replace(/\s+/g, ' ').trim().slice(0, MAX_FOLDER_LENGTH)
  const key = wanted.toLowerCase()
  const match = wanted ? (await store.listResumes()).find((resume) => resume.folder !== ignore && resume.folder.toLowerCase() === key) : undefined
  return match ? match.folder : wanted
}

export async function renameFolder(store: Store, from: string, to: string): Promise<void> {
  if (!from) throw new HttpError(400, 'Choose a folder to rename')
  const target = await resolveFolder(store, to, from)
  const members = (await store.listResumes()).filter((resume) => resume.folder === from)
  await Promise.all(members.map(({ id }) => store.updateResume(id, { folder: target })))
}

export async function duplicateResume(store: Store, id: string): Promise<ResumeMeta> {
  const source = await store.getResume(id)
  return store.createResume({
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
