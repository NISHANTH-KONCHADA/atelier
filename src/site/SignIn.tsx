import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, errorText } from '../api'
import { LogoMark } from '../components/icons'
import { Link, navigate } from '../router'
import { prefersStillness } from './effects'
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

type Mode = 'in' | 'up' | 'forgot' | 'reset'

const TITLES: Record<Mode, string> = { in: 'Sign in', up: 'Create account', forgot: 'Reset password', reset: 'Choose a new password' }

function PasswordForm() {
  const [mode, setMode] = useState<Mode>(() => (new URLSearchParams(window.location.search).get('reset') ? 'reset' : 'in'))
  const resetToken = new URLSearchParams(window.location.search).get('reset') ?? ''
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const switchMode = (next: Mode) => {
    setMode(next)
    setError('')
    setNotice('')
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (mode === 'up') await api.passwordSignup({ email, name, password })
      else if (mode === 'forgot') {
        await api.passwordForgot({ email })
        setNotice('If an account exists for that email, a reset link is on its way. It works for one hour.')
        setBusy(false)
        return
      } else if (mode === 'reset') await api.passwordReset({ token: resetToken, password })
      else await api.passwordLogin({ email, password })
      navigate('/app', true)
    } catch (problem) {
      setError(errorText(problem))
      setBusy(false)
    }
  }

  return (
    <form className="pw-form" onSubmit={submit}>
      <p className="pw-title">{TITLES[mode]}</p>
      {mode !== 'reset' ? (
        <input type="email" required autoComplete="email" placeholder="Email" aria-label="Email" value={email} onChange={(event) => setEmail(event.target.value)} />
      ) : null}
      {mode === 'up' ? (
        <input type="text" autoComplete="name" placeholder="Name (optional)" aria-label="Name" value={name} onChange={(event) => setName(event.target.value)} />
      ) : null}
      {mode !== 'forgot' ? (
        <input
          type="password"
          required
          minLength={mode === 'in' ? undefined : 8}
          autoComplete={mode === 'up' || mode === 'reset' ? 'new-password' : 'current-password'}
          placeholder={mode === 'in' ? 'Password' : 'New password (8+ characters)'}
          aria-label="Password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      ) : null}
      {error ? <p className="notice bad">{error}</p> : null}
      {notice ? <p className="notice ok">{notice}</p> : null}
      <button type="submit" className="button primary large wide" disabled={busy}>
        {busy ? 'One moment' : mode === 'up' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : mode === 'reset' ? 'Save new password' : 'Sign in'}
      </button>
      {mode === 'in' ? (
        <>
          <button type="button" className="pw-toggle" onClick={() => switchMode('up')}>
            New here? Create an account
          </button>
          <button type="button" className="pw-toggle" onClick={() => switchMode('forgot')}>
            Forgot password?
          </button>
        </>
      ) : null}
      {mode === 'up' ? (
        <button type="button" className="pw-toggle" onClick={() => switchMode('in')}>
          Have an account? Sign in
        </button>
      ) : null}
      {mode === 'forgot' ? (
        <button type="button" className="pw-toggle" onClick={() => switchMode('in')}>
          Back to sign in
        </button>
      ) : null}
      {mode === 'reset' ? (
        <button type="button" className="pw-toggle" onClick={() => switchMode('forgot')}>
          Request a new link
        </button>
      ) : null}
    </form>
  )
}

export function SignIn() {
  const [state, setState] = useState<State | null>(null)
  const page = useRef<HTMLDivElement>(null)
  const failed = new URLSearchParams(window.location.search).has('failed')

  useEffect(() => {
    const aurora = page.current?.querySelector<HTMLElement>('.aurora')
    if (!aurora || prefersStillness()) return
    const move = (event: PointerEvent) => {
      const x = event.clientX / window.innerWidth - 0.5
      const y = event.clientY / window.innerHeight - 0.5
      aurora.style.transform = `translate3d(${(-x * 36).toFixed(1)}px, ${(-y * 26).toFixed(1)}px, 0)`
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => window.removeEventListener('pointermove', move)
  }, [])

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
    <div className="site sign-in" ref={page}>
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
