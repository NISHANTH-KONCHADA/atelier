import { useRef } from 'react'
import { Link } from '../router'
import { useTilt } from './effects'

interface Props {
  start: string
  startLabel: string
}

const CODE_LINES = [42, 78, 64, 0, 52, 88, 71, 60, 0, 46, 82, 58]
const PAPER_LINES = [
  { width: 92, moved: false },
  { width: 84, moved: true },
  { width: 76, moved: false },
  { width: 88, moved: true },
  { width: 70, moved: false },
  { width: 80, moved: true },
]

const mock = (
  <>
    <div className="mock-bar">
      <i />
      <i />
      <i />
      <span>Acme, Backend Engineer</span>
    </div>
    <div className="mock-body">
      <div className="mock-side">
        <b />
        <span />
        <span className="active" />
        <span />
        <span />
      </div>
      <div className="mock-code">
        {CODE_LINES.map((width, index) => <span key={index} className={width === 0 ? 'blank' : undefined} style={{ width: `${width}%` }} />)}
      </div>
      <div className="mock-paper">
        <b />
        <em />
        <hr />
        {PAPER_LINES.slice(0, 3).map((line, index) => (
          <span key={index} className={line.moved ? 'moved' : undefined} style={{ width: `${line.width}%`, animationDelay: `${index * 0.5}s` }} />
        ))}
        <hr />
        {PAPER_LINES.slice(3).map((line, index) => (
          <span key={index} className={line.moved ? 'moved' : undefined} style={{ width: `${line.width}%`, animationDelay: `${1.5 + index * 0.5}s` }} />
        ))}
      </div>
    </div>
    <div className="mock-job">
      <strong>Job description</strong>
      <span />
      <span />
      <span />
    </div>
    <div className="mock-note">
      <strong>6 changes</strong> 2 gaps listed
    </div>
  </>
)

export function Hero({ start, startLabel }: Props) {
  const stage = useRef<HTMLElement>(null)
  const subject = useRef<HTMLDivElement>(null)
  useTilt(stage, subject)

  return (
    <section className="hero" ref={stage}>
      <div className="aurora" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <svg className="thread" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path pathLength={1} d="M-20 300 C 180 120, 320 380, 520 250 S 860 90, 1220 210" />
      </svg>
      <div className="hero-copy">
        <p className="eyebrow">LaTeX resumes, tailored by AI, checked by you</p>
        <h1>
          Resumes, <em>made to measure.</em>
        </h1>
        <p className="hero-lead">
          Write down everything you have done, once. For every job, Atelier cuts a resume from it, compiles the PDF, and shows you exactly
          what it changed. It may only use what you wrote.
        </p>
        <div className="hero-actions">
          <Link href={start} className="button primary large">
            {startLabel}
          </Link>
          <Link href="/docs" className="button large">
            How to use it
          </Link>
        </div>
      </div>
      <div className="mock" ref={subject} aria-hidden="true">
        {mock}
      </div>
    </section>
  )
}
