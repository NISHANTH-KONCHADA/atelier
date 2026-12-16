import { useLayoutEffect, useRef } from 'react'
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from 'remotion'

const GLYPHS = '\\{}%&$#_^~[]0123456789abcdefghijklmnopqrstuvwxyz'
const GLYPH_FONT = "800 24px 'Doto Variable', monospace"
const CELL_WIDTH = 24
const CELL_HEIGHT = 30
const TRAIL = 12
const MAX_ALPHA = 0.85
const GLYPH_HOLD_FRAMES = 40
const SKY = 'linear-gradient(180deg, #a59dd6 0%, #c3b0d2 30%, #e8bcb6 52%, #d98fa3 68%, rgba(217, 143, 163, 0) 92%)'
const RAIN_FADE = 'linear-gradient(180deg, #000 0%, #000 35%, transparent 82%)'

function GlyphRain({ strength }: { strength: number }) {
  const frame = useCurrentFrame()
  const { width, height } = useVideoConfig()
  const canvas = useRef<HTMLCanvasElement>(null)

  useLayoutEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context) return
    const rows = Math.ceil(height / CELL_HEIGHT)
    context.clearRect(0, 0, width, height)
    context.font = GLYPH_FONT
    context.textBaseline = 'top'
    for (let column = 0; column * CELL_WIDTH < width; column++) {
      const cycle = rows + TRAIL + random(`gap-${column}`) * rows
      const head = (random(`start-${column}`) * cycle + frame * (0.07 + random(`speed-${column}`) * 0.22)) % cycle
      for (let step = 0; step < TRAIL; step++) {
        const row = Math.floor(head) - step
        if (row < 0 || row >= rows) continue
        const era = Math.floor(frame / GLYPH_HOLD_FRAMES + random(`phase-${column}-${row}`))
        context.fillStyle = `rgba(255, 255, 255, ${((1 - step / TRAIL) * MAX_ALPHA * strength).toFixed(3)})`
        context.fillText(GLYPHS[Math.floor(random(`glyph-${column}-${row}-${era}`) * GLYPHS.length)], column * CELL_WIDTH, row * CELL_HEIGHT)
      }
    }
  }, [frame, width, height, strength])

  return <canvas ref={canvas} width={width} height={height} style={{ position: 'absolute', inset: 0, maskImage: RAIN_FADE, WebkitMaskImage: RAIN_FADE }} />
}

export function Backdrop({ sky, rain }: { sky: number; rain: number }) {
  const frame = useCurrentFrame()
  const drift = Math.sin(frame / 110) * 26

  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <AbsoluteFill style={{ background: SKY, opacity: sky }} />
      <GlyphRain strength={rain} />
      <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.55 + sky * 0.45 }}>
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
          <path d="M-80 500 C 220 330 520 250 760 262 S 1250 320 1520 440 L1520 900 L-80 900 Z" fill="url(#dune-back)" transform={`translate(${drift * 0.4} 0)`} />
          <path d="M-80 705 C 250 640 520 770 800 700 S 1230 610 1520 668 L1520 900 L-80 900 Z" fill="url(#dune-front)" transform={`translate(${-drift} 0)`} />
        </g>
      </svg>
    </AbsoluteFill>
  )
}
