import { useEffect, useRef } from 'react'
import { prefersStillness } from './effects'

interface Drop {
  head: number
  speed: number
  glyphs: string[]
}

const GLYPHS = '\\{}%&$#_^~[]0123456789abcdefghijklmnopqrstuvwxyz'
const FONT = "800 15px 'Doto Variable', monospace"
const CELL_WIDTH = 15
const CELL_HEIGHT = 19
const TICK_MS = 85
const TRAIL = 12
const MAX_ALPHA = 0.85
const FLICKER_CHANCE = 0.3
const MAX_PIXEL_RATIO = 2

const randomGlyph = (): string => GLYPHS[Math.floor(Math.random() * GLYPHS.length)]

const newDrop = (rows: number, scattered: boolean): Drop => ({
  head: scattered ? Math.random() * (rows + TRAIL) : -Math.random() * rows * 0.5,
  speed: 0.15 + Math.random() * 0.45,
  glyphs: Array.from({ length: rows }, randomGlyph),
})

function useGlyphRain() {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context) return
    let drops: Drop[] = []
    let rows = 0
    let frame = 0
    let last = 0
    let visible = true

    const draw = () => {
      context.clearRect(0, 0, element.clientWidth, element.clientHeight)
      drops.forEach((drop, column) => {
        for (let step = 0; step < TRAIL; step++) {
          const row = Math.floor(drop.head) - step
          if (row < 0 || row >= rows) continue
          context.fillStyle = `rgba(255, 255, 255, ${((1 - step / TRAIL) * MAX_ALPHA).toFixed(2)})`
          context.fillText(drop.glyphs[row], column * CELL_WIDTH, row * CELL_HEIGHT)
        }
      })
    }

    const advance = () => {
      for (const drop of drops) {
        drop.head += drop.speed
        if (drop.head - TRAIL > rows) Object.assign(drop, newDrop(rows, false))
        if (Math.random() < FLICKER_CHANCE) drop.glyphs[Math.floor(Math.random() * rows)] = randomGlyph()
      }
    }

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
      element.width = element.clientWidth * ratio
      element.height = element.clientHeight * ratio
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.font = FONT
      context.textBaseline = 'top'
      rows = Math.ceil(element.clientHeight / CELL_HEIGHT)
      drops = Array.from({ length: Math.ceil(element.clientWidth / CELL_WIDTH) }, () => newDrop(rows, true))
      draw()
    }

    const loop = (time: number) => {
      frame = requestAnimationFrame(loop)
      if (!visible || time - last < TICK_MS) return
      last = time
      advance()
      draw()
    }

    const sizes = new ResizeObserver(resize)
    const sight = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
    })
    sizes.observe(element)
    sight.observe(element)
    void document.fonts.load(FONT).then(draw)
    if (!prefersStillness()) frame = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(frame)
      sizes.disconnect()
      sight.disconnect()
    }
  }, [])

  return canvas
}

export function Backdrop() {
  const canvas = useGlyphRain()

  return (
    <div className="backdrop" aria-hidden="true">
      <canvas ref={canvas} className="rain" />
      <svg className="dunes" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="dune-back" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e3a9ad" />
            <stop offset="0.04" stopColor="#a35f78" />
            <stop offset="0.15" stopColor="#3a1830" />
            <stop offset="0.38" stopColor="#0d050b" />
            <stop offset="1" stopColor="#000000" />
          </linearGradient>
          <linearGradient id="dune-front" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#d99aa2" />
            <stop offset="0.1" stopColor="#8a4763" />
            <stop offset="0.42" stopColor="#1d0b17" />
            <stop offset="0.8" stopColor="#000000" />
          </linearGradient>
          <filter id="dune-grain" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" />
            <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 0.78  0 0 0 0 0.84  0.34 0 0 0 -0.12" result="specks" />
            <feComposite in="specks" in2="SourceAlpha" operator="in" result="grain" />
            <feMerge>
              <feMergeNode in="SourceGraphic" />
              <feMergeNode in="grain" />
            </feMerge>
          </filter>
        </defs>
        <g filter="url(#dune-grain)">
          <path d="M-40 500 C 220 330 520 250 760 262 S 1250 320 1480 440 L1480 900 L-40 900 Z" fill="url(#dune-back)" />
          <path d="M-40 705 C 250 640 520 770 800 700 S 1230 610 1480 668 L1480 900 L-40 900 Z" fill="url(#dune-front)" />
        </g>
      </svg>
    </div>
  )
}
