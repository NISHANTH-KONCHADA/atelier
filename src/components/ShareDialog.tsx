import { useState } from 'react'
import { api, errorText } from '../api'
import { CopyButton } from './AgentAccess'
import { Dialog } from './Dialog'

interface Props {
  id: string
  token: string | null
  onChange: (token: string | null) => void
  onClose: () => void
}

export function ShareDialog({ id, token, onChange, onClose }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const link = token ? `${window.location.origin}/share/${token}` : null

  const change = async (task: () => Promise<string | null>) => {
    setBusy(true)
    setError(null)
    try {
      onChange(await task())
    } catch (failure) {
      setError(errorText(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog title="Share this resume" onClose={onClose}>
      <div className="form">
        {link ? (
          <>
            <p className="lead">
              Anyone with this link can view and download this resume&apos;s PDF without signing in. It always shows the latest compiled
              version, under the resume&apos;s name.
            </p>
            <div className="field">
              <label htmlFor="share-link">Public link</label>
              <span className="inline">
                <input id="share-link" type="text" readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
                <CopyButton text={link} label="Copy" />
              </span>
            </div>
          </>
        ) : (
          <p className="lead">
            Create a public link to this resume&apos;s PDF, for application forms that ask for one. Only this PDF becomes public: its LaTeX,
            your other resumes and your knowledge base stay private.
          </p>
        )}
        {error ? <p className="notice bad">{error}</p> : null}
        <footer className="dialog-foot">
          <span className="hint">{link ? 'Turning the link off makes it stop working at once.' : 'You can turn the link off at any time.'}</span>
          {link ? (
            <>
              <button type="button" className="button" disabled={busy} onClick={() => change(() => api.unshare(id).then(() => null))}>
                Turn off link
              </button>
              <a className="button primary" href={link} target="_blank" rel="noreferrer">
                Open
              </a>
            </>
          ) : (
            <button type="button" className="button primary" disabled={busy} onClick={() => change(() => api.share(id).then((made) => made.token))}>
              Create public link
            </button>
          )}
        </footer>
      </div>
    </Dialog>
  )
}
