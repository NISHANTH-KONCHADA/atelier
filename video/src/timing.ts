import data from './timeline.json'

export interface SceneTiming {
  id: string
  from: number
  duration: number
  voice: number
  voiceLength: number
  phrases: number[]
}

const CUE_TOLERANCE = 0.12

export const timeline = data

export const scenes: SceneTiming[] = data.scenes.map((scene) => ({
  id: scene.id,
  from: scene.from,
  duration: scene.duration,
  voice: scene.voiceFrom - scene.from,
  voiceLength: scene.voiceTo - scene.voiceFrom,
  phrases: scene.phrases.map(([start]) => start - scene.from),
}))

export function sceneById(id: string): SceneTiming {
  const scene = scenes.find((candidate) => candidate.id === id)
  if (!scene) throw new Error(`No scene "${id}" in timeline.json`)
  return scene
}

export function cue(scene: SceneTiming, fraction: number): number {
  const target = scene.voice + fraction * scene.voiceLength
  const nearest = scene.phrases.reduce((best, start) => (Math.abs(start - target) < Math.abs(best - target) ? start : best), Infinity)
  return Math.abs(nearest - target) <= scene.voiceLength * CUE_TOLERANCE ? nearest : Math.round(target)
}
