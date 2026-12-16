import { Link } from '../router'
import { trackSpotlight, useActiveSection, useHashScroll, useReveal, useSite } from './effects'
import { agentDemo, agentHub } from './AgentDemo'
import { Hero } from './Hero'
import { mcpConfig } from './mcp'
import { Showcase } from './Showcase'
import { SiteFooter, SiteNav } from './SiteChrome'
import './site.css'

const STEPS = [
  {
    title: 'Write it all down once',
    body: 'Keep your master resume in LaTeX and a knowledge base beside it: every project, skill and result, in as much detail as you like.',
  },
  {
    title: 'Paste the job',
    body: 'Atelier reads the posting, picks what fits from your record, rewrites the resume for that role and compiles the PDF.',
  },
  {
    title: 'Check it, then send it',
    body: 'Every change is highlighted against your original. Requirements you cannot honestly cover are listed as gaps instead of being papered over.',
  },
]

const FEATURES = [
  {
    title: 'Only what you wrote',
    body: 'The model may use your resume and your knowledge base, nothing else. Any number or link it cannot trace back to them is flagged before you send.',
  },
  {
    title: 'Your LaTeX, your layout',
    body: 'Bring the template you already use. Atelier changes the content and leaves the preamble and the look alone.',
  },
  {
    title: 'Editor and PDF, side by side',
    body: 'Edit on the left and the PDF on the right follows as you type. Select text in the PDF and the editor jumps to it. Errors point to the line that caused them.',
  },
  {
    title: 'One resume per job, kept tidy',
    body: 'Each tailored resume keeps its job description and its notes. Folders group them by role, company or season.',
  },
  {
    title: 'Your own AI model',
    body: 'Use Gemini, OpenAI, OpenRouter, Groq or any OpenAI-compatible endpoint with your own key.',
  },
  {
    title: 'Plain files, open source',
    body: 'Resumes are ordinary .tex and .pdf files in a folder you own. The code is MIT licensed.',
  },
]

const TOOLS = ['read_knowledge_base', 'search_knowledge_base', 'add_to_knowledge_base', 'list_resumes', 'get_resume', 'tailor_resume', 'save_resume']

const NAV_SECTIONS = ['how', 'agents'] as const

export function Landing() {
  const section = useActiveSection(NAV_SECTIONS)
  const { needsSignIn } = useSite()
  const start = needsSignIn ? '/login' : '/app'
  const startLabel = needsSignIn ? 'Get started' : 'Open Atelier'
  useReveal()
  useHashScroll()

  return (
    <div className="site">
      <SiteNav needsSignIn={needsSignIn} active={section ?? 'home'} />
      <Hero start={start} startLabel={startLabel} />
      <Showcase />

      <section className="band" id="how">
        <p className="eyebrow" data-reveal>
          How it works
        </p>
        <h2 data-reveal>One record of you. A resume cut for each job.</h2>
        <ol className="steps-row">
          {STEPS.map((step, index) => (
            <li key={step.title} data-reveal style={{ transitionDelay: `${index * 90}ms` }}>
              <span className="step-number">{index + 1}</span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="band" onPointerMove={trackSpotlight}>
        <p className="eyebrow" data-reveal>
          What you get
        </p>
        <h2 data-reveal>Built for resumes you can stand behind.</h2>
        <div className="cards">
          {FEATURES.map((feature, index) => (
            <article key={feature.title} className="card" data-reveal style={{ transitionDelay: `${(index % 3) * 90}ms` }}>
              <h3>{feature.title}</h3>
              <p>{feature.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="band split" id="agents">
        <div data-reveal>
          <p className="eyebrow">For agents</p>
          <h2>Your record, available to every agent you use.</h2>
          <p className="band-lead">
            Atelier includes an MCP server. Connect Devin, Claude, Cursor or any other MCP client, and it can read what you have
            done, save what you just built together, and tailor a resume when you hand it a job posting.
          </p>
          <p className="band-lead">
            What an agent adds waits for your approval. It does not reach a resume until you have read it.
          </p>
          <ul className="tool-list">
            {TOOLS.map((tool) => (
              <li key={tool}>{tool}</li>
            ))}
          </ul>
        </div>
        <div className="agent-stack" data-reveal style={{ transitionDelay: '120ms' }}>
          {agentDemo}
          <pre className="code-card">{mcpConfig('atl_your_token')}</pre>
        </div>
        {agentHub}
      </section>

      <section className="band closing" data-reveal>
        <h2>Start with the resume you already have.</h2>
        <div className="hero-actions">
          <Link href={start} className="cta">
            {startLabel}
          </Link>
          <Link href="/docs" className="button large">
            Read the docs
          </Link>
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}
