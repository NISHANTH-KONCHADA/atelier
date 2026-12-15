import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import type { AiSettings, ResumeMeta, TailorRequest } from '../../shared/types'
import { api, errorText } from '../api'
import { countWords, MASTER_ID } from '../common'
import { Dialog } from './Dialog'
import { SparklesIcon } from './icons'

interface Props {
  resumes: ResumeMeta[]
  folders: string[]
  initialFolder: string
  ai: AiSettings
  onClose: () => void
  onDone: (id: string, warning: string | null) => void
  onSettings: () => void
}

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement

function sourcesHint(knowledge: { words: number; pending: number } | null): string {
  if (!knowledge) return 'Saved as a new resume.'
  const waiting = knowledge.pending > 0 ? ' Agent entries waiting for your review are not used.' : ''
  if (knowledge.words === 0) return `Your knowledge base is empty, so only the resume you start from is used.${waiting}`
  return `Draws on the resume you start from and your knowledge base (${knowledge.words} words).${waiting}`
}

export function TailorDialog({ resumes, folders, initialFolder, ai, onClose, onDone, onSettings }: Props) {
  const [form, setForm] = useState<TailorRequest>({
    sourceId: MASTER_ID,
    jobDescription: '',
    company: '',
    role: '',
    folder: initialFolder,
    instructions: '',
  })
  const [steps, setSteps] = useState<string[]>([])
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [knowledge, setKnowledge] = useState<{ words: number; pending: number } | null>(null)
  const request = useRef<AbortController | null>(null)
  const ready = ai.model !== ''

  useEffect(() => {
    let live = true
    api.knowledge().then(
      ({ text, pending }) => live && setKnowledge({ words: countWords(text), pending: pending.length }),
      () => {},
    )
    return () => {
      live = false
      request.current?.abort()
    }
  }, [])

  const bind = (key: keyof TailorRequest) => ({
    value: form[key],
    disabled: running,
    onChange: (event: ChangeEvent<Field>) => setForm((current) => ({ ...current, [key]: event.target.value })),
  })

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const controller = new AbortController()
    request.current = controller
    setRunning(true)
    setError(null)
    setSteps([])
    try {
      await api.tailor(
        form,
        (update) => {
          if (update.type === 'step') setSteps((current) => [...current, update.message])
          else if (update.type === 'error') setError(update.message)
          else onDone(update.id, update.warning)
        },
        controller.signal,
      )
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorText(failure))
    } finally {
      setRunning(false)
    }
  }

  return (
    <Dialog title="Tailor to a job" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {ready ? null : (
          <p className="notice">
            Connect an AI model first.{' '}
            <button type="button" className="link" onClick={onSettings}>
              Open settings
            </button>
          </p>
        )}
        <label className="field">
          <span>Job description</span>
          <textarea required rows={9} placeholder="Paste the full job posting" {...bind('jobDescription')} />
        </label>
        <div className="row">
          <label className="field">
            <span>
              Company <em>optional</em>
            </span>
            <input type="text" placeholder="Read from the posting if empty" {...bind('company')} />
          </label>
          <label className="field">
            <span>
              Role <em>optional</em>
            </span>
            <input type="text" placeholder="Read from the posting if empty" {...bind('role')} />
          </label>
        </div>
        <div className="row">
          <label className="field">
            <span>Start from</span>
            <select {...bind('sourceId')}>
              {resumes.map((resume) => (
                <option key={resume.id} value={resume.id}>
                  {resume.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>
              Folder <em>optional</em>
            </span>
            <input type="text" list="tailor-folders" maxLength={40} placeholder="Pick one or type a new name" {...bind('folder')} />
          </label>
        </div>
        <datalist id="tailor-folders">
          {folders.map((folder) => (
            <option key={folder} value={folder} />
          ))}
        </datalist>
        <label className="field">
          <span>
            Extra instructions <em>optional</em>
          </span>
          <input type="text" placeholder="e.g. lead with the AWS project" {...bind('instructions')} />
        </label>
        {steps.length > 0 ? (
          <ol className="steps">
            {steps.map((step, index) => (
              <li key={index} className={running && index === steps.length - 1 ? 'current' : undefined}>
                {step}
              </li>
            ))}
          </ol>
        ) : null}
        {error ? <p className="notice bad">{error}</p> : null}
        <footer className="dialog-foot">
          <span className="hint">{sourcesHint(knowledge)}</span>
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={running || !ready}>
            <SparklesIcon /> {running ? 'Working…' : 'Tailor resume'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
