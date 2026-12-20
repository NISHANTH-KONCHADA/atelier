import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { Pick } from '../locate'

type PdfLib = typeof import('pdfjs-dist')

interface Props {
  url: string
  zoom: number
  onPick: (pick: Pick) => void
  onFail: () => void
}

const PADDING = 16
const RESIZE_SETTLE_MS = 120
const SAFE_LINK = /^(https?:|mailto:|tel:)/i
const WORD_CHARACTER = /[\p{L}\p{N}]/u

let library: Promise<PdfLib> | null = null

function loadLibrary(): Promise<PdfLib> {
  library ??= import('pdfjs-dist').then((lib) => {
    lib.GlobalWorkerOptions.workerSrc = workerSrc
    return lib
  })
  return library
}

async function fetchPdf(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url)
  if (!response.ok) throw new Error('The PDF could not be loaded')
  return response.arrayBuffer()
}

async function renderPage(lib: PdfLib, page: PDFPageProxy, width: number): Promise<HTMLElement> {
  const scale = width / page.getViewport({ scale: 1 }).width
  const viewport = page.getViewport({ scale })
  const ratio = window.devicePixelRatio || 1
  const sheet = document.createElement('div')
  sheet.className = 'pdf-page'
  sheet.style.width = `${Math.floor(viewport.width)}px`
  sheet.style.height = `${Math.floor(viewport.height)}px`
  sheet.style.setProperty('--total-scale-factor', String(scale))
  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(viewport.width * ratio)
  canvas.height = Math.floor(viewport.height * ratio)
  const layer = document.createElement('div')
  layer.className = 'textLayer'
  sheet.append(canvas, layer)
  const [text, annotations] = await Promise.all([
    page.getTextContent(),
    page.getAnnotations() as Promise<{ subtype: string; url?: string; rect: number[] }[]>,
    page.render({ canvas, viewport, transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0] }).promise,
  ])
  await new lib.TextLayer({ textContentSource: text, container: layer, viewport }).render()
  for (const { subtype, url, rect } of annotations) {
    if (subtype !== 'Link' || !url || !SAFE_LINK.test(url)) continue
    const [x1, y1] = viewport.convertToViewportPoint(rect[0], rect[1]) as number[]
    const [x2, y2] = viewport.convertToViewportPoint(rect[2], rect[3]) as number[]
    const link = document.createElement('a')
    link.className = 'pdf-link'
    link.href = url
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.title = url
    link.draggable = false
    Object.assign(link.style, { left: `${Math.min(x1, x2)}px`, top: `${Math.min(y1, y2)}px`, width: `${Math.abs(x2 - x1)}px`, height: `${Math.abs(y2 - y1)}px` })
    sheet.append(link)
  }
  return sheet
}

function pickFrom(layer: Element, range: Range): Pick | null {
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT)
  let text = ''
  let start = -1
  let end = -1
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    text += ' '
    if (range.intersectsNode(node)) {
      if (start < 0) start = text.length + (node === range.startContainer ? range.startOffset : 0)
      end = text.length + (node === range.endContainer ? range.endOffset : node.length)
    }
    text += node.data
  }
  if (start < 0 || end <= start) return null
  while (start > 0 && WORD_CHARACTER.test(text[start - 1])) start--
  while (end < text.length && WORD_CHARACTER.test(text[end])) end++
  return { before: text.slice(0, start), selected: text.slice(start, end), after: text.slice(end) }
}

export function PdfView({ url, zoom, onPick, onFail }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const opened = useRef<PDFDocumentProxy | null>(null)
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [width, setWidth] = useState(0)
  const fail = useEffectEvent(onFail)

  useEffect(() => {
    let live = true
    Promise.all([loadLibrary(), fetchPdf(url)])
      .then(([lib, data]) => lib.getDocument({ data }).promise)
      .then(
        (loaded) => {
          if (!live) return void loaded.loadingTask.destroy()
          void opened.current?.loadingTask.destroy()
          opened.current = loaded
          setPdf(loaded)
        },
        () => live && fail(),
      )
    return () => {
      live = false
    }
  }, [url])

  useEffect(() => {
    const element = host.current
    if (!element) return
    let timer = 0
    const measure = () => setWidth(element.clientWidth)
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer)
      timer = window.setTimeout(measure, RESIZE_SETTLE_MS)
    })
    observer.observe(element)
    measure()
    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
      void opened.current?.loadingTask.destroy()
      opened.current = null
    }
  }, [])

  useEffect(() => {
    if (!pdf || width === 0) return
    let live = true
    const pageWidth = (width - PADDING * 2) * zoom
    const numbers = Array.from({ length: pdf.numPages }, (_, index) => index + 1)
    loadLibrary()
      .then((lib) => Promise.all(numbers.map(async (number) => renderPage(lib, await pdf.getPage(number), pageWidth))))
      .then(
        (sheets) => live && host.current?.replaceChildren(...sheets),
        () => live && pdf === opened.current && fail(),
      )
    return () => {
      live = false
    }
  }, [pdf, width, zoom])

  const handleMouseUp = () => {
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) return
    const range = selection.getRangeAt(0)
    const common = range.commonAncestorContainer
    const layer = (common instanceof Element ? common : common.parentElement)?.closest('.textLayer')
    const found = layer ? pickFrom(layer, range) : null
    if (found) onPick(found)
  }

  return <div ref={host} className="pdf-view" onMouseUp={handleMouseUp} />
}
