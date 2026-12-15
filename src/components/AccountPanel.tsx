import { useState } from 'react'
import { api, errorText } from '../api'

interface Props {
  name: string
}

export function AccountPanel({ name }: Props) {
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const leave = (task: () => Promise<unknown>) => {
    task().then(
      () => window.location.assign('/'),
      (failure) => setError(errorText(failure)),
    )
  }

  return (
    <div className="form">
      <p className="lead">
        Signed in as <strong>{name}</strong>. Your resumes, knowledge base and settings are stored in this account and are visible only to
        you.
      </p>
      <div className="account-row">
        <span>Download everything you have stored as one file.</span>
        <a className="button" href="/api/account/export" download>
          Export my data
        </a>
      </div>
      <div className="account-row">
        <span>Sign out on this device.</span>
        <button type="button" className="button" onClick={() => leave(api.signOut)}>
          Sign out
        </button>
      </div>
      <div className="account-row">
        <span>Delete your account with all its resumes, knowledge and settings. This cannot be undone.</span>
        {confirming ? (
          <span className="inline">
            <button type="button" className="button danger" onClick={() => leave(api.deleteAccount)}>
              Delete everything
            </button>
            <button type="button" className="button" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </span>
        ) : (
          <button type="button" className="button" onClick={() => setConfirming(true)}>
            Delete account
          </button>
        )}
      </div>
      {error ? <p className="notice bad">{error}</p> : null}
    </div>
  )
}
