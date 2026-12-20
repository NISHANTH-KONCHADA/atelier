export interface BuildInfo {
  ok: boolean
  pages: number | null
  at: string
  ms: number
}

export interface Problem {
  line: number | null
  message: string
}

export interface CompileResult extends BuildInfo {
  errors: Problem[]
  warnings: Problem[]
  log: string
}

export interface ResumeMeta {
  id: string
  name: string
  company: string
  role: string
  folder: string
  sourceId: string | null
  createdAt: string
  updatedAt: string
  build: BuildInfo | null
}

export interface ResumeDoc extends ResumeMeta {
  tex: string
  baseTex: string | null
  jobDescription: string
  notes: string
  hasPdf: boolean
  shareToken: string | null
}

export interface SharedResume {
  name: string
}

export interface AiSettings {
  baseUrl: string
  model: string
  hasKey: boolean
}

export interface AppInfo {
  engine: string | null
  ai: AiSettings
  mcpUrl: string
  pendingKnowledge: number
  accounts: boolean
  user: { name: string } | null
}

export interface TailorRequest {
  sourceId: string
  jobDescription: string
  company: string
  role: string
  folder: string
  instructions: string
}

export type TailorEvent =
  | { type: 'step'; message: string }
  | { type: 'done'; id: string; warning: string | null }
  | { type: 'error'; message: string }

export interface AgentToken {
  id: string
  name: string
  createdAt: string
  lastUsedAt: string | null
}

export interface PendingEntry {
  id: string
  title: string
  content: string
  addedAt: string
  addedBy: string
}

export interface Knowledge {
  text: string
  pending: PendingEntry[]
}
