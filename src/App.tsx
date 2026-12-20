import { useCallback, useEffect, useState } from 'react'
import type { AppInfo, ResumeMeta } from '../shared/types'
import { api, errorText } from './api'
import { KNOWLEDGE_ID, MASTER_ID } from './common'
import { Dialog } from './components/Dialog'
import { FolderDialog } from './components/FolderDialog'
import { KnowledgeBase } from './components/KnowledgeBase'
import { NewResumeDialog } from './components/NewResumeDialog'
import { SettingsDialog } from './components/SettingsDialog'
import { Sidebar } from './components/Sidebar'
import { TailorDialog } from './components/TailorDialog'
import { Workspace } from './components/Workspace'
import { navigate, usePath } from './router'

type FolderEdit = { resume: ResumeMeta } | { folder: string }

const TOAST_MS = 8000
const APP_PATH = '/app'
const routeId = (path: string): string => decodeURIComponent(path.slice(APP_PATH.length + 1)) || MASTER_ID

export function App() {
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [resumes, setResumes] = useState<ResumeMeta[] | null>(null)
  const route = routeId(usePath())
  const [dialog, setDialog] = useState<'tailor' | 'settings' | 'new' | null>(null)
  const [doomed, setDoomed] = useState<ResumeMeta | null>(null)
  const [folderEdit, setFolderEdit] = useState<FolderEdit | null>(null)
  const [fresh, setFresh] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const setPendingKnowledge = useCallback((pendingKnowledge: number) => {
    setInfo((current) => current && { ...current, pendingKnowledge })
  }, [])

  const patch = useCallback((id: string, change: Partial<ResumeMeta>) => {
    setResumes((list) => list && list.map((resume) => (resume.id === id ? { ...resume, ...change } : resume)))
  }, [])

  useEffect(() => {
    api
      .info()
      .then(async (loadedInfo) => {
        if (loadedInfo.accounts && !loadedInfo.user) return navigate('/login', true)
        setResumes(await api.list())
        setInfo(loadedInfo)
      })
      .catch((error) => setToast(errorText(error)))
    const onFocus = () => void api.info().then(setInfo, () => {})
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), TOAST_MS)
    return () => window.clearTimeout(timer)
  }, [toast])

  const unknownRoute = resumes !== null && route !== KNOWLEDGE_ID && !resumes.some((resume) => resume.id === route)

  useEffect(() => {
    if (unknownRoute) navigate(APP_PATH, true)
  }, [unknownRoute])

  if (!info || !resumes) return <p className="boot">{toast ?? 'Loading…'}</p>

  const active = resumes.find((resume) => resume.id === route)
  const activeId = route === KNOWLEDGE_ID || active ? route : MASTER_ID
  const folders = [...new Set(resumes.map((resume) => resume.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const select = (id: string) => navigate(id === MASTER_ID ? APP_PATH : `${APP_PATH}/${id}`)
  const refresh = async () => setResumes(await api.list())
  const attempt = (task: () => Promise<void>) => void task().catch((error) => setToast(errorText(error)))

  const duplicate = (id: string) =>
    attempt(async () => {
      const copy = await api.duplicate(id)
      await refresh()
      select(copy.id)
    })

  const remove = (resume: ResumeMeta) =>
    attempt(async () => {
      setDoomed(null)
      await api.remove(resume.id)
      await refresh()
      if (resume.id === activeId) select(MASTER_ID)
    })

  const applyFolder = (edit: FolderEdit, folder: string) =>
    attempt(async () => {
      setFolderEdit(null)
      if ('resume' in edit) patch(edit.resume.id, await api.update(edit.resume.id, { folder }))
      else setResumes(await api.renameFolder(edit.folder, folder))
    })

  const openTailored = (id: string, warning: string | null) =>
    attempt(async () => {
      setDialog(null)
      setFresh(id)
      setToast(warning)
      await refresh()
      select(id)
    })

  return (
    <div className="app">
      <Sidebar
        resumes={resumes}
        activeId={activeId}
        pendingKnowledge={info.pendingKnowledge}
        account={info.accounts ? info.user : null}
        onSignOut={() =>
          attempt(async () => {
            await api.signOut()
            window.location.assign('/')
          })
        }
        onSelect={select}
        onDuplicate={duplicate}
        onMove={(resume) => setFolderEdit({ resume })}
        onDelete={setDoomed}
        onRenameFolder={(folder) => setFolderEdit({ folder })}
        onTailor={() => setDialog('tailor')}
        onNew={() => setDialog('new')}
        onSettings={() => setDialog('settings')}
      />
      {activeId === KNOWLEDGE_ID ? (
        <KnowledgeBase onError={setToast} onPending={setPendingKnowledge} />
      ) : (
        <Workspace
          key={activeId}
          id={activeId}
          engine={info.engine}
          canShare={info.accounts}
          initialTab={fresh === activeId ? 'notes' : null}
          onPatch={patch}
          onError={setToast}
        />
      )}
      {dialog === 'tailor' ? (
        <TailorDialog
          resumes={resumes}
          folders={folders}
          initialFolder={active?.folder ?? ''}
          ai={info.ai}
          onDone={openTailored}
          onSettings={() => setDialog('settings')}
          onClose={() => {
            setDialog(null)
            attempt(refresh)
          }}
        />
      ) : null}
      {dialog === 'new' ? (
        <NewResumeDialog
          resumes={resumes}
          folders={folders}
          onClose={() => setDialog(null)}
          onCreate={(input) =>
            attempt(async () => {
              setDialog(null)
              const created = await api.create(input)
              await refresh()
              select(created.id)
            })
          }
        />
      ) : null}
      {dialog === 'settings' ? <SettingsDialog ai={info.ai} mcpUrl={info.mcpUrl} account={info.accounts ? info.user : null} onClose={() => setDialog(null)} onSaved={(ai) => setInfo({ ...info, ai })} /> : null}
      {folderEdit ? (
        <FolderDialog
          renaming={'folder' in folderEdit}
          initial={'folder' in folderEdit ? folderEdit.folder : folderEdit.resume.folder}
          folders={folders}
          onClose={() => setFolderEdit(null)}
          onSubmit={(folder) => applyFolder(folderEdit, folder)}
        />
      ) : null}
      {doomed ? (
        <Dialog title="Delete this resume?" onClose={() => setDoomed(null)}>
          <div className="form">
            <p className="confirm">
              {info.accounts
                ? `"${doomed.name}" will be deleted permanently.`
                : `"${doomed.name}" will be moved to the data/resumes/.trash folder, so you can still get it back from there.`}
            </p>
            <footer className="dialog-foot">
              <span className="hint" />
              <button type="button" className="button" onClick={() => setDoomed(null)}>
                Cancel
              </button>
              <button type="button" className="button danger" onClick={() => remove(doomed)}>
                Delete
              </button>
            </footer>
          </div>
        </Dialog>
      ) : null}
      {toast ? (
        <button type="button" className="toast" onClick={() => setToast(null)}>
          {toast}
        </button>
      ) : null}
    </div>
  )
}
