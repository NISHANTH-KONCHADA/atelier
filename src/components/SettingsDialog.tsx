import { useState, type FormEvent } from 'react'
import type { AiSettings } from '../../shared/types'
import { api, errorText } from '../api'
import { AccountPanel } from './AccountPanel'
import { AgentAccess } from './AgentAccess'
import { Dialog } from './Dialog'

interface FormProps {
  ai: AiSettings
  hosted: boolean
  onClose: () => void
  onSaved: (ai: AiSettings) => void
}

interface Props extends Omit<FormProps, 'hosted'> {
  mcpUrl: string
  account: { name: string } | null
}

type Tab = 'ai' | 'agents' | 'account'

interface Message {
  text: string
  tone: 'ok' | 'bad'
}

const CUSTOM = 'custom'
const PROVIDERS = [
  { name: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', keys: 'https://aistudio.google.com/apikey' },
  { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', keys: 'https://platform.openai.com/api-keys' },
  { name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', keys: 'https://openrouter.ai/keys' },
  { name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', keys: 'https://console.groq.com/keys' },
]

function AiForm({ ai, hosted, onClose, onSaved }: FormProps) {
  const [baseUrl, setBaseUrl] = useState(ai.baseUrl)
  const [custom, setCustom] = useState(() => !PROVIDERS.some((provider) => provider.baseUrl === ai.baseUrl))
  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState(ai.model)
  const [models, setModels] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Message | null>(null)

  const provider = custom ? undefined : PROVIDERS.find((candidate) => candidate.baseUrl === baseUrl)
  const keySaved = ai.hasKey && baseUrl === ai.baseUrl
  const form = { baseUrl, apiKey, model }

  const chooseProvider = (value: string) => {
    setCustom(value === CUSTOM)
    setBaseUrl(value === CUSTOM ? '' : value)
    setModel('')
    setModels([])
    setMessage(null)
  }

  const run = async (task: () => Promise<Message>) => {
    setBusy(true)
    setMessage(null)
    setMessage(await task().catch((error): Message => ({ text: errorText(error), tone: 'bad' })))
    setBusy(false)
  }

  const loadModels = () =>
    run(async () => {
      const found = (await api.models(form)).models
      setModels(found)
      return { text: `${found.length} models found. Pick one in the Model field.`, tone: 'ok' }
    })

  const save = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      const saved = await api.saveSettings(form)
      onSaved(saved.ai)
      setApiKey('')
      return saved.error ? { text: saved.error, tone: 'bad' } : { text: `Connected. The model answered in ${saved.seconds.toFixed(1)} seconds.`, tone: 'ok' }
    })
  }

  return (
    <form className="form" onSubmit={save}>
      <label className="field">
        <span>Provider</span>
        <select value={custom ? CUSTOM : baseUrl} onChange={(event) => chooseProvider(event.target.value)}>
          {PROVIDERS.map((option) => (
            <option key={option.baseUrl} value={option.baseUrl}>
              {option.name}
            </option>
          ))}
          <option value={CUSTOM}>Other (OpenAI-compatible)</option>
        </select>
      </label>
      {custom ? (
        <label className="field">
          <span>Base URL</span>
          <input type="url" required placeholder="http://localhost:11434/v1" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} />
        </label>
      ) : null}
      <label className="field">
        <span>
          API key{' '}
          {provider ? (
            <a href={provider.keys} target="_blank" rel="noreferrer">
              Get a key
            </a>
          ) : null}
        </span>
        <input
          type="password"
          autoComplete="off"
          placeholder={keySaved ? 'Saved. Leave empty to keep it.' : 'Paste your API key'}
          value={apiKey}
          onChange={(event) => setApiKey(event.target.value)}
        />
      </label>
      <div className="field">
        <label htmlFor="model">Model</label>
        <span className="inline">
          <input id="model" type="text" required list="model-options" placeholder="Load the list or type a model id" value={model} onChange={(event) => setModel(event.target.value)} />
          <button type="button" className="button" disabled={busy} onClick={loadModels}>
            Load models
          </button>
        </span>
        <datalist id="model-options">
          {models.map((id) => (
            <option key={id} value={id} />
          ))}
        </datalist>
      </div>
      {message ? <p className={`notice ${message.tone}`}>{message.text}</p> : null}
      <footer className="dialog-foot">
        <span className="hint">
          {hosted
            ? 'The key is stored encrypted in your account and is only sent to this provider.'
            : 'The key stays on this computer, outside the project folder, and is only sent to this provider.'}
        </span>
        <button type="button" className="button" onClick={onClose}>
          Close
        </button>
        <button type="submit" className="button primary" disabled={busy}>
          {busy ? 'Checking…' : 'Save and test'}
        </button>
      </footer>
    </form>
  )
}

export function SettingsDialog({ ai, mcpUrl, account, onClose, onSaved }: Props) {
  const [tab, setTab] = useState<Tab>('ai')
  return (
    <Dialog title="Settings" onClose={onClose}>
      <div className="tabs dialog-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'ai'} className={tab === 'ai' ? 'tab active' : 'tab'} onClick={() => setTab('ai')}>
          AI model
        </button>
        <button type="button" role="tab" aria-selected={tab === 'agents'} className={tab === 'agents' ? 'tab active' : 'tab'} onClick={() => setTab('agents')}>
          Agent access
        </button>
        {account ? (
          <button type="button" role="tab" aria-selected={tab === 'account'} className={tab === 'account' ? 'tab active' : 'tab'} onClick={() => setTab('account')}>
            Account
          </button>
        ) : null}
      </div>
      {tab === 'ai' ? <AiForm ai={ai} hosted={account !== null} onClose={onClose} onSaved={onSaved} /> : null}
      {tab === 'agents' ? <AgentAccess mcpUrl={mcpUrl} /> : null}
      {tab === 'account' && account ? <AccountPanel name={account.name} /> : null}
    </Dialog>
  )
}
