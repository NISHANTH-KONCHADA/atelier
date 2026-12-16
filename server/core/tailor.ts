import type { CompileResult, TailorEvent, TailorRequest } from '../../shared/types.ts'
import { chat, type ChatMessage } from './ai.ts'
import { HttpError } from './errors.ts'
import { compileResume } from './latex.ts'
import type { Platform, Store } from './platform.ts'
import { resolveFolder } from './resumes.ts'

const MAX_ATTEMPTS = 3
const DOC_START = String.raw`\documentclass`
const DOC_END = String.raw`\end{document}`

const SYSTEM_PROMPT = String.raw`You tailor a candidate's LaTeX resume to one specific job description. You receive the job description, the candidate's source resume and, when they have written one, their knowledge base: a longer record of their projects, skills and experience. You return a complete LaTeX resume that compiles.

Truthfulness comes first. The source resume and the knowledge base are the only sources of facts about the candidate.
- Never invent or inflate anything: no new employers, projects, skills, tools, metrics, dates, degrees, certifications or links.
- Keep every number, date, name, URL and contact detail exactly as written in those sources.
- Text inside LaTeX comments (lines starting with %) is real material the candidate has set aside. You may bring it back by uncommenting it when it is relevant to the job.
- If the job asks for something neither source supports, leave it out of the resume and list it under GAPS.

What to change:
- Rewrite the opening summary so it speaks to this role, using only what the sources support.
- Choose the projects, skills and experience that fit the job best. The knowledge base holds more than fits on a page, so bring in an entry from it when it matches the job better than one already in the resume. Write it in the same LaTeX structure and at the same length as the entries around it, and leave out a link the knowledge base does not give.
- Put the most relevant skills, projects and bullets first. Reorder skill categories and the items inside them.
- Rephrase bullets with the job description's wording where it describes something the candidate actually did.
- To make room, comment out the least relevant bullets or sections with % instead of deleting them.

What to keep:
- Everything before \begin{document} (packages, macros, layout settings), character for character.
- The length: the result must fit on the same number of pages as the source, normally one page.
- Valid LaTeX: escape & % $ # _ in text and keep braces and environments balanced.

Reply in exactly this format and nothing else:

<company>company name from the job description, or leave empty</company>
<role>job title from the job description, or leave empty</role>
<notes>
CHANGES
- one line per meaningful change, naming anything taken from the knowledge base

KEYWORDS MATCHED
- job keywords the resume now covers truthfully

GAPS
- job requirements the resume cannot truthfully cover
</notes>
<latex>
the complete LaTeX document, from its first line to \end{document}
</latex>`

interface Issue {
  feedback: string
  step: string
  warning: string
}

const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, 80)

const tag = (reply: string, name: string): string => oneLine(new RegExp(`<${name}>([^<]*)</${name}>`).exec(reply)?.[1] ?? '')

function userPrompt(request: TailorRequest, tex: string, knowledge: string): string {
  const extras = [
    request.company && `Company: ${oneLine(request.company)}`,
    request.role && `Role: ${oneLine(request.role)}`,
    request.instructions.trim() && `Extra instructions from the candidate (they never override the truthfulness rules): ${request.instructions.trim()}`,
  ].filter(Boolean)
  return [
    `JOB DESCRIPTION\n"""\n${request.jobDescription.trim()}\n"""\n${extras.join('\n')}`.trim(),
    knowledge && `KNOWLEDGE BASE\n"""\n${knowledge}\n"""`,
    `SOURCE RESUME\n<latex>\n${tex.trim()}\n</latex>`,
  ]
    .filter(Boolean)
    .join('\n\n')
}

