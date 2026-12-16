import { useEffect, useState } from 'react'
import type { ComponentType } from 'react'
import { AbsoluteFill, Audio, Sequence, continueRender, delayRender, staticFile, useCurrentFrame } from 'remotion'
import { Backdrop } from './Backdrop'
import { Agents } from './scenes/Agents'
import { Check } from './scenes/Check'
import { Hook } from './scenes/Hook'
import { Jump } from './scenes/Jump'
import { Outro } from './scenes/Outro'
import { Reveal } from './scenes/Reveal'
import { Tailor } from './scenes/Tailor'
import { tween } from './theme'
import { sceneById, scenes, timeline } from './timing'
import type { SceneTiming } from './timing'

const SCENES: Record<string, ComponentType<{ scene: SceneTiming }>> = { hook: Hook, reveal: Reveal, tailor: Tailor, check: Check, jump: Jump, agents: Agents, outro: Outro }
const FONTS = ["800 40px 'Doto Variable'", "400 40px 'Inter Variable'", "650 40px 'Inter Variable'"]
const QUIET_SKY = 0.1
const VIGNETTE = 'radial-gradient(120% 90% at 50% 45%, transparent 55%, rgba(0, 0, 0, 0.55) 100%)'

function useFonts(): boolean {
  const [handle] = useState(() => delayRender('Loading fonts'))
  const [ready, setReady] = useState(false)

  useEffect(() => {
    void Promise.all(FONTS.map((font) => document.fonts.load(font, 'Atelier $0'))).then(() => setReady(true))
  }, [])
  useEffect(() => {
    if (ready) continueRender(handle)
  }, [ready, handle])

  return ready
}

export function Launch() {
  const frame = useCurrentFrame()
  const ready = useFonts()
  if (!ready) return null

  const reveal = sceneById('reveal')
  const firstFeature = scenes[scenes.indexOf(reveal) + 1]
  const opening = tween(frame, [reveal.from, reveal.from + 5]) * tween(frame, [firstFeature.from - 6, firstFeature.from + 16], [1, QUIET_SKY])
  const closing = tween(frame, [timeline.logoHit - 1, timeline.logoHit + 6])
  const sky = Math.max(opening, closing)
  const fadeOut = tween(frame, [timeline.durationInFrames - 10, timeline.durationInFrames], [0, 1])

  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <Backdrop sky={sky} rain={0.45 + sky * 0.55} />
      <AbsoluteFill style={{ background: VIGNETTE }} />
      {scenes.map((scene) => {
        const Scene = SCENES[scene.id]
        return (
          <Sequence key={scene.id} name={scene.id} from={scene.from} durationInFrames={scene.duration}>
            <Scene scene={scene} />
          </Sequence>
        )
      })}
      <AbsoluteFill style={{ background: '#000', opacity: fadeOut }} />
      <Audio src={staticFile('audio/mix.wav')} />
    </AbsoluteFill>
  )
}
