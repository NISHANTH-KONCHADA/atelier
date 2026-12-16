import { useCurrentFrame } from 'remotion'
import { tween } from '../theme'
import type { SceneTiming } from '../timing'
import { Lockup, Stage } from '../ui'

export function Reveal({ scene }: { scene: SceneTiming }) {
  const frame = useCurrentFrame()
  const tagline = tween(frame, [scene.voice + 22, scene.voice + 36])

  return (
    <Stage duration={scene.duration} cutIn>
      <Lockup at={0} top={205} />
      <div style={{ position: 'absolute', top: 760, left: 0, right: 0, textAlign: 'center', fontSize: 48, fontWeight: 500, letterSpacing: '-0.01em', opacity: tagline * 0.9, transform: `translateY(${(1 - tagline) * 30}px)` }}>
        Resumes, made to measure.
      </div>
    </Stage>
  )
}