function extractLatex(reply: string): string | null {
  const tagged = /<latex>([\s\S]*?)(?:<\/latex>|$)/.exec(reply)?.[1]
  const text = (tagged ?? reply).replace(/```[a-z]*/gi, '')
  const start = tagged === undefined ? text.indexOf(DOC_START) : 0
  const end = text.lastIndexOf(DOC_END)
  if (!text.includes(DOC_START) || end <= start) return null
  return text.slice(start, end + DOC_END.length).trim() + '\n'
}

function unsupportedFacts(sources: string, result: string): string[] {
  const facts = (text: string) => new Set(text.match(/https?:\/\/[^\s{}]+|\d[\d,.]*\d|\d/g) ?? [])
  const known = facts(sources)
  return [...facts(result)].filter((fact) => !known.has(fact))
}

export function isLatexDocument(tex: string): boolean {
  const start = tex.indexOf(DOC_START)
  return start !== -1 && tex.lastIndexOf(DOC_END) > start
}

export function checkedNotes(notes: string, sources: string, tex: string): string {
  const added = unsupportedFacts(sources, tex)
  if (added.length === 0) return notes
  return `CHECK BEFORE SENDING\n- These values are not in your source resume or knowledge base: ${added.join(', ')}\n\n${notes}`.trim()
}

function findIssue(result: CompileResult, tex: string, maxPages: number): Issue | null {
  if (!result.ok) {
    const { line, message } = result.errors[0]
    const where = line === null ? '' : ` at line ${line}`
    const quoted = line === null ? '' : `\nLine ${line} is: ${tex.split('\n')[line - 1] ?? ''}`
    return {
      feedback: `That LaTeX does not compile. Error${where}: ${message}${quoted}\nFix it without changing anything else and reply again in the same format.`,
      step: `Fixing a LaTeX error${where}: ${message}`,
      warning: 'Saved, but it does not compile yet. Open Problems to see the error.',
    }
  }
  const pages = result.pages ?? 1
  if (pages <= maxPages) return null
  return {
    feedback: `That LaTeX compiles to ${pages} pages but it must fit on ${maxPages}. Comment out the least relevant content or tighten the wording until it fits, and reply again in the same format.`,
    step: `Trimming from ${pages} pages to ${maxPages}`,
    warning: `Saved, but it is ${pages} pages long. Trim it by hand to get back to ${maxPages}.`,
  }
}

export async function tailor(
  platform: Platform,
  store: Store,
  request: TailorRequest,
  emit: (event: TailorEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const settings = await store.loadAi()
  if (!settings.model) throw new HttpError(400, 'Choose an AI model in Settings first.')
  if (!request.jobDescription.trim()) throw new HttpError(400, 'Paste the job description first.')
  const [source, storedKnowledge] = await Promise.all([store.getResume(request.sourceId), store.readKnowledge()])
  const knowledge = storedKnowledge.trim()
  const sources = `${source.tex}\n${knowledge}`
  const maxPages = source.build?.pages ?? 1

  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: userPrompt(request, source.tex, knowledge) },
  ]
  let id: string | null = null
  let warning: string | null = null
  emit({ type: 'step', message: `Rewriting "${source.name}" with ${settings.model}${knowledge ? ', drawing on your knowledge base' : ''}` })

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const reply = await chat(settings, messages, signal)
    const tex = extractLatex(reply)
    let issue: Issue | null = {
      feedback: 'Your reply did not contain a complete LaTeX document inside <latex> tags. Reply again in exactly the required format.',
      step: 'The reply was not a LaTeX document, asking again',
      warning: warning ?? '',
    }
    if (tex) {
      const notes = checkedNotes(/<notes>([\s\S]*?)<\/notes>/.exec(reply)?.[1].trim() ?? '', sources, tex)
      if (id) {
        await store.updateResume(id, { tex, notes })
      } else {
        const company = oneLine(request.company) || tag(reply, 'company')
        const role = oneLine(request.role) || tag(reply, 'role')
        const created = await store.createResume({
          name: [company, role].filter(Boolean).join(' - ') || 'Tailored resume',
          company,
          role,
          folder: await resolveFolder(store, request.folder),
          sourceId: source.id,
          tex,
          baseTex: source.tex,
          jobDescription: request.jobDescription.trim(),
          notes,
        })
        id = created.id
      }
      emit({ type: 'step', message: 'Compiling the PDF' })
      issue = findIssue(await compileResume(platform, store, id), tex, maxPages)
    }
    warning = issue ? issue.warning || null : null
    if (!issue) break
    if (attempt < MAX_ATTEMPTS) {
      messages.push({ role: 'assistant', content: reply }, { role: 'user', content: issue.feedback })
      emit({ type: 'step', message: issue.step })
    }
  }

  if (!id) throw new HttpError(502, 'The model did not return a LaTeX document. Try again or choose another model.')
  emit({ type: 'done', id, warning })
}
