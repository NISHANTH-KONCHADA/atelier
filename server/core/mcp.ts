import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { z } from 'zod'
import type { TailorEvent } from '../../shared/types.ts'
import { HttpError } from './errors.ts'
import type { Platform, Store } from './platform.ts'
import { MASTER_ID } from './resumes.ts'
import { tailor } from './tailor.ts'
import { authenticate } from './tokens.ts'

interface ToolResult {
  [key: string]: unknown
  content: { type: 'text'; text: string }[]
  isError?: boolean
}

const VERSION = '0.1.0'
const MAX_SEARCH_RESULTS = 8
const MAX_PENDING = 100
const READ_ONLY = { readOnlyHint: true }
const INSTRUCTIONS =
  "Atelier holds the user's resumes and their knowledge base: a first-hand record of their projects, skills and experience. " +
  'Read the knowledge base before writing anything about the user, and treat it and their resumes as the only source of facts about them. ' +
  'Entries you add wait for the user to review them in Atelier and are not used in resumes until accepted, so record only what the user did or told you.'

const pageCount = (pages: number | null): string => (pages === 1 ? '1 page' : `${pages ?? 'unknown'} pages`)

const reply = (text: string): ToolResult => ({ content: [{ type: 'text', text }] })

async function attempt(task: () => Promise<string>): Promise<ToolResult> {
  try {
    return reply(await task())
  } catch (error) {
    return { ...reply(error instanceof Error ? error.message : 'Something went wrong'), isError: true }
  }
}

