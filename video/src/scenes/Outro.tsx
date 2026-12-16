import { Easing, useCurrentFrame } from 'remotion'
import { COLOR, FONT, tween } from '../theme'
import { cue, timeline } from '../timing'
import type { SceneTiming } from '../timing'
import { Lockup, PIXEL, Stage, usePop } from '../ui'

const TAGLINE = 'Resumes, made to measure.'
const SITE = 'atelier.hyprdots.workers.dev'
const SOURCE = 'github.com/NISHANTH-KONCHADA/atelier'
const LOCKUP_TOP = 150

function Stat({ value, label, x, at, leave }: { value: string; label: string; x: number; at: number; leave: number }) {
  const frame = useCurrentFrame()
  const pop = usePop(at, 10)
  const gone = tween(frame, [leave - 9, leave], [0, 1], Easing.in(Easing.cubic))

  return (
    <div style={{ position: 'absolute', left: x - 400, top: 300, width: 800, textAlign: 'center', opacity: Math.min(1, pop * 1.4) * (1 - gone), transform: `translateX(${Math.sign(x - 960) * gone * 320}px) scale(${0.6 + pop * 0.4})` }}>
      <div style={{ ...PIXEL, fontSize: 330, lineHeight: 1 }}>{value}</div>
      <div style={{ marginTop: 18, fontSize: 44, color: COLOR.muted }}>{label}</div>
    </div>
  )
}

export function Outro({ scene }: { scene: SceneTiming }) {
  const frame = useCurrentFrame()
  const logo = timeline.logoHit - scene.from
  const [free, open, tagline, measure] = [cue(scene, 0), cue(scene, 0.2), cue(scene, 0.7), cue(scene, 0.86)]
  const typed = Math.round(tween(frame, [tagline, measure + 24], [0, TAGLINE.length], Easing.linear))
  const links = usePop(measure + 22)
  const divider = tween(frame, [free, free + 16]) * (1 - tween(frame, [logo - 9, logo]))

  return (
    <Stage duration={scene.duration + 1}>
      <Stat value="$0" label="Free to use" x={520} at={free} leave={logo} />
      <Stat value="MIT" label="Open source" x={1400} at={open} leave={logo} />
      <div style={{ position: 'absolute', left: 959, top: 540 - divider * 190, width: 2, height: divider * 380, background: COLOR.line }} />
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${1 + tween(frame, [logo, scene.duration], [0, 0.035], Easing.linear)})` }}>
        <Lockup at={logo} top={LOCKUP_TOP} />
        <div style={{ ...PIXEL, position: 'absolute', top: LOCKUP_TOP + 500, left: 0, right: 0, textAlign: 'center', fontSize: 70, lineHeight: 1 }}>
          {TAGLINE.slice(0, typed)}
          <span style={{ opacity: typed > 0 && typed < TAGLINE.length ? 1 : 0, color: COLOR.rose }}>_</span>
        </div>
        <div style={{ position: 'absolute', top: LOCKUP_TOP + 630, left: 0, right: 0, display: 'grid', justifyItems: 'center', gap: 22, opacity: Math.min(1, links * 1.4), transform: `translateY(${(1 - links) * 40}px)` }}>
          <div style={{ height: 78, padding: '0 44px', borderRadius: 999, background: '#fff', color: '#000', fontSize: 36, fontWeight: 650, lineHeight: '78px', boxShadow: '0 0 0 1px rgba(255, 255, 255, 0.15), 0 0 34px rgba(255, 255, 255, 0.4), 0 0 80px rgba(255, 255, 255, 0.16)' }}>
            {SITE}
          </div>
          <div style={{ fontFamily: FONT.mono, fontSize: 27, color: 'rgba(255, 255, 255, 0.82)' }}>{SOURCE}</div>
        </div>
      </div>
    </Stage>
  )
}
