import { useCurrentFrame } from 'remotion'
import { BRAND_PATHS, EVEN_ODD_BRANDS } from '../../../src/site/brands'
import { COLOR, FONT, tween } from '../theme'
import { cue } from '../timing'
import type { SceneTiming } from '../timing'
import { Mark, PIXEL, Stage, Title, usePop } from '../ui'

type Point = [number, number]

const AGENTS = ['Devin', 'Claude', 'Cursor', 'OpenAI', 'Gemini']
const TOOLS = ['read_knowledge_base', 'search_knowledge_base', 'add_to_knowledge_base', 'list_resumes', 'get_resume', 'tailor_resume']
const HUB = { left: 770, top: 500, width: 380, height: 250 }
const HUB_Y = HUB.top + HUB.height / 2
const AGENT = { left: 200, width: 320, height: 84, top: 290, gap: 122 }
const TOOL = { left: 1330, width: 420, height: 66, top: 292, gap: 105 }
const SIGNAL_FRAMES = 26
const agentY = (index: number): number => AGENT.top + index * AGENT.gap + AGENT.height / 2
const toolY = (index: number): number => TOOL.top + index * TOOL.gap + TOOL.height / 2

function Wire({ from, to, at, color }: { from: Point; to: Point; at: number; color: string }) {
  const frame = useCurrentFrame()
  const drawn = tween(frame, [at, at + 12])
  const middle = (from[0] + to[0]) / 2
  const travel = ((frame - at - 12) % SIGNAL_FRAMES) / SIGNAL_FRAMES
  const inverse = 1 - travel
  const x = inverse ** 3 * from[0] + 3 * inverse * travel * middle + travel ** 3 * to[0]
  const y = inverse ** 3 * from[1] + 3 * inverse ** 2 * travel * from[1] + 3 * inverse * travel ** 2 * to[1] + travel ** 3 * to[1]

  return (
    <>
      <path d={`M${from[0]} ${from[1]} C${middle} ${from[1]} ${middle} ${to[1]} ${to[0]} ${to[1]}`} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - drawn} fill="none" stroke="rgba(255, 255, 255, 0.28)" strokeWidth={2.5} />
      {frame >= at + 12 && <circle cx={x} cy={y} r={7} fill={color} opacity={Math.sin(travel * Math.PI)} style={{ filter: `drop-shadow(0 0 10px ${color})` }} />}
    </>
  )
}

function Agent({ name, index, at }: { name: string; index: number; at: number }) {
  const pop = usePop(at)
  return (
    <div
      style={{
        position: 'absolute',
        left: AGENT.left,
        top: AGENT.top + index * AGENT.gap,
        width: AGENT.width,
        height: AGENT.height,
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        gap: 20,
        padding: '0 18px',
        border: `1px solid ${COLOR.line}`,
        borderRadius: 999,
        background: COLOR.surface,
        fontSize: 32,
        fontWeight: 600,
        opacity: Math.min(1, pop * 1.4),
        transform: `translateX(${(1 - pop) * -120}px)`,
      }}
    >
      <span style={{ display: 'grid', placeItems: 'center', width: 54, height: 54, borderRadius: '50%', background: '#fff', color: '#111' }}>
        <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" fillRule={EVEN_ODD_BRANDS.has(name) ? 'evenodd' : undefined}>
          <path d={BRAND_PATHS[name]} />
        </svg>
      </span>
      {name}
    </div>
  )
}

function Tool({ name, index, at }: { name: string; index: number; at: number }) {
  const pop = usePop(at)
  return (
    <div
      style={{
        position: 'absolute',
        left: TOOL.left,
        top: TOOL.top + index * TOOL.gap,
        width: TOOL.width,
        height: TOOL.height,
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '0 24px',
        border: `1px solid ${COLOR.line}`,
        borderRadius: 16,
        background: COLOR.surface,
        fontFamily: FONT.mono,
        fontSize: 25,
        opacity: Math.min(1, pop * 1.4),
        transform: `scale(${0.7 + pop * 0.3})`,
        transformOrigin: 'left center',
      }}
    >
      <span style={{ width: 11, height: 11, borderRadius: 6, background: COLOR.green, boxShadow: `0 0 14px ${COLOR.green}` }} />
      {name}
    </div>
  )
}

export function Agents({ scene }: { scene: SceneTiming }) {
  const frame = useCurrentFrame()
  const [plug, protocol] = [cue(scene, 0), cue(scene, 0.69)]
  const agentAt = (index: number): number => plug - 5 + index * 7
  const toolAt = (index: number): number => protocol - 26 + index * 5
  const pulse = usePop(protocol, 8)
  const ring = tween(frame, [protocol, protocol + 26])

  return (
    <Stage duration={scene.duration}>
      <Title
        kicker="04 / Agents"
        items={[
          { text: 'Your AI agents plug in.', at: plug - 4 },
          { text: 'Over MCP.', at: protocol },
        ]}
      />
      <svg width="1920" height="1080" style={{ position: 'absolute', inset: 0 }}>
        {AGENTS.map((name, i) => (
          <Wire key={name} from={[AGENT.left + AGENT.width, agentY(i)]} to={[HUB.left, HUB_Y]} at={agentAt(i) + 6} color={COLOR.rose} />
        ))}
        {TOOLS.map((name, i) => (
          <Wire key={name} from={[HUB.left + HUB.width, HUB_Y]} to={[TOOL.left, toolY(i)]} at={toolAt(i) - 4} color={COLOR.green} />
        ))}
      </svg>
      {AGENTS.map((name, i) => (
        <Agent key={name} name={name} index={i} at={agentAt(i)} />
      ))}
      {TOOLS.map((name, i) => (
        <Tool key={name} name={name} index={i} at={toolAt(i)} />
      ))}
      <div style={{ position: 'absolute', left: HUB.left - ring * 90, top: HUB.top - ring * 90, width: HUB.width + ring * 180, height: HUB.height + ring * 180, boxSizing: 'border-box', border: `2px solid ${COLOR.amber}`, borderRadius: 36 + ring * 60, opacity: frame < protocol ? 0 : (1 - ring) * 0.8 }} />
      <div
        style={{
          position: 'absolute',
          ...HUB,
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 14,
          border: `1.5px solid rgba(242, 184, 102, ${0.35 + pulse * 0.5})`,
          borderRadius: 36,
          background: 'linear-gradient(180deg, #1b1512, #0c0c0e)',
          boxShadow: `0 0 ${50 + pulse * 70}px rgba(242, 184, 102, ${0.16 + pulse * 0.2}), 0 40px 120px rgba(0, 0, 0, 0.7)`,
          transform: `scale(${1 + Math.sin(Math.min(1, pulse) * Math.PI) * 0.06})`,
        }}
      >
        <Mark size={70} />
        <div style={{ ...PIXEL, fontSize: 54, lineHeight: 1 }}>Atelier MCP</div>
        <div style={{ fontSize: 21, color: COLOR.muted }}>your token, checked on every call</div>
      </div>
    </Stage>
  )
}
