import { useState, type ReactNode } from 'react'
import type { ResumeMeta } from '../../shared/types'
import { KNOWLEDGE_ID, MASTER_ID } from '../common'
import { Link } from '../router'
import { ChevronIcon, CopyIcon, FolderIcon, LogoMark, PencilIcon, SearchIcon, SettingsIcon, SparklesIcon, TrashIcon } from './icons'

interface Actions {
  onSelect: (id: string) => void
  onDuplicate: (id: string) => void
  onMove: (resume: ResumeMeta) => void
  onDelete: (resume: ResumeMeta) => void
}

interface Props extends Actions {
  resumes: ResumeMeta[]
  activeId: string
  pendingKnowledge: number
  account: { name: string } | null
  onTailor: () => void
  onNew: () => void
  onSignOut: () => void
  onSettings: () => void
  onRenameFolder: (folder: string) => void
}

interface FolderProps {
  name: string
  count: number
  open: boolean
  onToggle: () => void
  onRename: () => void
  children: ReactNode
}

const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

function flagFor({ build }: ResumeMeta): { label: string; tone: string } | null {
  if (!build) return null
  if (!build.ok) return { label: 'Does not compile', tone: 'bad' }
  return build.pages !== null && build.pages > 1 ? { label: `${build.pages} pages`, tone: 'warn' } : null
}

function Item({ resume, active, onSelect, onDuplicate, onMove, onDelete }: Actions & { resume: ResumeMeta; active: boolean }) {
  const flag = flagFor(resume)
  const isMaster = resume.id === MASTER_ID
  return (
    <li className={active ? 'item active' : 'item'}>
      <button type="button" className="item-main" aria-current={active ? 'page' : undefined} onClick={() => onSelect(resume.id)}>
        <span className="item-title">{resume.name}</span>
        <span className="item-sub">
          {isMaster ? 'Your main resume' : day.format(new Date(resume.createdAt))}
          {flag ? <span className={`flag ${flag.tone}`}>{flag.label}</span> : null}
        </span>
      </button>
      <span className="item-actions">
        {isMaster ? null : (
          <button type="button" className="icon-button" title="Move to folder" aria-label={`Move ${resume.name} to a folder`} onClick={() => onMove(resume)}>
            <FolderIcon />
          </button>
        )}
        <button type="button" className="icon-button" title="Duplicate" aria-label={`Duplicate ${resume.name}`} onClick={() => onDuplicate(resume.id)}>
          <CopyIcon />
        </button>
        {isMaster ? null : (
          <button type="button" className="icon-button" title="Delete" aria-label={`Delete ${resume.name}`} onClick={() => onDelete(resume)}>
            <TrashIcon />
          </button>
        )}
      </span>
    </li>
  )
}

function Folder({ name, count, open, onToggle, onRename, children }: FolderProps) {
  return (
    <section className="folder">
      <h3 className="list-title">
        <button type="button" className="folder-toggle" aria-expanded={open} onClick={onToggle}>
          <ChevronIcon />
          <span>{name}</span>
        </button>
        <button type="button" className="icon-button folder-rename" title="Rename folder" aria-label={`Rename folder ${name}`} onClick={onRename}>
          <PencilIcon />
        </button>
        <span>{count}</span>
      </h3>
      {open ? <ul>{children}</ul> : null}
    </section>
  )
}

export function Sidebar({ resumes, activeId, pendingKnowledge, account, onTailor, onNew, onSettings, onSignOut, onRenameFolder, ...actions }: Props) {
  const [query, setQuery] = useState('')
  const [closed, setClosed] = useState<string[]>(() => JSON.parse(localStorage.getItem('closedFolders') ?? '[]'))
  const needle = query.trim().toLowerCase()
  const visible = needle
    ? resumes.filter((resume) => `${resume.name} ${resume.company} ${resume.role} ${resume.folder}`.toLowerCase().includes(needle))
    : resumes
  const master = visible.filter((resume) => resume.id === MASTER_ID)
  const tailored = visible.filter((resume) => resume.id !== MASTER_ID)
  const loose = tailored.filter((resume) => !resume.folder)
  const folders = [...new Set(tailored.map((resume) => resume.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const item = (resume: ResumeMeta) => <Item key={resume.id} resume={resume} active={resume.id === activeId} {...actions} />

  const toggle = (folder: string) => {
    const next = closed.includes(folder) ? closed.filter((name) => name !== folder) : [...closed, folder]
    localStorage.setItem('closedFolders', JSON.stringify(next))
    setClosed(next)
  }

  return (
    <aside className="sidebar">
      <div className="brand">
        <Link href="/" className="brand-name" title="Atelier home">
          <LogoMark /> Atelier
        </Link>
        <button type="button" className="icon-button" title="Settings" aria-label="Settings" onClick={onSettings}>
          <SettingsIcon />
        </button>
      </div>
      <button type="button" className="button primary wide" onClick={onTailor}>
        <SparklesIcon /> Tailor to a job
      </button>
      <label className="search">
        <SearchIcon />
        <input type="search" placeholder="Search" aria-label="Search resumes" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <button type="button" className="button wide" onClick={onNew}>
        New resume
      </button>
      <nav className="lists" aria-label="Resumes">
        <ul>
          <li className={activeId === KNOWLEDGE_ID ? 'item active' : 'item'}>
            <button
              type="button"
              className="item-main"
              aria-current={activeId === KNOWLEDGE_ID ? 'page' : undefined}
              onClick={() => actions.onSelect(KNOWLEDGE_ID)}
            >
              <span className="item-title">Knowledge base</span>
              <span className="item-sub">
                Everything about you
                {pendingKnowledge > 0 ? <span className="flag warn">{pendingKnowledge} to review</span> : null}
              </span>
            </button>
          </li>
          {master.map(item)}
        </ul>
        {folders.map((folder) => {
          const members = tailored.filter((resume) => resume.folder === folder)
          return (
            <Folder
              key={folder}
              name={folder}
              count={members.length}
              open={needle !== '' || !closed.includes(folder)}
              onToggle={() => toggle(folder)}
              onRename={() => onRenameFolder(folder)}
            >
              {members.map(item)}
            </Folder>
          )
        })}
        {folders.length > 0 && loose.length === 0 ? null : (
          <>
            <h3 className="list-title">
              {folders.length > 0 ? 'No folder' : 'Resumes'} <span>{loose.length}</span>
            </h3>
            {loose.length > 0 ? (
              <ul>{loose.map(item)}</ul>
            ) : (
              <p className="list-empty">{needle ? 'Nothing matches.' : 'Add a resume of your own, or paste a job description and get one written for it.'}</p>
            )}
          </>
        )}
      </nav>
      <div className="sidebar-foot">
        <Link href="/docs" className="sidebar-link">
          How to use Atelier
        </Link>
        {account ? (
          <span className="sidebar-account">
            <span title={account.name}>{account.name}</span>
            <button type="button" className="link" onClick={onSignOut}>
              Sign out
            </button>
          </span>
        ) : null}
      </div>
    </aside>
  )
}
