import { useEffect, useState } from 'react'
import type { SharedResume } from '../../shared/types'
import { DownloadIcon, LogoMark } from '../components/icons'
import { PdfView } from '../components/PdfView'
import './site.css'

const ignorePick = () => {}

export function Share({ token }: { token: string }) {
  const [resume, setResume] = useState<SharedResume | 'gone' | null>(null)
  const [failed, setFailed] = useState(false)
  const pdf = `/api/share/${token}/pdf`

  useEffect(() => {
    let live = true
    fetch(`/api/share/${token}`)
      .then(async (response) => (response.ok ? ((await response.json()) as SharedResume) : 'gone'))
      .then(
        (loaded) => live && setResume(loaded),
        () => live && setResume('gone'),
      )
    return () => {
      live = false
    }
  }, [token])

  useEffect(() => {
    const robots = document.createElement('meta')
    robots.name = 'robots'
    robots.content = 'noindex'
    document.head.append(robots)
    return () => robots.remove()
  }, [])

  useEffect(() => {
    if (!resume || resume === 'gone') return
    const previous = document.title
    document.title = `${resume.name} · Atelier`
    return () => {
      document.title = previous
    }
  }, [resume])

  const shown = resume !== null && resume !== 'gone'

  return (
    <div className="site share">
      <header className="share-bar">
        <a href="/" className="share-brand" title="Atelier home">
          <LogoMark /> Atelier
        </a>
        <span className="share-name">{shown ? resume.name : ''}</span>
        {shown ? (
          <a className="button primary" href={`${pdf}?download=1`}>
            <DownloadIcon /> Download
          </a>
        ) : null}
      </header>
      <main className="share-body">
        {resume === 'gone' ? <p className="empty">This link is not available. Its owner may have turned it off.</p> : null}
        {shown && failed ? (
          <p className="empty">
            <a href={pdf}>Open the PDF</a>
          </p>
        ) : null}
        {shown && !failed ? <PdfView url={pdf} zoom={1} onPick={ignorePick} onFail={() => setFailed(true)} /> : null}
      </main>
    </div>
  )
}
