import { Easing, useCurrentFrame } from 'remotion'
import { COLOR, FONT, tween } from '../theme'
import { cue } from '../timing'
import type { SceneTiming } from '../timing'
import { Bars, Chip, Latex, Panel, Stage, Title, usePop } from '../ui'

const TOP = 290
const HEIGHT = 680
const RECORD = [
  ['Rate limiter service', 'Python, Redis'],
  ['Inventory dashboard', 'React, PostgreSQL'],
  ['Internship, Acme Labs', 'Backend, six months'],
  ['Hackathon winner', 'Team of four'],
  ['Cloud certificate', 'Containers, deploys'],
]
const NEEDS = ['Python', 'REST APIs', 'PostgreSQL', 'Docker']
const CODE = ['\\section{Projects}', '\\entry{Rate limiter}{2025}', '\\begin{itemize}', '  \\item Token-bucket limiter in Python', '  \\item Quotas stored in PostgreSQL', '  \\item Deployed with Docker', '\\end{itemize}']
const CODE_LENGTH = CODE.join('').length
const CODE_STARTS = CODE.map((_, i) => CODE.slice(0, i).join('').length)
const SPARKS = 10
const SPARK_FRAMES = 24

function RecordRow({ title, detail, at }: { title: string; detail: string; at: number }) {
  const pop = usePop(at)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18, height: 92, opacity: Math.min(1, pop * 1.4), transform: `translateX(${(1 - pop) * -40}px)` }}>
      <div style={{ width: 12, height: 12, borderRadius: 6, background: COLOR.rose, boxShadow: `0 0 18px ${COLOR.rose}` }} />
      <div>
        <div style={{ fontSize: 27, fontWeight: 600 }}>{title}</div>
        <div style={{ fontSize: 21, color: COLOR.muted }}>{detail}</div>
      </div>
    </div>
  )
}

export function Tailor({ scene }: { scene: SceneTiming }) {
  const frame = useCurrentFrame()
  const [record, paste, write, latex] = [cue(scene, 0), cue(scene, 0.42), cue(scene, 0.63), cue(scene, 0.9)]
  const job = usePop(paste - 6)
  const pasted = usePop(paste + 4, 10)
  const result = usePop(write - 6)
  const page = usePop(latex + 4, 11)
  const badge = tween(frame, [latex, latex + 8]) * (0.75 + 0.25 * Math.sin((frame - latex) / 3))
  const typed = Math.round(tween(frame, [write, latex], [0, CODE_LENGTH], Easing.linear))

  return (
    <Stage duration={scene.duration}>
      <Title
        kicker="01 / Tailor"
        items={[
          { text: 'Keep one record.', at: record - 4 },
          { text: 'Paste the job.', at: paste },
          { text: 'Get a tailored resume.', at: write },
          { text: 'In LaTeX.', at: latex },
        ]}
      />
      <Panel label="Your record" title="Everything you have done" style={{ left: 110, top: TOP, width: 450, height: HEIGHT }}>
        <div style={{ marginTop: 18 }}>
          {RECORD.map(([title, detail], i) => (
            <RecordRow key={title} title={title} detail={detail} at={record + i * 9} />
          ))}
        </div>
      </Panel>
      <Panel
        label="The job"
        title="Backend Engineer, Acme"
        style={{ left: 600, top: TOP, width: 470, height: HEIGHT, opacity: Math.min(1, job * 1.4), transform: `translateY(${(1 - job) * 160}px)`, borderColor: `rgba(255, 255, 255, ${0.14 + (1 - pasted) * job * 0.6})` }}
      >
        <div style={{ margin: '26px 0 30px' }}>
          <Bars widths={[100, 92, 96, 58]} />
        </div>
        <div style={{ fontSize: 21, color: COLOR.muted, marginBottom: 14 }}>Looking for</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
          {NEEDS.map((need, i) => (
            <Chip key={need} color={frame >= write + 8 + i * 8 ? COLOR.green : COLOR.text}>
              {need}
            </Chip>
          ))}
        </div>
        <div style={{ margin: '34px 0 0' }}>
          <Bars widths={[88, 97, 70]} />
        </div>
        <Chip style={{ position: 'absolute', right: 26, top: 26, height: 40, fontSize: 19, transform: `scale(${pasted})` }}>Pasted</Chip>
      </Panel>
      <Panel
        label="Tailored resume"
        title="Acme, Backend Engineer"
        style={{ left: 1110, top: TOP, width: 700, height: HEIGHT, opacity: Math.min(1, result * 1.4), transform: `translateX(${(1 - result) * 120}px)` }}
      >
        <Chip color={COLOR.green} style={{ position: 'absolute', right: 26, top: 26, height: 40, fontSize: 19, opacity: 0.35 + badge * 0.65, boxShadow: `0 0 ${badge * 40}px ${COLOR.green}` }}>
          LaTeX
        </Chip>
        <div style={{ marginTop: 30, fontFamily: FONT.mono, fontSize: 25, lineHeight: '50px', whiteSpace: 'pre' }}>
          {CODE.map((line, i) => {
            const visible = line.slice(0, Math.max(0, typed - CODE_STARTS[i]))
            return (
              <div key={i} style={{ display: 'flex', gap: 22 }}>
                <span style={{ width: 28, textAlign: 'right', color: COLOR.faint }}>{i + 1}</span>
                <span>
                  <Latex text={visible} />
                  {visible.length > 0 && visible.length < line.length && <span style={{ color: COLOR.rose }}>|</span>}
                </span>
              </div>
            )
          })}
        </div>
      </Panel>
      {Array.from({ length: SPARKS }, (_, i) => {
        const travel = tween(frame, [write - 8 + i * 3, write - 8 + i * 3 + SPARK_FRAMES], [0, 1], Easing.inOut(Easing.quad))
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: 540 + travel * 590,
              top: 500 + (i % 5) * 52,
              width: 46,
              height: 6,
              borderRadius: 3,
              background: `linear-gradient(90deg, transparent, ${i % 2 ? COLOR.rose : COLOR.lilac})`,
              boxShadow: `0 0 16px ${COLOR.rose}`,
              opacity: Math.sin(travel * Math.PI),
            }}
          />
        )
      })}
      <div style={{ position: 'absolute', left: 1560, top: 640, opacity: Math.min(1, page * 1.4), transform: `translateY(${(1 - page) * 120}px) rotate(${4 + (1 - page) * 10}deg)` }}>
        <div style={{ width: 250, height: 330, boxSizing: 'border-box', padding: '28px 26px', borderRadius: 8, background: COLOR.paper, boxShadow: '0 30px 90px rgba(0, 0, 0, 0.7)' }}>
          <div style={{ width: '58%', height: 15, margin: '0 auto 22px', borderRadius: 8, background: COLOR.ink }} />
          {[0, 1].map((section) => (
            <div key={section} style={{ marginBottom: 20 }}>
              <div style={{ height: 2, marginBottom: 10, background: COLOR.ink }} />
              <Bars widths={[96, 86, 90, 62]} color={section ? '#d6d6d0' : '#f0c98f'} height={8} gap={8} />
            </div>
          ))}
        </div>
        <Chip color={COLOR.green} style={{ position: 'absolute', left: -40, bottom: -20, height: 42, fontSize: 20 }}>
          PDF ready
        </Chip>
      </div>
    </Stage>
  )
}
