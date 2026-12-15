import { BorderBeam } from 'border-beam'
import { LogoMark } from '../components/icons'
import { BRAND_PATHS, EVEN_ODD_BRANDS } from './brands'

const LINES = [
  { kind: 'user', text: 'Tailor my resume for this Backend Engineer role at Acme.' },
  { kind: 'call', text: 'read_knowledge_base' },
  { kind: 'call', text: 'tailor_resume' },
  { kind: 'result', text: 'Created "Acme - Backend Engineer", a one page PDF' },
  { kind: 'user', text: 'Nice. Save the rate limiter we just built to my knowledge base.' },
  { kind: 'call', text: 'add_to_knowledge_base' },
  { kind: 'result', text: 'Saved. It waits for your review in Atelier.' },
]
const AGENTS = ['Devin', 'Claude', 'Cursor', 'OpenAI', 'Gemini']
const STORES = [
  { name: 'Knowledge base', detail: 'read, search, add for review' },
  { name: 'Resumes', detail: 'list, read, tailor to a job' },
  { name: 'PDFs', detail: 'compiled and linked back' },
]

export const agentDemo = (
  <div className="agent-demo" aria-hidden="true">
    <div className="mock-bar">
      <i />
      <i />
      <i />
      <span>Your agent</span>
    </div>
    <ol>
      {LINES.map((line, index) => (
        <li key={index} className={line.kind} style={{ animationDelay: `${0.3 + index * 0.6}s` }}>
          {line.text}
        </li>
      ))}
    </ol>
  </div>
)

export const agentHub = (
  <div className="hub" data-reveal aria-hidden="true">
    <div className="hub-agents">
      {AGENTS.map((name, index) => (
        <span key={name} style={{ animationDelay: `${index * -1.1}s` }}>
          <svg viewBox="0 0 24 24" fill="currentColor" fillRule={EVEN_ODD_BRANDS.has(name) ? 'evenodd' : undefined}>
            <path d={BRAND_PATHS[name]} />
          </svg>
          {name}
        </span>
      ))}
    </div>
    <i className="hub-wire" />
    <BorderBeam size="md" theme="dark" colorVariant="sunset" duration={5}>
      <div className="hub-core">
        <LogoMark />
        <strong>Atelier MCP</strong>
        <span>your token, checked on every call</span>
      </div>
    </BorderBeam>
    <i className="hub-wire" />
    <div className="hub-stores">
      {STORES.map((store) => (
        <span key={store.name}>
          <strong>{store.name}</strong>
          {store.detail}
        </span>
      ))}
    </div>
  </div>
)
