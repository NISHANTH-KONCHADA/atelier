import type { AgentToken, BuildInfo, PendingEntry, ResumeDoc, ResumeMeta } from '../../shared/types.ts'

export type Bytes = Uint8Array<ArrayBuffer>

export interface User {
  id: string
  name: string
}

export interface AiConfig {
  baseUrl: string
  model: string
  apiKey: string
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

export interface StoredToken extends AgentToken {
  hash: string
}

export interface CompileOutput {
  ok: boolean
  pages: number | null
  output: string
  pdf: Bytes | null
}

export interface Store {
  listResumes(): Promise<ResumeMeta[]>
  getResume(id: string): Promise<ResumeDoc>
  createResume(input: NewResume): Promise<ResumeMeta>
  updateResume(id: string, patch: ResumePatch): Promise<ResumeMeta>
  removeResume(id: string): Promise<void>
  getPdf(id: string): Promise<Bytes | null>
  putPdf(id: string, pdf: Bytes): Promise<void>
  setShare(id: string, token: string | null): Promise<void>
  readKnowledge(): Promise<string>
  writeKnowledge(text: string): Promise<void>
  listPending(): Promise<PendingEntry[]>
  addPending(entry: PendingEntry): Promise<void>
  removePending(id: string): Promise<void>
  loadAi(): Promise<AiConfig>
  saveAi(ai: AiConfig): Promise<void>
  listTokens(): Promise<AgentToken[]>
  addToken(token: StoredToken): Promise<void>
  removeToken(id: string): Promise<void>
}

export interface Platform {
  accounts: boolean
  engine: string | null
  starterTex: string
  userFor(request: Request): Promise<User | null>
  storeFor(user: User): Store
  findToken(hash: string): Promise<{ user: User; token: AgentToken } | null>
  findShare(token: string): Promise<{ user: User; id: string } | null>
  compile(tex: string): Promise<CompileOutput>
}
