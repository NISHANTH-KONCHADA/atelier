import { useEffect, useState, type FormEvent } from 'react'
import type { AgentToken } from '../../shared/types'
import { api, errorText } from '../api'

interface Props {
  mcpUrl: string
}

const COPIED_MS = 1500
const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

const configFor = (mcpUrl: string, token: string): string =>
  JSON.stringify({ mcpServers: { atelier: { url: mcpUrl, transport: 'http', headers: { Authorization: `Bearer ${token}` } } } }, null, 2)

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    window.setTimeout(() => setCopied(false), COPIED_MS)
  }

  return (
    <button type="button" className="button" onClick={copy}>
      {copied ? 'Copied' : label}
    </button>
  )
}

export function AgentAccess({ mcpUrl }: Props) {
  const [tokens, setTokens] = useState<AgentToken[]>([])
  const [name, setName] = useState('')
  const [fresh, setFresh] = useState<{ name: string; token: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    api.tokens().then(
      (list) => live && setTokens(list),
      (failure) => live && setError(errorText(failure)),
    )
    return () => {
      live = false
    }
  }, [])

  const create = async (event: FormEvent) => {
    event.preventDefault()
    try {
      const created = await api.createToken(name)
      setTokens((list) => [...list, created.info])
      setFresh({ name: created.info.name, token: created.token })
      setName('')
      setError(null)
    } catch (failure) {
      setError(errorText(failure))
    }
  }

  const revoke = async (id: string) => {
    try {
      await api.revokeToken(id)
      setTokens((list) => list.filter((token) => token.id !== id))
    } catch (failure) {
      setError(errorText(failure))
    }
  }

  return (
    <div className="form">
      <p className="lead">
        Agents such as Devin, Claude or Cursor can connect to Atelier over MCP. A connected agent can read your knowledge base and
        resumes, suggest additions for you to review, and tailor resumes with your AI model.
      </p>
      <div className="field">
        <label htmlFor="mcp-url">Server URL</label>
        <span className="inline">
          <input id="mcp-url" type="text" readOnly value={mcpUrl} />
          <CopyButton text={mcpUrl} label="Copy" />
        </span>
      </div>
      <form className="field" onSubmit={create}>
        <label htmlFor="token-name">New token</label>
        <span className="inline">
          <input
            id="token-name"
            type="text"
            required
            maxLength={40}
            placeholder="Name the agent, e.g. Devin on my laptop"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <button type="submit" className="button primary">
            Create token
          </button>
        </span>
      </form>
      {fresh ? (
        <div className="reveal">
          <p>
            <strong>Token for {fresh.name}.</strong> Copy it now. It is not shown again.
          </p>
          <span className="inline">
            <input type="text" readOnly aria-label="Token" value={fresh.token} />
            <CopyButton text={fresh.token} label="Copy" />
          </span>
          <p>Most agents accept an MCP config like this one.</p>
          <pre className="snippet">{configFor(mcpUrl, fresh.token)}</pre>
          <CopyButton text={configFor(mcpUrl, fresh.token)} label="Copy config" />
        </div>
      ) : null}
      {error ? <p className="notice bad">{error}</p> : null}
      {tokens.length > 0 ? (
        <ul className="tokens">
          {tokens.map((token) => (
            <li key={token.id}>
              <span className="token-name">{token.name}</span>
              <span className="token-meta">
                Created {day.format(new Date(token.createdAt))},{' '}
                {token.lastUsedAt ? `last used ${day.format(new Date(token.lastUsedAt))}` : 'never used'}
              </span>
              <button type="button" className="button" onClick={() => revoke(token.id)}>
                Revoke
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="panel-empty">No agent can connect until you create a token.</p>
      )}
    </div>
  )
}
