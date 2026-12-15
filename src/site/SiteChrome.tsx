import { LogoMark } from '../components/icons'
import { Link } from '../router'

export function SiteNav({ needsSignIn }: { needsSignIn: boolean }) {
  return (
    <header className="site-nav">
      <Link href="/" className="site-brand">
        <LogoMark /> Atelier
      </Link>
      <nav aria-label="Site">
        <a href="/#how">How it works</a>
        <a href="/#agents">For agents</a>
        <Link href="/docs">Docs</Link>
      </nav>
      <Link href={needsSignIn ? '/login' : '/app'} className="button primary">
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
      <Link href="/docs">Docs</Link>
    </footer>
  )
}
