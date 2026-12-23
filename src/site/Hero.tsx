import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from '../router'
import { Backdrop } from './Backdrop'
import { BRAND_PATHS, EVEN_ODD_BRANDS } from './brands'
import { prefersStillness } from './effects'

interface Props {
  start: string
  startLabel: string
}

interface Stat {
  glyph: string
  label: string
  count?: number
  text?: string
}

const AGENTS = ['Devin', 'Claude', 'Cursor']
const STATS: Stat[] = [
  { glyph: '{}', count: 7, label: 'Agent tools' },
  { glyph: '*', count: 4, label: 'AI providers built in' },
  { glyph: '$', text: '$0', label: 'Free to use' },
  { glyph: '#', text: 'MIT', label: 'Open source' },
]
const COUNT_MS = 1500
const COUNT_DELAY_MS = 520
const STAT_STAGGER_SECONDS = 0.08

const delay = (seconds: number) => ({ '--d': `${seconds}s` }) as CSSProperties

function Count({ to, wait }: { to: number; wait: number }) {
  const [shown, setShown] = useState(() => (prefersStillness() ? to : 0))

  useEffect(() => {
    if (prefersStillness()) return
    let frame = 0
    const start = performance.now() + wait
    const step = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - start) / COUNT_MS))
      setShown(Math.round(to * (1 - (1 - progress) ** 3)))
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [to, wait])

  return <>{shown}</>
}

export function Hero({ start, startLabel }: Props) {
  return (
    <section className="hero">
      <Backdrop />
      <div className="hero-copy">
        <div className="trust anim" style={delay(0.05)}>
          {AGENTS.map((name) => (
            <span key={name} className="trust-logo">
              <svg viewBox="0 0 24 24" fill="currentColor" fillRule={EVEN_ODD_BRANDS.has(name) ? 'evenodd' : undefined} aria-hidden="true">
                <path d={BRAND_PATHS[name]} />
              </svg>
            </span>
          ))}
          <span className="trust-pill">Connects to your AI agents over MCP</span>
        </div>
        <h1 className="headline">
          <span>Resumes,</span>
          <span>Made To Measure</span>
        </h1>
        <p className="hero-lead anim" style={delay(0.28)}>
          Keep one record of everything you have done. For every job, Atelier cuts a resume from it and shows you exactly what it changed.
        </p>
        <Link href={start} className="cta anim" style={delay(0.4)}>
          {startLabel}
        </Link>
        <a
          className="hero-github anim"
          style={delay(0.5)}
          href="https://github.com/NISHANTH-KONCHADA/atelier"
          target="_blank"
          rel="noreferrer"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d={BRAND_PATHS.GitHub} />
          </svg>
          GitHub
        </a>
      </div>
      <ul className="stats">
        {STATS.map((stat, index) => (
          <li key={stat.label} className="anim" style={delay(0.5 + index * STAT_STAGGER_SECONDS)}>
            <span className="stat-glyph" aria-hidden="true">
              {stat.glyph}
            </span>
            <strong>{stat.count === undefined ? stat.text : <Count to={stat.count} wait={COUNT_DELAY_MS + index * 90} />}</strong>
            <span>{stat.label}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
