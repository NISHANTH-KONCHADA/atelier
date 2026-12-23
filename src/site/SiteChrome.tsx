import { LogoMark } from '../components/icons'
import { Link } from '../router'

interface NavProps {
  needsSignIn: boolean
  active: 'home' | 'how' | 'agents' | 'docs'
}

export function SiteNav({ needsSignIn, active }: NavProps) {
  return (
    <header className="site-nav">
      <Link href="/" className="nav-logo" aria-label="Atelier home">
        <LogoMark />
      </Link>
      <nav aria-label="Site">
        <Link href="/" aria-current={active === 'home' ? 'page' : undefined}>
          Home
        </Link>
        <a href="/#how" aria-current={active === 'how' ? 'location' : undefined}>
          How it works
        </a>
        <a href="/#agents" aria-current={active === 'agents' ? 'location' : undefined}>
          For agents
        </a>
        <Link href="/docs" aria-current={active === 'docs' ? 'page' : undefined}>
          Docs
        </Link>
      </nav>
      <Link href={needsSignIn ? '/login' : '/app'} className="nav-action">
        {needsSignIn ? 'Sign in' : 'Open Atelier'}
      </Link>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <span className="site-brand">
        <LogoMark /> Atelier
      </span>
      <span>Resumes made to measure. Open source under the MIT license.</span>
      <span className="site-links">
        <a href="https://github.com/NISHANTH-KONCHADA/atelier" target="_blank" rel="noreferrer">
          GitHub
        </a>
        <Link href="/docs">Docs</Link>
      </span>
    </footer>
  )
}
