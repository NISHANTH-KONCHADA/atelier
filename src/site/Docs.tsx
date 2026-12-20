import type { ReactNode } from 'react'
import { useHashScroll, useSite } from './effects'
import { mcpConfig } from './mcp'
import { SiteFooter, SiteNav } from './SiteChrome'
import './site.css'

interface Section {
  id: string
  title: string
  body: ReactNode
}

const sections = (hosted: boolean): Section[] => [
  {
    id: 'start',
    title: 'Getting started',
    body: (
      <ol>
        <li>Open the app and select <strong>Master resume</strong>. Replace the starter text with your own LaTeX. The PDF on the right follows as you type.</li>
        <li>Open <strong>Knowledge base</strong> and write down everything you have done, in as much detail as you like.</li>
        <li>Open <strong>Settings</strong> (the sliders icon) and connect an AI model.</li>
        <li>Press <strong>Tailor to a job</strong>, paste a job posting, and review the resume it writes.</li>
      </ol>
    ),
  },
  {
    id: 'master',
    title: 'The master resume',
    body: (
      <>
        <p>The master is your main resume and the template every tailored resume starts from. Atelier keeps its layout and only changes the content.</p>
        <p>It saves as you type. With <strong>Auto</strong> on it also recompiles when you stop typing; otherwise press <code>Ctrl+S</code>. If the LaTeX has an error, open <strong>Problems</strong> and click the error to jump to its line. The PDF keeps showing the last version that compiled.</p>
        <p>To find where something comes from, select it in the PDF: double-click a word or drag across a phrase, and the editor jumps to that place in the LaTeX and highlights it.</p>
        <p>Lines that start with <code>%</code> are comments. Content you park in a comment is still available to the AI, which may bring it back when it fits a job.</p>
      </>
    ),
  },
  {
    id: 'knowledge',
    title: 'The knowledge base',
    body: (
      <>
        <p>One page for everything true about you: every project, skill, internship and result. It does not have to fit on a page, so be generous with detail, numbers and links.</p>
        <p>When you tailor a resume, the AI reads the job posting, the resume you start from and this page, and it may only use facts written in one of those two places. Write facts the way you want them quoted.</p>
      </>
    ),
  },
  {
    id: 'tailor',
    title: 'Tailoring to a job',
    body: (
      <>
        <p>Paste the full job posting. Company, role, folder and extra instructions are optional. Atelier then rewrites the resume for that job, compiles it, fixes LaTeX errors it caused, and tries to keep it to the same number of pages as the original. The result is saved as a new resume; the one you started from is not changed.</p>
        <p>Always review before you send:</p>
        <ul>
          <li><strong>AI notes</strong> list what changed, which keywords were matched, and which requirements you cannot honestly cover.</li>
          <li><strong>Check before sending</strong> appears at the top of the notes when a number or link in the new resume is in neither your resume nor your knowledge base.</li>
          <li><strong>Changes</strong> highlights every difference from the resume it started from.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'more',
    title: 'More resumes',
    body: (
      <p>Press <strong>New resume</strong> under the search box to add a resume you write yourself. It starts from the starter template or as a copy of any resume you already have. This is useful for a second base resume, for example one per field. When you tailor, <strong>Start from</strong> lets you pick which resume the AI works from.</p>
    ),
  },
  {
    id: 'share',
    title: 'Sharing a resume',
    body: (
      <p>On the hosted site, press <strong>Share</strong> above the PDF to create a public link to that resume. Anyone with the link can view and download the PDF without signing in, which is what application forms that ask for a resume link need. The link always shows the latest compiled version. Only that PDF is public: its LaTeX, your other resumes and your knowledge base stay private. Press <strong>Shared</strong> and then <strong>Turn off link</strong> to make it stop working; creating a link again gives a new address.</p>
    ),
  },
  {
    id: 'folders',
    title: 'Folders',
    body: (
      <p>Hover a resume and click the folder icon to move it; typing a new name creates the folder. Hover a folder name and click the pencil to rename it. Renaming to an existing name merges the two, and an empty name removes the folder but keeps its resumes.</p>
    ),
  },
  {
    id: 'model',
    title: 'Connecting an AI model',
    body: (
      <>
        <p>In Settings, choose a provider, paste your API key, press <strong>Load models</strong>, pick one and press <strong>Save and test</strong>. The test tells you how long the model took to answer.</p>
        <p>If a model is slow, reports high demand, or says a quota is exceeded, pick another model from the list. Smaller, faster models are usually enough for tailoring, and free plans often exclude the largest ones.</p>
        <p>{hosted ? 'Your key is stored encrypted in your account' : 'Your key is stored on your computer'} and is only sent to the provider you chose.</p>
      </>
    ),
  },
  {
    id: 'agents',
    title: 'Connecting an agent',
    body: (
      <>
        <p>Atelier includes an MCP server, so agents such as Devin, Claude or Cursor can work with your record. In Settings, open <strong>Agent access</strong>, create a token, and add this to the agent's MCP configuration:</p>
        <pre className="code-card">{mcpConfig('atl_your_token')}</pre>
        <p>A connected agent can read and search your knowledge base, list and read your resumes, and tailor a resume from a job posting using your AI model. It can also write a resume itself and save it to Atelier, in a folder you name; numbers and links it did not get from you are flagged in that resume's notes.</p>
        <p>It can also save new entries, such as a project you just built together. Those wait under <strong>To review</strong> on the Knowledge base page and are not used in any resume until you accept them. Revoke a token to cut an agent off.</p>
      </>
    ),
  },
  {
    id: 'data',
    title: 'Your data',
    body: (
      <p>
        {hosted
          ? 'Your resumes, knowledge base and settings are stored in your account and are visible only to you. In Settings, open Account to download everything as one file, sign out, or delete the account with all its data.'
          : 'Resumes and the knowledge base are plain files in the data folder next to the app. Each resume has its own folder with resume.tex and resume.pdf, and deleted resumes are moved to data/resumes/.trash. Your API key and agent tokens live in ~/.config/atelier.'}
      </p>
    ),
  },
]

export function Docs() {
  const { hosted, needsSignIn } = useSite()
  const list = sections(hosted)
  useHashScroll()

  return (
    <div className="site">
      <SiteNav needsSignIn={needsSignIn} active="docs" />
      <div className="docs">
        <nav className="docs-nav" aria-label="Docs">
          {list.map((section) => (
            <a key={section.id} href={`#${section.id}`}>
              {section.title}
            </a>
          ))}
        </nav>
        <main className="docs-body">
          <h1>How to use Atelier</h1>
          <p className="hero-lead">A master resume, a knowledge base, and a new resume for every job.</p>
          {list.map((section) => (
            <section key={section.id} id={section.id}>
              <h2>{section.title}</h2>
              {section.body}
            </section>
          ))}
        </main>
      </div>
      <SiteFooter />
    </div>
  )
}
