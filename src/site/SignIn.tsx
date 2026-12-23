import { useEffect, useState, type FormEvent } from 'react'
import { api, errorText } from '../api'
import { LogoMark } from '../components/icons'
import { Link, navigate } from '../router'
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
      {state.providers.length > 0 ? (
        <p className="pw-divider">
          <span>or</span>
        </p>
      ) : null}
      <PasswordForm />
    </>
  )
}

function PasswordForm() {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (mode === 'up') await api.passwordSignup({ email, name, password })
      else await api.passwordLogin({ email, password })
      navigate('/app', true)
    } catch (problem) {
      setError(errorText(problem))
      setBusy(false)
    }
  }

  return (
    <form className="pw-form" onSubmit={submit}>
      <input type="email" required autoComplete="email" placeholder="Email" aria-label="Email" value={email} onChange={(event) => setEmail(event.target.value)} />
      {mode === 'up' ? (
        <input type="text" autoComplete="name" placeholder="Name (optional)" aria-label="Name" value={name} onChange={(event) => setName(event.target.value)} />
      ) : null}
      <input
        type="password"
        required
        minLength={mode === 'up' ? 8 : undefined}
        autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
        placeholder={mode === 'up' ? 'Password (8+ characters)' : 'Password'}
        aria-label="Password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      {error ? <p className="notice bad">{error}</p> : null}
      <button type="submit" className="button primary large wide" disabled={busy}>
        {busy ? 'One moment' : mode === 'up' ? 'Create account' : 'Sign in'}
      </button>
      <button
        type="button"
        className="pw-toggle"
        onClick={() => {
          setMode(mode === 'up' ? 'in' : 'up')
          setError('')
        }}
      >
        {mode === 'up' ? 'Have an account? Sign in' : 'New here? Create an account'}
      </button>
    </form>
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
        (loaded) => {
          if (!live) return
          if (loaded.signedIn) return navigate('/app', true)
          setState(loaded)
        },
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
