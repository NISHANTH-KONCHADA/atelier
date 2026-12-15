import { useState, type FormEvent } from 'react'
import { Dialog } from './Dialog'

interface Props {
  renaming: boolean
  initial: string
  folders: string[]
  onClose: () => void
  onSubmit: (folder: string) => void
}

export function FolderDialog({ renaming, initial, folders, onClose, onSubmit }: Props) {
  const [value, setValue] = useState(initial)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit(value)
  }

  return (
    <Dialog title={renaming ? 'Rename folder' : 'Move to folder'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>Folder</span>
          <input
            type="text"
            list="folder-options"
            maxLength={40}
            placeholder={renaming ? 'New name' : 'Pick a folder or type a new name'}
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        </label>
        <datalist id="folder-options">
          {folders.map((folder) => (
            <option key={folder} value={folder} />
          ))}
        </datalist>
        <footer className="dialog-foot">
          <span className="hint">
            {renaming
              ? 'Leave it empty to remove the folder and keep its resumes.'
              : 'A new name creates a folder. Leave it empty to take the resume out of its folder.'}
          </span>
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button primary">
            {renaming ? 'Rename' : 'Move'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
