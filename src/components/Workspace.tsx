import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import type { BuildInfo, CompileResult, ResumeDoc, ResumeMeta } from '../../shared/types'
import { api, errorText, pdfUrl } from '../api'
import { useAutosave } from '../useAutosave'
import { BottomPanel, type PanelTab } from './BottomPanel'
import { Editor, type EditorHandle } from './Editor'
import { DownloadIcon, ExternalIcon, LinkIcon, PlayIcon } from './icons'
import { Preview } from './Preview'
import { ShareDialog } from './ShareDialog'

interface Props {
  id: string
  engine: string | null
  canShare: boolean
  initialTab: PanelTab | null
  onPatch: (id: string, patch: Partial<ResumeMeta>) => void
  onError: (message: string) => void
}

const MIN_PREVIEW = 25
const MAX_PREVIEW = 70

function describe(compiling: boolean, edited: boolean, auto: boolean, build: BuildInfo | null): { text: string; tone: string } {
  if (compiling) return { text: 'Compiling…', tone: '' }
  if (edited) return { text: auto ? 'Editing…' : 'Edited. Ctrl+S to compile', tone: '' }
  if (!build) return { text: '', tone: '' }
  return build.ok ? { text: `Compiled in ${(build.ms / 1000).toFixed(1)} s`, tone: '' } : { text: 'Does not compile', tone: 'bad' }
}

