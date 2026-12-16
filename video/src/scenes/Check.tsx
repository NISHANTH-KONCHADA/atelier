import { Easing, useCurrentFrame } from 'remotion'
import { COLOR, FONT, tween } from '../theme'
import { cue } from '../timing'
import type { SceneTiming } from '../timing'
import { Chip, LABEL, Latex, Panel, Stage, Title, usePop } from '../ui'

interface Row {
  before: string
  after: string
  kind?: 'changed' | 'added'
  flagged?: boolean
}

const ROWS: Row[] = [
  { before: '\\section{Projects}', after: '\\section{Projects}' },
  { before: '\\entry{Inventory dashboard}{2024}', after: '\\entry{Rate limiter}{2025}', kind: 'changed' },
  { before: '\\item Charts built in React', after: '\\item Token-bucket limiter in Python', kind: 'changed' },
  { before: '\\item Unit tests for every view', after: '\\item Quotas stored in PostgreSQL', kind: 'changed' },
  { before: '', after: '\\item Deployed with Docker', kind: 'added' },
  { before: '\\section{Skills}', after: '\\section{Skills}' },
  { before: 'JavaScript, React, Python', after: 'Python, PostgreSQL, Docker', kind: 'changed' },
  { before: '', after: '\\item Cut latency by 40\\%', kind: 'added', flagged: true },
]
const CHANGES = ROWS.filter((row) => row.kind).length
const ORDER = ROWS.map((_, i) => ROWS.slice(0, i).filter((row) => row.kind).length)
const ROW_HEIGHT = 60
const BODY_TOP = 150
const TINT = { changed: COLOR.amber, added: COLOR.green }

function Tick() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={COLOR.green} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5 10 17.5 19 7" />
    </svg>
  )
}

export function Check({ scene }: { scene: SceneTiming }) {
  const frame = useCurrentFrame()
  const [show, trace, flag] = [cue(scene, 0), cue(scene, 0.43), cue(scene, 0.87)]
  const scan = tween(frame, [trace, flag - 4], [0, 1], Easing.inOut(Easing.quad))
  const flagged = usePop(flag, 9)
  const jolt = frame >= flag ? Math.sin((frame - flag) * 1.6) * 10 * Math.exp(-(frame - flag) / 5) : 0
  const count = Math.round(tween(frame, [show + 4, show + 44], [0, CHANGES], Easing.linear))

  return (
    <Stage duration={scene.duration}>
      <Title
        kicker="02 / Check"
        items={[
          { text: 'Every change, highlighted.', at: show - 4 },
          { text: "Can't trace it to you?", at: trace },
          { text: 'Flagged.', at: flag },
        ]}
      />
      <Panel label="Review" title="Acme, Backend Engineer" style={{ left: 200, top: 280, width: 1520, height: 690 }}>
        <Chip color={COLOR.amber} style={{ position: 'absolute', right: 34, top: 38 }}>
          {count} changes
        </Chip>
        <div style={{ ...LABEL, position: 'absolute', left: 34, top: BODY_TOP - 34, fontSize: 16 }}>Master</div>
        <div style={{ ...LABEL, position: 'absolute', left: 774, top: BODY_TOP - 34, fontSize: 16 }}>Tailored</div>
        <div style={{ position: 'absolute', left: 34, right: 34, top: BODY_TOP, fontFamily: FONT.mono, fontSize: 24, lineHeight: `${ROW_HEIGHT}px`, whiteSpace: 'pre' }}>
          {ROWS.map((row, i) => {
            const sweep = row.kind ? tween(frame, [show + 4 + ORDER[i] * 6, show + 16 + ORDER[i] * 6]) : 0
            const alarm = row.flagged ? flagged : 0
            const tint = alarm > 0.01 ? COLOR.red : row.kind ? TINT[row.kind] : 'transparent'
            const passed = scan * ROWS.length >= i + 0.8
            return (
              <div key={i} style={{ display: 'flex', height: ROW_HEIGHT, transform: row.flagged ? `translateX(${jolt}px)` : undefined }}>
                <div style={{ width: 740, color: COLOR.muted, opacity: 1 - sweep * 0.35, textDecoration: sweep > 0.5 && row.kind === 'changed' ? 'line-through' : undefined }}>
                  <Latex text={row.before} />
                </div>
                <div style={{ position: 'relative', flex: 1, paddingLeft: 22 }}>
                  <div style={{ position: 'absolute', inset: '5px 0', width: `${sweep * 100}%`, borderLeft: `4px solid ${tint}`, borderRadius: 6, background: `color-mix(in srgb, ${tint} ${16 + alarm * 14}%, transparent)`, boxSizing: 'border-box', opacity: sweep > 0 ? 1 : 0 }} />
                  <span style={{ position: 'relative', opacity: row.kind ? sweep : 1 }}>
                    <Latex text={row.after} />
                  </span>
                  {row.kind && !row.flagged && passed && (
                    <span style={{ position: 'absolute', right: 18, top: 17, display: 'flex' }}>
                      <Tick />
                    </span>
                  )}
                </div>
              </div>
            )
          })}
          <div style={{ position: 'absolute', left: 740, right: 0, top: scan * ROWS.length * ROW_HEIGHT - 2, height: 4, borderRadius: 2, background: COLOR.lilac, boxShadow: `0 0 26px 6px ${COLOR.lilac}`, opacity: Math.sin(scan * Math.PI) > 0.02 ? 0.9 : 0 }} />
        </div>
        <Chip color={COLOR.red} style={{ position: 'absolute', right: 34, top: BODY_TOP + (ROWS.length - 1) * ROW_HEIGHT + 7, transform: `scale(${flagged})`, transformOrigin: 'right center', boxShadow: `0 0 ${flagged * 46}px rgba(255, 122, 133, 0.55)` }}>
          Not in your record: 40%
        </Chip>
      </Panel>
    </Stage>
  )
}
