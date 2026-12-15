import { useRef } from 'react'
import { useTilt } from './effects'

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

export function Showcase() {
  const stage = useRef<HTMLElement>(null)
  const subject = useRef<HTMLDivElement>(null)
  useTilt(stage, subject)

  return (
    <section className="band showcase" ref={stage}>
      <p className="eyebrow" data-reveal>
        The workspace
      </p>
      <h2 data-reveal>LaTeX on the left. The PDF on the right.</h2>
      <div className="mock" ref={subject} aria-hidden="true">
        {mock}
      </div>
    </section>
  )
}
