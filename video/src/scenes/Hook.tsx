import { Fragment } from 'react'
import { useCurrentFrame } from 'remotion'
import { COLOR, tween } from '../theme'
import type { SceneTiming } from '../timing'
import { Bars, Chip, LABEL, PIXEL, Stage, usePop } from '../ui'

const CENTER = { x: 960, y: 680 }
const PAGE = { width: 330, height: 430 }
const CARD = { width: 400, height: 168 }
const JOBS = [
  { title: 'Backend Engineer', x: -610, y: -150 },
  { title: 'Data Analyst', x: 610, y: -130 },
  { title: 'ML Engineer', x: -590, y: 180 },
  { title: 'DevOps Engineer', x: 600, y: 190 },
]
const WORDS = ['One', 'resume', "doesn't", 'fit', 'every', 'job.']
const LINE_BREAK_AFTER = 3
const JOB_EVERY = 12
const REJECT_AFTER = 13
const jobAt = (index: number): number => 2 + index * JOB_EVERY

function Job({ title, x, y, at }: { title: string; x: number; y: number; at: number }) {
  const pop = usePop(at)
  const rejected = usePop(at + REJECT_AFTER, 9)

  return (
    <div
      style={{
        position: 'absolute',
        left: CENTER.x + x - CARD.width / 2,
        top: CENTER.y + y - CARD.height / 2,
        width: CARD.width,
        height: CARD.height,
        boxSizing: 'border-box',
        padding: '22px 26px',
        border: `1px solid ${rejected > 0.5 ? COLOR.red : COLOR.line}`,
        borderRadius: 22,
        background: COLOR.surface,
        opacity: Math.min(1, pop * 1.5),
        transform: `translateX(${(1 - pop) * Math.sign(x) * 260}px) scale(${0.8 + pop * 0.2})`,
      }}
    >
      <div style={{ ...LABEL, fontSize: 15 }}>Job posting</div>
      <div style={{ margin: '6px 0 16px', fontSize: 30, fontWeight: 650, letterSpacing: '-0.02em' }}>{title}</div>
      <Bars widths={[92, 64]} height={10} gap={10} />
      <Chip color={COLOR.red} style={{ position: 'absolute', right: -18, top: -22, height: 42, fontSize: 20, transform: `scale(${rejected}) rotate(${(1 - rejected) * -14}deg)` }}>
        Not a fit
      </Chip>
    </div>
  )
}

export function Hook({ scene }: { scene: SceneTiming }) {
  const frame = useCurrentFrame()
  const shake = JOBS.reduce((total, _, i) => {
    const since = frame - jobAt(i) - REJECT_AFTER
    return since < 0 ? total : total + Math.sin(since * 1.5) * 3 * Math.exp(-since / 5)
  }, 0)

  return (
    <Stage duration={scene.duration}>
      <div style={{ ...PIXEL, position: 'absolute', top: 70, left: 0, right: 0, textAlign: 'center', fontSize: 104, lineHeight: 1.08 }}>
        {WORDS.map((word, i) => {
          const shown = tween(frame, [scene.voice + (i * scene.voiceLength) / WORDS.length - 3, scene.voice + (i * scene.voiceLength) / WORDS.length + 7])
          return (
            <Fragment key={word}>
              <span style={{ display: 'inline-block', margin: '0 0.16em', opacity: shown, transform: `translateY(${(1 - shown) * 50}px)`, color: i === 2 || i === 3 ? COLOR.rose : undefined }}>
                {word}
              </span>
              {i === LINE_BREAK_AFTER && <br />}
            </Fragment>
          )
        })}
      </div>
      <svg width="1920" height="1080" style={{ position: 'absolute', inset: 0 }}>
        {JOBS.map((job, i) => {
          const side = Math.sign(job.x)
          const drawn = tween(frame, [jobAt(i) + 4, jobAt(i) + REJECT_AFTER])
          return (
            <line
              key={job.title}
              x1={CENTER.x + job.x - (side * CARD.width) / 2}
              y1={CENTER.y + job.y}
              x2={CENTER.x + (side * PAGE.width) / 2 + side * 14}
              y2={CENTER.y + job.y * 0.45}
              pathLength={1}
              strokeDasharray={1}
              strokeDashoffset={1 - drawn}
              stroke={frame >= jobAt(i) + REJECT_AFTER ? COLOR.red : '#fff'}
              strokeWidth={3}
              strokeLinecap="round"
              opacity={0.7}
            />
          )
        })}
      </svg>
      <div
        style={{
          position: 'absolute',
          left: CENTER.x - PAGE.width / 2,
          top: CENTER.y - PAGE.height / 2,
          width: PAGE.width,
          height: PAGE.height,
          boxSizing: 'border-box',
          padding: '36px 34px',
          borderRadius: 10,
          background: COLOR.paper,
          boxShadow: '0 40px 110px rgba(0, 0, 0, 0.7)',
          transform: `rotate(${-3 + shake}deg) translateX(${shake * 3}px)`,
        }}
      >
        <div style={{ width: '56%', height: 20, margin: '0 auto 12px', borderRadius: 10, background: COLOR.ink }} />
        <div style={{ width: '74%', height: 9, margin: '0 auto 30px', borderRadius: 9, background: '#c9c9c4' }} />
        {[0, 1, 2].map((section) => (
          <div key={section} style={{ marginBottom: 26 }}>
            <div style={{ width: '34%', height: 11, marginBottom: 8, borderRadius: 11, background: COLOR.ink }} />
            <div style={{ height: 2, marginBottom: 12, background: COLOR.ink }} />
            <Bars widths={[96, 88, 70]} color="#d6d6d0" height={9} gap={9} />
          </div>
        ))}
      </div>
      {JOBS.map((job, i) => (
        <Job key={job.title} {...job} at={jobAt(i)} />
      ))}
    </Stage>
  )
}