export function Workspace({ id, engine, canShare, initialTab, onPatch, onError }: Props) {
  const [doc, setDoc] = useState<ResumeDoc | null>(null)
  const [name, setName] = useState('')
  const [build, setBuild] = useState<BuildInfo | null>(null)
  const [result, setResult] = useState<CompileResult | null>(null)
  const [pdfVersion, setPdfVersion] = useState<number | null>(null)
  const [compiling, setCompiling] = useState(false)
  const [edited, setEdited] = useState(false)
  const [tab, setTab] = useState(initialTab)
  const [showChanges, setShowChanges] = useState(false)
  const [shareToken, setShareToken] = useState<string | null>(null)
  const [sharing, setSharing] = useState(false)
  const [auto, setAuto] = useState(() => localStorage.getItem('autoCompile') !== 'off')
  const [preview, setPreview] = useState(() => Number(localStorage.getItem('previewWidth')) || 46)

  const busy = useRef(false)
  const queued = useRef(false)
  const editor = useRef<EditorHandle>(null)
  const autoCompiles = auto && engine !== null

  const persist = useCallback((tex: string, keepalive: boolean) => api.update(id, { tex }, keepalive), [id])
  const { save, edit } = useAutosave(persist)

  const compile = useCallback(
    async (manual: boolean) => {
      if (busy.current) {
        queued.current = true
        return
      }
      busy.current = true
      setCompiling(true)
      try {
        do {
          queued.current = false
          setEdited(false)
          await save()
          const next = await api.compile(id)
          setResult(next)
          setBuild(next)
          if (next.ok) setPdfVersion(Date.now())
          else if (manual) setTab('problems')
          onPatch(id, { build: { ok: next.ok, pages: next.pages, at: next.at, ms: next.ms } })
        } while (queued.current)
      } catch (error) {
        onError(errorText(error))
      } finally {
        busy.current = false
        setCompiling(false)
      }
    },
    [id, save, onPatch, onError],
  )

  useEffect(() => {
    let live = true
    api.get(id).then(
      (loaded) => {
        if (!live) return
        setDoc(loaded)
        setName(loaded.name)
        setBuild(loaded.build)
        setShareToken(loaded.shareToken)
        setPdfVersion(loaded.hasPdf ? Date.now() : null)
        if (engine && (!loaded.build?.ok || loaded.build.at < loaded.updatedAt)) void compile(false)
      },
      (error) => live && onError(errorText(error)),
    )
    return () => {
      live = false
    }
  }, [id, engine, compile, onError])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return
      event.preventDefault()
      void compile(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [compile])

  const handleChange = (value: string) => {
    setEdited(true)
    edit(value, () => {
      if (autoCompiles) void compile(false)
      else save().catch((error) => onError(errorText(error)))
    })
  }

  const commitName = async () => {
    const next = name.trim()
    if (!doc || next === doc.name) return
    if (!next) return setName(doc.name)
    try {
      await api.update(id, { name: next })
      setDoc({ ...doc, name: next })
      setName(next)
      onPatch(id, { name: next })
    } catch (error) {
      setName(doc.name)
      onError(errorText(error))
    }
  }

  const toggleAuto = () => {
    localStorage.setItem('autoCompile', auto ? 'off' : 'on')
    setAuto(!auto)
  }

  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    const { left, width } = event.currentTarget.parentElement!.getBoundingClientRect()
    let latest = preview
    const move = (moved: PointerEvent) => {
      latest = Math.min(MAX_PREVIEW, Math.max(MIN_PREVIEW, ((left + width - moved.clientX) / width) * 100))
      setPreview(latest)
    }
    const stop = () => {
      document.body.classList.remove('dragging')
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      localStorage.setItem('previewWidth', latest.toFixed(1))
    }
    document.body.classList.add('dragging')
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
  }

  if (!doc) return <main className="workspace" />

  const status = describe(compiling, edited, autoCompiles, build)
  const pages = build?.ok ? build.pages : null
  const pdf = pdfUrl(id)

  return (
    <main className="workspace" style={{ '--preview': `${preview}%` } as CSSProperties}>
      <section className="pane editor-pane">
        <header className="bar">
          <input
            className="name"
            aria-label="Resume name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            onBlur={commitName}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
            }}
          />
          <button type="button" className={`status ${status.tone}`} onClick={() => setTab('problems')}>
            {status.text}
          </button>
          {doc.baseTex === null ? null : (
            <label className="toggle" title="Highlight what differs from the resume this one was made from">
              <input type="checkbox" checked={showChanges} onChange={() => setShowChanges(!showChanges)} /> Changes
            </label>
          )}
          <label className="toggle" title="Compile when you stop typing">
            <input type="checkbox" checked={auto} onChange={toggleAuto} /> Auto
          </label>
          <button type="button" className="button" title="Ctrl+S" disabled={compiling || !engine} onClick={() => void compile(true)}>
            <PlayIcon /> Compile
          </button>
        </header>
        <Editor ref={editor} initialValue={doc.tex} original={showChanges ? doc.baseTex : null} onChange={handleChange} />
        <BottomPanel
          tab={tab}
          onTab={setTab}
          result={result}
          notes={doc.notes}
          job={doc.jobDescription}
          onJump={(line) => editor.current?.jumpTo(line)}
        />
      </section>
      <div className="splitter" role="separator" aria-orientation="vertical" onPointerDown={startResize} />
      <section className="pane preview-pane">
        <header className="bar">
          <span className="bar-title">PDF</span>
          {pages === null ? null : <span className={pages > 1 ? 'flag warn' : 'flag'}>{pages === 1 ? '1 page' : `${pages} pages`}</span>}
          {pdfVersion !== null && build !== null && !build.ok ? <span className="flag bad">Last good build</span> : null}
          <span className="spacer" />
          {pdfVersion === null ? null : (
            <>
              <a className="icon-button" href={pdf} target="_blank" rel="noreferrer" title="Open in a new tab" aria-label="Open PDF in a new tab">
                <ExternalIcon />
              </a>
              {canShare ? (
                <button type="button" className="button" title={shareToken ? 'This resume has a public link' : 'Create a public link to this PDF'} onClick={() => setSharing(true)}>
                  <LinkIcon /> {shareToken ? 'Shared' : 'Share'}
                </button>
              ) : null}
              <a className="button" href={`${pdf}?download=1`}>
                <DownloadIcon /> Download
              </a>
            </>
          )}
        </header>
        <Preview
          url={pdfVersion === null ? null : `${pdf}?v=${pdfVersion}`}
          busy={compiling}
          onPick={(pick) => editor.current?.reveal(pick) ?? false}
          emptyMessage={engine ? 'No PDF yet. Press Compile.' : 'Tectonic is not installed, so PDFs cannot be compiled.'}
        />
      </section>
      {sharing ? <ShareDialog id={id} token={shareToken} onChange={setShareToken} onClose={() => setSharing(false)} /> : null}
    </main>
  )
}
