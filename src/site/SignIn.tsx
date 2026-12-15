import { LogoMark } from '../components/icons'
import { Link } from '../router'
import { useAccounts } from './effects'
import './site.css'

const PROVIDERS = [
  { name: 'GitHub', href: '/auth/github' },
  { name: 'Google', href: '/auth/google' },
]

export function SignIn() {
  const accounts = useAccounts()

  return (
    <div className="site sign-in">
      <div className="aurora" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <main className="sign-in-card">
        <Link href="/" className="site-brand">
          <LogoMark /> Atelier
        </Link>
        {accounts ? (
          <>
            <h1>Sign in</h1>
            <p>Your resumes and knowledge base are private to your account.</p>
            {PROVIDERS.map((provider) => (
              <a key={provider.name} href={provider.href} className="button large wide">
                Continue with {provider.name}
              </a>
            ))}
          </>
        ) : (
          <>
            <h1>No sign-in needed</h1>
            <p>This copy of Atelier runs on your own computer, and everything in it is already yours. Accounts arrive with the hosted version.</p>
            <Link href="/app" className="button primary large wide">
              Open Atelier
            </Link>
          </>
        )}
        <Link href="/docs" className="sign-in-help">
          How Atelier works
        </Link>
      </main>
    </div>
  )
}
