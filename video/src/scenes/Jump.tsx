import type { CSSProperties, ReactNode } from 'react'
import { Easing, useCurrentFrame } from 'remotion'
import { COLOR, FONT, tween } from '../theme'
import { cue } from '../timing'
import type { SceneTiming } from '../timing'
import { Chip, LABEL, Latex, Panel, Stage, Title, usePop } from '../ui'

const TOP = 280
const HEADER = 96
const ROW_HEIGHT = 44
const TARGET_LINE = 42
const TARGET_ROW = 4
const TARGET_Y = TOP + HEADER + TARGET_ROW * ROW_HEIGHT + ROW_HEIGHT / 2
const PICKED = 'Token-bucket limiter'
const BULLET_TOP = 234
const BULLET_HEIGHT = 28
const PAGE_TOP = TARGET_Y - TOP - BULLET_TOP - BULLET_HEIGHT / 2
const FILLER = ['\\usepackage{enumitem}', '\\setlength{\\parindent}{0pt}', '', '\\section{Education}', '\\entry{B.Tech, Computer Science}{2026}', '', '\\section{Skills}', 'Python, PostgreSQL, Docker', '']
const LINES = Array.from({ length: 56 }, (_, i) => (i + 1 === TARGET_LINE ? `  \\item ${PICKED} in Python` : i + 1 === TARGET_LINE - 1 ? '\\begin{itemize}' : i + 1 === TARGET_LINE + 1 ? '  \\item Quotas stored in PostgreSQL' : FILLER[i % FILLER.length]))
const SELECTION = 'rgba(90, 150, 255, 0.4)'

const pdfLine = (top: number, style: CSSProperties, children: ReactNode) => (
  <div key={top} style={{ position: 'absolute', left: 50, right: 50, top, display: 'flex', justifyContent: 'space-between', lineHeight: `${BULLET_HEIGHT}px`, ...style }}>
    {children}
  </div>
)

