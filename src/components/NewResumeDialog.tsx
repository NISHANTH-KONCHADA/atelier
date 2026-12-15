import { useState, type FormEvent } from 'react'
import type { ResumeMeta } from '../../shared/types'
import { Dialog } from './Dialog'

interface Props {
  resumes: ResumeMeta[]
  folders: string[]
  onClose: () => void
  onCreate: (input: { name: string; sourceId: string; folder: string }) => void
}

export function NewResumeDialog({ resumes, folders, onClose, onCreate }: Props) {
  const [name, setName] = useState('')
  const [sourceId, setSourceId] = useState('')
  const [folder, setFolder] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onCreate({ name, sourceId, folder })
  }

  return (
    <Dialog title="New resume" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>Name</span>
          <input type="text" required maxLength={80} placeholder="e.g. Data engineering resume" value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <div className="row">
          <label className="field">
            <span>Start from</span>
            <select value={sourceId} onChange={(event) => setSourceId(event.target.value)}>
              <option value="">Starter template</option>
              {resumes.map((resume) => (
                <option key={resume.id} value={resume.id}>
                  Copy of {resume.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>
              Folder <em>optional</em>
            </span>
            <input type="text" list="new-resume-folders" maxLength={40} placeholder="Pick one or type a new name" value={folder} onChange={(event) => setFolder(event.target.value)} />
          </label>
        </div>
        <datalist id="new-resume-folders">
          {folders.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
        <footer className="dialog-foot">
          <span className="hint">You write this one yourself. To have the AI write it for a job, use Tailor to a job.</span>
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button primary">
            Create
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
