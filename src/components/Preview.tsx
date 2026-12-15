import { useEffect, useState } from 'react'

interface Props {
  url: string | null
  busy: boolean
  emptyMessage: string
}

const SWAP_FALLBACK_MS = 1500
const viewer = (url: string): string => `${url}#toolbar=0&navpanes=0&view=FitH`

export function Preview({ url, busy, emptyMessage }: Props) {
  const [shown, setShown] = useState(url)
  const visible = url === null ? null : (shown ?? url)

  useEffect(() => {
    const timer = window.setTimeout(() => setShown(url), SWAP_FALLBACK_MS)
    return () => window.clearTimeout(timer)
  }, [url])

  return (
    <div className="preview-body">
      {url === null || visible === null ? (
        <p className="empty">{emptyMessage}</p>
      ) : (
        <>
          <iframe key={visible} className="pdf" src={viewer(visible)} title="PDF preview" />
          {url === visible ? null : (
            <iframe key={url} className="pdf pending" src={viewer(url)} title="PDF preview (loading)" onLoad={() => setShown(url)} />
          )}
        </>
      )}
      {busy ? <div className="preview-busy">Compiling…</div> : null}
    </div>
  )
}