export function Jump({ scene }: { scene: SceneTiming }) {
  const frame = useCurrentFrame()
  const [select, jump] = [cue(scene, 0), cue(scene, 0.61)]
  const dragged = tween(frame, [select + 4, select + 30], [0, 1], Easing.inOut(Easing.cubic))
  const scroll = tween(frame, [jump, jump + 18]) * (TARGET_LINE - 1 - TARGET_ROW) * ROW_HEIGHT
  const landed = tween(frame, [jump + 13, jump + 21])
  const comet = tween(frame, [jump - 3, jump + 13], [0, 1], Easing.inOut(Easing.quad))
  const line = usePop(jump + 15, 10)
  const heading: CSSProperties = { fontWeight: 700, fontSize: 21, letterSpacing: '0.04em', borderBottom: `2px solid ${COLOR.ink}` }

  return (
    <Stage duration={scene.duration}>
      <Title
        kicker="03 / Navigate"
        items={[
          { text: 'Select text in the PDF.', at: select - 4 },
          { text: 'Jump to its source.', at: jump },
        ]}
      />
      <Panel style={{ left: 140, top: TOP, width: 880, height: 690, padding: 0 }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: HEADER, bottom: 0, overflow: 'hidden', fontFamily: FONT.mono, fontSize: 23, lineHeight: `${ROW_HEIGHT}px`, whiteSpace: 'pre' }}>
          <div style={{ transform: `translateY(${-scroll}px)` }}>
            {LINES.map((text, i) => {
              const target = i + 1 === TARGET_LINE
              return (
                <div key={i} style={{ display: 'flex', height: ROW_HEIGHT, background: target ? `rgba(242, 184, 102, ${landed * 0.16})` : undefined }}>
                  <span style={{ width: 84, paddingRight: 26, boxSizing: 'border-box', textAlign: 'right', color: target && landed > 0.5 ? COLOR.amber : COLOR.faint }}>{i + 1}</span>
                  {target ? (
                    <span>
                      <Latex text={'  \\item '} />
                      <span style={{ background: `rgba(90, 150, 255, ${landed * 0.45})`, borderRadius: 4 }}>{PICKED}</span> in Python
                    </span>
                  ) : (
                    <span>
                      <Latex text={text} />
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
        <div style={{ ...LABEL, position: 'absolute', left: 34, top: 30 }}>Editor</div>
        <div style={{ position: 'absolute', left: 34, top: 55, fontSize: 28, fontWeight: 650 }}>resume.tex</div>
        <Chip color={COLOR.amber} style={{ position: 'absolute', right: 30, top: HEADER + TARGET_ROW * ROW_HEIGHT - 1, transform: `scale(${line})`, transformOrigin: 'right center' }}>
          Line {TARGET_LINE}
        </Chip>
      </Panel>
      <Panel style={{ left: 1050, top: TOP, width: 730, height: 690, padding: 0, background: 'radial-gradient(120% 80% at 50% 0%, #2a1a26 0%, #121214 60%)' }}>
        <div style={{ ...LABEL, position: 'absolute', left: 34, top: 14 }}>PDF</div>
        <div style={{ position: 'absolute', left: 55, top: PAGE_TOP, width: 620, height: 760, background: '#fff', color: COLOR.ink, fontFamily: FONT.serif, fontSize: 24, boxShadow: '0 20px 60px rgba(0, 0, 0, 0.6)' }}>
          {pdfLine(40, { justifyContent: 'center', fontSize: 38, fontWeight: 700 }, 'Alex Morgan')}
          {pdfLine(84, { justifyContent: 'center', fontSize: 17 }, 'alex@example.com | example.com')}
          {pdfLine(140, heading, 'PROJECTS')}
          {pdfLine(190, { fontWeight: 700 }, [<span key="a">Rate limiter</span>, <span key="b">2025</span>])}
          {pdfLine(
            BULLET_TOP,
            { justifyContent: 'flex-start', gap: 12, paddingLeft: 14 },
            <>
              <span>&bull;</span>
              <span>
                <span style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: -2, top: -1, bottom: -3, width: `${dragged * 102}%`, background: SELECTION }} />
                  <span style={{ position: 'relative' }}>{PICKED}</span>
                  <svg width="30" height="38" viewBox="0 0 20 26" style={{ position: 'absolute', left: `${dragged * 100}%`, top: 12, opacity: tween(frame, [select, select + 6]) }}>
                    <path d="M2 1.5v19l5-4.6 3.3 7.6 3-1.3-3.3-7.5H17z" fill="#111" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
                  </svg>
                </span>{' '}
                in Python
              </span>
            </>,
          )}
          {pdfLine(BULLET_TOP + 34, { justifyContent: 'flex-start', gap: 12, paddingLeft: 14 }, [<span key="a">&bull;</span>, <span key="b">Quotas stored in PostgreSQL</span>])}
          {pdfLine(BULLET_TOP + 68, { justifyContent: 'flex-start', gap: 12, paddingLeft: 14 }, [<span key="a">&bull;</span>, <span key="b">Deployed with Docker</span>])}
          {pdfLine(BULLET_TOP + 126, heading, 'SKILLS')}
          {pdfLine(BULLET_TOP + 172, {}, 'Python, PostgreSQL, Docker')}
          {pdfLine(BULLET_TOP + 230, heading, 'EDUCATION')}
          {pdfLine(BULLET_TOP + 276, { fontWeight: 700 }, [<span key="a">B.Tech, Computer Science</span>, <span key="b">2026</span>])}
        </div>
      </Panel>
      <div
        style={{
          position: 'absolute',
          left: 1180 - comet * 820,
          top: TARGET_Y - 4,
          width: 300,
          height: 8,
          borderRadius: 4,
          background: `linear-gradient(90deg, ${COLOR.blue}, transparent)`,
          boxShadow: `0 0 30px 4px rgba(127, 178, 255, 0.5)`,
          opacity: Math.sin(comet * Math.PI),
        }}
      />
    </Stage>
  )
}
