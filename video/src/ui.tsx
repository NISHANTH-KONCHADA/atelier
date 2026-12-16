import type { CSSProperties, ReactNode } from 'react'
import { AbsoluteFill, Easing, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import { COLOR, FONT, tween } from './theme'

const LATEX_TOKEN = /(\\[a-zA-Z]+|[{}[\]]|(?<!\\)%.*$)/
const ENTER_FRAMES = 12
const EXIT_FRAMES = 7
const PUSH_IN = 0.018
const WORDMARK = 'Atelier'

export const PIXEL: CSSProperties = { fontFamily: FONT.pixel, fontWeight: 800, fontVariationSettings: "'ROND' 60", letterSpacing: '-0.04em' }
export const LABEL: CSSProperties = { fontFamily: FONT.mono, fontSize: 19, letterSpacing: '0.14em', textTransform: 'uppercase', color: COLOR.faint }

export function usePop(at: number, damping = 13): number {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  return spring({ frame: frame - at, fps, config: { damping, stiffness: 170, mass: 0.7 } })
}

export function Stage({ duration, cutIn = false, children }: { duration: number; cutIn?: boolean; children: ReactNode }) {
  const frame = useCurrentFrame()
  const enter = cutIn ? 1 : tween(frame, [0, ENTER_FRAMES])
  const exit = tween(frame, [duration - EXIT_FRAMES, duration], [0, 1], Easing.in(Easing.cubic))
  const blur = (1 - enter + exit) * 10
  const push = (frame / duration) * PUSH_IN

  return (
    <AbsoluteFill
      style={{
        opacity: enter * (1 - exit),
        transform: `translateY(${(1 - enter) * 50}px) scale(${0.97 + enter * 0.03 + exit * 0.05 + push})`,
        filter: blur > 0.05 ? `blur(${blur}px)` : undefined,
        color: COLOR.text,
        fontFamily: FONT.sans,
      }}
    >
      {children}
    </AbsoluteFill>
  )
}

export function Title({ kicker, items }: { kicker: string; items: { text: string; at: number }[] }) {
  const frame = useCurrentFrame()

  return (
    <div style={{ position: 'absolute', top: 58, left: 0, right: 0, textAlign: 'center' }}>
      <div style={LABEL}>{kicker}</div>
      <div style={{ position: 'relative', height: 110, marginTop: 10 }}>
        {items.map((item, i) => {
          const next = items[i + 1]?.at
          const enter = tween(frame, [item.at, item.at + 10])
          const exit = next === undefined ? 0 : tween(frame, [next - 5, next + 1])
          return (
            <div key={item.text} style={{ ...PIXEL, position: 'absolute', inset: 0, fontSize: 88, lineHeight: '110px', opacity: enter * (1 - exit), transform: `translateY(${(1 - enter) * 46 - exit * 46}px)` }}>
              {item.text}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function Panel({ label, title, style, children }: { label?: string; title?: ReactNode; style: CSSProperties; children?: ReactNode }) {
  return (
    <div
      style={{
        position: 'absolute',
        boxSizing: 'border-box',
        padding: '30px 34px',
        border: `1px solid ${COLOR.line}`,
        borderRadius: 28,
        background: COLOR.surface,
        boxShadow: '0 40px 120px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
        overflow: 'hidden',
        ...style,
      }}
    >
      {label && <div style={LABEL}>{label}</div>}
      {title && <div style={{ marginTop: 8, fontSize: 31, fontWeight: 650, letterSpacing: '-0.02em' }}>{title}</div>}
      {children}
    </div>
  )
}

export function Latex({ text }: { text: string }) {
  return (
    <>
      {text.split(LATEX_TOKEN).map((part, i) => (
        <span key={i} style={{ color: part.startsWith('\\') ? COLOR.green : /^[{}[\]]$/.test(part) ? COLOR.lilac : part.startsWith('%') ? COLOR.amber : undefined }}>
          {part}
        </span>
      ))}
    </>
  )
}

export function Chip({ children, color = COLOR.text, style }: { children: ReactNode; color?: string; style?: CSSProperties }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 10,
        height: 46,
        padding: '0 20px',
        border: `1px solid ${color === COLOR.text ? COLOR.line : color}`,
        borderRadius: 999,
        background: color === COLOR.text ? COLOR.block : `color-mix(in srgb, ${color} 16%, #0d0d10)`,
        color,
        fontSize: 22,
        fontWeight: 600,
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {children}
    </span>
  )
}

export function Bars({ widths, color = 'rgba(255, 255, 255, 0.16)', height = 12, gap = 14 }: { widths: number[]; color?: string; height?: number; gap?: number }) {
  return (
    <div style={{ display: 'grid', gap }}>
      {widths.map((width, i) => (
        <div key={i} style={{ width: `${width}%`, height, borderRadius: height, background: color }} />
      ))}
    </div>
  )
}

export function Mark({ size }: { size: number }) {
  return (
    <div style={{ display: 'grid', placeItems: 'center', width: size, height: size, border: '2px solid rgba(255, 255, 255, 0.4)', borderRadius: '50%', background: '#0b0b0c', boxSizing: 'border-box' }}>
      <svg width={size * 0.56} height={size * 0.56} viewBox="7 6 18 19">
        <path d="M9.5 23 16 8.5 22.5 23M12.2 17.5h7.6" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  )
}

export function Lockup({ at, top }: { at: number; top: number }) {
  const frame = useCurrentFrame()
  const pop = usePop(at, 11)
  const flash = tween(frame, [at, at + 12], [0.85, 0], Easing.out(Easing.quad))

  return (
    <>
      {[0, 7].map((delay) => {
        const spread = tween(frame, [at + delay, at + delay + 34])
        return (
          <div
            key={delay}
            style={{
              position: 'absolute',
              left: 960,
              top: top + 100,
              width: 200 + spread * 1900,
              height: 200 + spread * 1900,
              border: '2px solid #fff',
              borderRadius: '50%',
              opacity: frame < at ? 0 : (1 - spread) * 0.55,
              transform: 'translate(-50%, -50%)',
            }}
          />
        )
      })}
      <div style={{ position: 'absolute', left: 860, top, transform: `scale(${pop})`, opacity: Math.min(1, pop * 2) }}>
        <Mark size={200} />
      </div>
      <div style={{ ...PIXEL, position: 'absolute', top: top + 215, left: 0, right: 0, textAlign: 'center', fontSize: 250, lineHeight: 1 }}>
        {[...WORDMARK].map((letter, i) => {
          const shown = tween(frame, [at + 5 + i * 2, at + 17 + i * 2])
          return (
            <span key={i} style={{ display: 'inline-block', opacity: shown, transform: `translateY(${(1 - shown) * 70}px)` }}>
              {letter}
            </span>
          )
        })}
      </div>
      {frame >= at && <AbsoluteFill style={{ background: '#fff', opacity: flash }} />}
    </>
  )
}
