import { useEffect, useState } from 'react'
import type { Pick } from '../locate'
import { PdfView } from './PdfView'

interface Props {
  url: string | null
  busy: boolean
  emptyMessage: string
  onPick: (pick: Pick) => boolean
}

const ZOOM_STEP = 0.25
const MIN_ZOOM = 0.5
const MAX_ZOOM = 3
const NOTE_MS = 2200

export function Preview({ url, busy, emptyMessage, onPick }: Props) {
  const [zoom, setZoom] = useState(1)
  const [note, setNote] = useState<string | null>(null)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!note) return
    const timer = window.setTimeout(() => setNote(null), NOTE_MS)
    return () => window.clearTimeout(timer)
  }, [note])

  const handlePick = (pick: Pick) => {
    setNote(onPick(pick) ? null : 'That text is not written in the LaTeX.')
  }

  return (
    <div className="preview-body">
      {url === null ? <p className="empty">{emptyMessage}</p> : null}
      {url !== null && failedUrl === url ? <p className="empty">The PDF could not be shown. Compile again.</p> : null}
      {url !== null && failedUrl !== url ? (
        <>
          <PdfView url={url} zoom={zoom} onPick={handlePick} onFail={() => setFailedUrl(url)} />
          <div className="zoom">
            <button type="button" aria-label="Zoom out" disabled={zoom <= MIN_ZOOM} onClick={() => setZoom(zoom - ZOOM_STEP)}>
              −
            </button>
            <button type="button" title="Fit to width" onClick={() => setZoom(1)}>
              {Math.round(zoom * 100)}%
            </button>
            <button type="button" aria-label="Zoom in" disabled={zoom >= MAX_ZOOM} onClick={() => setZoom(zoom + ZOOM_STEP)}>
              +
            </button>
          </div>
        </>
      ) : null}
      {busy ? <div className="preview-busy">Compiling…</div> : null}
      {note ? (
        <div className="preview-note" role="status">
          {note}
        </div>
      ) : null}
    </div>
  )
}
