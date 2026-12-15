import { useEffect, useState } from 'react'
import { api } from '../api'
import { LogoMark } from '../components/icons'
import { Link } from '../router'
import './site.css'

interface State {
  accounts: boolean
  signedIn: boolean
  providers: string[]
}

const LOCAL: State = { accounts: false, signedIn: false, providers: [] }
const NAMES: Record<string, string> = { github: 'GitHub', google: 'Google' }

function Body({ state, failed }: { state: State; failed: boolean }) {
  if (!state.accounts) {
    return (
      <>
        <h1>No sign-in needed</h1>
        <p>This copy of Atelier runs on your own computer, and everything in it is already yours.</p>
        <Link href="/app" className="button primary large wide">
          Open Atelier
        </Link>
      </>
    )
  }
  if (state.signedIn) {
    return (
      <>
        <h1>Welcome back</h1>
        <p>You are already signed in.</p>
        <Link href="/app" className="button primary large wide">
          Open Atelier
        </Link>
      </>
    )
  }
  return (
    <>
      <h1>Sign in</h1>
      <p>Your resumes and knowledge base are private to your account. The first sign-in creates it.</p>
      {failed ? <p className="notice bad">That sign-in did not complete. Please try again.</p> : null}
      {state.providers.map((provider) => (
        <a key={provider} href={`/auth/${provider}`} className="button large wide">
          Continue with {NAMES[provider] ?? provider}
        </a>
      ))}
      {state.providers.length === 0 ? <p className="notice">Sign-in is not set up on this site yet.</p> : null}
    </>
  )
}

export function SignIn() {
  const [state, setState] = useState<State | null>(null)
  const failed = new URLSearchParams(window.location.search).has('failed')

  useEffect(() => {
    let live = true
    api
      .info()
      .then(async (info) => ({ accounts: info.accounts, signedIn: info.user !== null, providers: info.accounts ? await api.providers() : [] }))
      .then(
        (loaded) => live && setState(loaded),
        () => live && setState(LOCAL),
      )
    return () => {
      live = false
    }
  }, [])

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
        {state ? <Body state={state} failed={failed} /> : null}
        <Link href="/docs" className="sign-in-help">
          How Atelier works
        </Link>
      </main>
    </div>
  )
}