function searchSections(knowledge: string, query: string): string[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  const byHeading = knowledge.split(/\n(?=#{1,6} )/)
  const sections = byHeading.length > 1 ? byHeading : knowledge.split(/\n\s*\n/)
  return sections
    .map((section) => ({ section: section.trim(), hits: terms.filter((term) => section.toLowerCase().includes(term)).length }))
    .filter(({ section, hits }) => section !== '' && hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, MAX_SEARCH_RESULTS)
    .map(({ section }) => section)
}

function createServer(platform: Platform, store: Store, agent: string, origin: string): McpServer {
  const server = new McpServer({ name: 'atelier', version: VERSION }, { instructions: INSTRUCTIONS })
  const pdfUrl = (id: string): string => `${origin}/api/resumes/${id}/pdf`

  server.registerTool(
    'read_knowledge_base',
    {
      title: 'Read knowledge base',
      description: "Returns the user's whole knowledge base: what they have written about their projects, skills and experience.",
      annotations: READ_ONLY,
    },
    () => attempt(async () => (await store.readKnowledge()).trim() || 'The knowledge base is empty.'),
  )

  server.registerTool(
    'search_knowledge_base',
    {
      title: 'Search knowledge base',
      description: 'Returns the sections of the knowledge base that mention the given words, best match first.',
      inputSchema: { query: z.string().min(1).describe('Words to look for, for example "kubernetes" or "payments api"') },
      annotations: READ_ONLY,
    },
    ({ query }) =>
      attempt(async () => {
        const sections = searchSections(await store.readKnowledge(), query)
        return sections.length > 0 ? sections.join('\n\n---\n\n') : `Nothing in the knowledge base mentions "${query}".`
      }),
  )

  server.registerTool(
    'add_to_knowledge_base',
    {
      title: 'Add to knowledge base',
      description:
        'Saves a new entry about the user, such as a project you just built together. It waits for the user to review it in Atelier and is used in resumes only after they accept it.',
      inputSchema: {
        title: z.string().min(1).max(120).describe('Short name for the entry, for example the project name'),
        content: z
          .string()
          .min(1)
          .max(20_000)
          .describe('The facts, as plain text or Markdown: what it is, what the user did, tools, results, links. Do not embellish.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    ({ title, content }) =>
      attempt(async () => {
        if ((await store.listPending()).length >= MAX_PENDING) {
          throw new HttpError(409, 'Too many entries are waiting for review. Ask the user to review them in Atelier first.')
        }
        await store.addPending({ id: crypto.randomUUID(), title: title.trim(), content: content.trim(), addedAt: new Date().toISOString(), addedBy: agent })
        return `Saved "${title.trim()}" for the user's review. It is used in resumes only after they accept it on the Knowledge base page in Atelier.`
      }),
  )

  server.registerTool(
    'list_resumes',
    {
      title: 'List resumes',
      description: "Lists the user's resumes with their ids, folders and whether they compile.",
      annotations: READ_ONLY,
    },
    () =>
      attempt(async () => {
        const resumes = await store.listResumes()
        const summary = resumes.map(({ id, name, company, role, folder, createdAt, build }) => ({
          id,
          name,
          company,
          role,
          folder,
          createdAt,
          compiles: build?.ok ?? null,
          pages: build?.pages ?? null,
        }))
        return JSON.stringify(summary, null, 2)
      }),
  )

  server.registerTool(
    'get_resume',
    {
      title: 'Get resume',
      description:
        'Returns one resume: its LaTeX source, a link to the PDF, and for tailored resumes the job description and notes on what was changed.',
      inputSchema: { id: z.string().describe('Resume id from list_resumes. The main resume is "master".') },
      annotations: READ_ONLY,
    },
    ({ id }) =>
      attempt(async () => {
        const resume = await store.getResume(id)
        return [
          `Name: ${resume.name}`,
          resume.folder && `Folder: ${resume.folder}`,
          resume.hasPdf ? `PDF: ${pdfUrl(resume.id)}` : 'PDF: not compiled yet',
          `\n--- LaTeX ---\n${resume.tex}`,
          resume.notes && `\n--- Notes on changes ---\n${resume.notes}`,
          resume.jobDescription && `\n--- Job description ---\n${resume.jobDescription}`,
        ]
          .filter(Boolean)
          .join('\n')
      }),
  )

  server.registerTool(
    'tailor_resume',
    {
      title: 'Tailor resume to a job',
      description:
        "Writes a new resume for one job from the user's resume and knowledge base, using the AI model set up in Atelier, and compiles it to PDF. Takes up to a few minutes. Never invents facts; gaps are listed in the notes.",
      inputSchema: {
        job_description: z.string().min(1).describe('The full text of the job posting'),
        company: z.string().optional().describe('Company name, if the posting does not make it clear'),
        role: z.string().optional().describe('Job title, if the posting does not make it clear'),
        folder: z.string().optional().describe('Folder to file the new resume in'),
        instructions: z.string().optional().describe('Extra guidance from the user, for example "lead with the AWS project"'),
        source_id: z.string().optional().describe('Resume to start from. Defaults to the master resume.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    },
    (args, extra) =>
      attempt(async () => {
        const progressToken = extra._meta?.progressToken
        const outcome: { done?: Extract<TailorEvent, { type: 'done' }> } = {}
        let steps = 0
        await tailor(
          platform,
          store,
          {
            sourceId: args.source_id ?? MASTER_ID,
            jobDescription: args.job_description,
            company: args.company ?? '',
            role: args.role ?? '',
            folder: args.folder ?? '',
            instructions: args.instructions ?? '',
          },
          (event) => {
            if (event.type === 'done') outcome.done = event
            if (event.type !== 'step' || progressToken === undefined) return
            const progress = { progressToken, progress: ++steps, message: event.message }
            void extra.sendNotification({ method: 'notifications/progress', params: progress }).catch(() => {})
          },
          extra.signal,
        )
        if (!outcome.done) throw new Error('Tailoring did not finish.')
        const resume = await store.getResume(outcome.done.id)
        return [
          `Created "${resume.name}" with id ${resume.id}${resume.folder ? ` in folder "${resume.folder}"` : ''}.`,
          resume.build?.ok ? `PDF (${pageCount(resume.build.pages)}): ${pdfUrl(resume.id)}` : 'The PDF does not compile yet.',
          outcome.done.warning && `Warning: ${outcome.done.warning}`,
          resume.notes && `\n${resume.notes}`,
          '\nUse get_resume to read the LaTeX.',
        ]
          .filter(Boolean)
          .join('\n')
      }),
  )

  return server
}

function refuse(status: number, message: string, headers: Record<string, string>): Response {
  return new Response(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

export async function handleMcp(platform: Platform, request: Request): Promise<Response> {
  if (request.method !== 'POST') return refuse(405, 'Use POST for this endpoint.', { Allow: 'POST' })
  const agent = await authenticate(platform, request)
  if (!agent) {
    return refuse(401, 'Missing or invalid token. Create one in Atelier under Settings, Agent access.', { 'WWW-Authenticate': 'Bearer' })
  }
  const server = createServer(platform, platform.storeFor(agent.user), agent.token.name, new URL(request.url).origin)
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined })
  await server.connect(transport)
  return transport.handleRequest(request)
}
