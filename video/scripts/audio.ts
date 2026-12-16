import fs from 'node:fs'
import path from 'node:path'
import { readMonoWav, writeWav } from './wav.ts'

interface Line {
  id: string
  lead: number
  tail: number
}
interface Scene {
  id: string
  start: number
  duration: number
  voiceStart: number
  voiceEnd: number
  phrases: [number, number][]
}
type Bus = [Float32Array, Float32Array]
type Curve = number | ((seconds: number) => number)

const RATE = 48000
const FPS = 30
const BEAT = 0.5
const BAR = BEAT * 4
const STEP = BEAT / 4
const PHRASE_GAP = 0.16
const PHRASE_FLOOR = 0.06
const VOICE_RMS = 0.11
const MUSIC_RMS = 0.05
const DUCK_DEPTH = 0.6
const PEAK = 0.89
const SIDES = [0, 1] as const
const CHORDS = [
  { bass: 33, pad: [57, 60, 64] },
  { bass: 29, pad: [53, 57, 60] },
  { bass: 36, pad: [55, 60, 64] },
  { bass: 31, pad: [55, 59, 62] },
]
const FINAL_CHORD = [36, 48, 55, 60, 64, 67]
const ARP_ORDER = [0, 1, 2, 3, 2, 1, 2, 3]

const root = path.resolve(import.meta.dirname, '..')
const script: { lines: Line[] } = JSON.parse(fs.readFileSync(path.join(root, 'script.json'), 'utf8'))

let seed = 20261216
const random = (): number => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const hertz = (note: number): number => 440 * 2 ** ((note - 69) / 12)
const at = (curve: Curve, seconds: number): number => (typeof curve === 'number' ? curve : curve(seconds))
const rms = (samples: Float32Array, from = 0, to = samples.length): number => {
  let sum = 0
  for (let i = from; i < to; i++) sum += samples[i] ** 2
  return Math.sqrt(sum / Math.max(1, to - from))
}
const make = (seconds: number, sample: (seconds: number) => number): Float32Array => {
  const out = new Float32Array(Math.round(seconds * RATE))
  for (let i = 0; i < out.length; i++) out[i] = sample(i / RATE)
  return out
}
const noise = (seconds: number): Float32Array => make(seconds, () => random() * 2 - 1)

function saw(frequency: number, seconds: number): Float32Array {
  const step = frequency / RATE
  let phase = random()
  return make(seconds, () => {
    let value = 2 * phase - 1
    if (phase < step) value += (phase / step - 1) ** 2
    else if (phase > 1 - step) value -= ((phase - 1) / step + 1) ** 2
    phase = (phase + step) % 1
    return value
  })
}

function sine(frequency: Curve, seconds: number): Float32Array {
  let phase = 0
  return make(seconds, (time) => {
    phase += (2 * Math.PI * at(frequency, time)) / RATE
    return Math.sin(phase)
  })
}

function filter(input: Float32Array, mode: 'low' | 'band' | 'high', cutoff: Curve, damping = 0.8): Float32Array {
  let low = 0
  let band = 0
  return input.map((value, i) => {
    const f = 2 * Math.sin((Math.PI * Math.min(at(cutoff, i / RATE), 7600)) / RATE)
    const high = value - low - damping * band
    band += f * high
    low += f * band
    return mode === 'low' ? low : mode === 'band' ? band : high
  })
}

const shape = (input: Float32Array, gain: (seconds: number, length: number) => number): Float32Array => input.map((value, i) => value * gain(i / RATE, input.length / RATE))
const pluck = (attack: number, decay: number) => (time: number, length: number) => Math.min(1, time / attack) * Math.exp(-time / decay) * Math.min(1, (length - time) / 0.01)
const swell = (attack: number, release: number) => (time: number, length: number) => Math.max(0, Math.min(1, time / attack, (length - time) / release))
const sum = (...parts: Float32Array[]): Float32Array => parts[0].map((_, i) => parts.reduce((total, part) => total + part[i], 0))
const scale = (input: Float32Array, gain: number): Float32Array => input.map((value) => value * gain)

const kick = (): Float32Array => shape(sine((time) => 46 + 115 * Math.exp(-time / 0.028), 0.32), pluck(0.002, 0.12))
const hat = (decay: number): Float32Array => shape(filter(noise(0.08), 'high', 7000), pluck(0.001, decay))
const clap = (): Float32Array => shape(filter(noise(0.22), 'band', 1700, 0.5), pluck(0.002, 0.06))
const bassNote = (note: number): Float32Array => shape(sum(sine(hertz(note), 0.26), scale(filter(saw(hertz(note), 0.26), 'low', 320), 0.35)), pluck(0.004, 0.15))
const arpNote = (note: number): Float32Array =>
  shape(filter(sum(saw(hertz(note), 0.42), saw(hertz(note) * 1.006, 0.42)), 'low', (time) => 500 + 3200 * Math.exp(-time / 0.07), 0.6), pluck(0.003, 0.13))
const padNote = (note: number, seconds: number, brightness: number): Float32Array =>
  shape(filter(sum(saw(hertz(note) * 0.997, seconds), saw(hertz(note) * 1.003, seconds)), 'low', (time) => brightness * (0.7 + 0.3 * Math.sin(time * 1.3))), swell(0.45, 0.6))
const riser = (seconds: number): Float32Array => shape(filter(noise(seconds), 'band', (time) => 300 * 22 ** (time / seconds), 0.35), (time) => (time / seconds) ** 2.2)
const whoosh = (): Float32Array => shape(filter(noise(0.5), 'band', (time) => 500 + 3200 * Math.exp(-(((time - 0.25) / 0.12) ** 2)), 0.5), (time) => Math.exp(-(((time - 0.25) / 0.11) ** 2)))
const impact = (): Float32Array =>
  sum(shape(sine((time) => 34 + 60 * Math.exp(-time / 0.09), 2.2), pluck(0.003, 0.55)), scale(shape(filter(noise(2.2), 'low', (time) => 150 + 1400 * Math.exp(-time / 0.25)), pluck(0.002, 0.4)), 0.9))

function phrases(samples: Float32Array): [number, number][] {
  const window = RATE / 100
  const levels = Array.from({ length: Math.floor(samples.length / window) }, (_, i) => rms(samples, i * window, (i + 1) * window))
  const floor = Math.max(...levels) * PHRASE_FLOOR
  const found: [number, number][] = []
  let quiet = Infinity
  levels.forEach((level, i) => {
    if (level < floor) {
      quiet++
      return
    }
    if (quiet * 0.01 >= PHRASE_GAP) found.push([i * 0.01, 0])
    found[found.length - 1][1] = (i + 1) * 0.01
    quiet = 0
  })
  return found
}

let cursor = 0
const takes = new Map<string, Float32Array>()
const scenes: Scene[] = script.lines.map((line) => {
  const { samples, rate } = readMonoWav(path.join(root, 'public', 'voice', `${line.id}.wav`))
  if (rate !== RATE) throw new Error(`${line.id}.wav must be ${RATE} Hz. Run "npm run voice" again.`)
  takes.set(line.id, samples)
  const voiceStart = cursor + line.lead
  const voiceEnd = voiceStart + samples.length / RATE
  const duration = Math.ceil((voiceEnd - cursor + line.tail) / BEAT - 1e-6) * BEAT
  const scene = { id: line.id, start: cursor, duration, voiceStart, voiceEnd, phrases: phrases(samples).map(([a, b]): [number, number] => [voiceStart + a, voiceStart + b]) }
  cursor += duration
  return scene
})
const length = cursor
const total = Math.round(length * RATE)
const bus = (): Bus => [new Float32Array(total), new Float32Array(total)]
const place = (target: Bus, sound: Float32Array, start: number, gain = 1, pan = 0): void => {
  const offset = Math.round(start * RATE)
  const gains = [gain * Math.cos(((pan + 1) * Math.PI) / 4), gain * Math.sin(((pan + 1) * Math.PI) / 4)]
  for (let i = Math.max(0, -offset); i < sound.length && offset + i < total; i++) for (const side of SIDES) target[side][offset + i] += sound[i] * gains[side]
}

const drop = scenes[1].start
const outro = scenes[scenes.length - 1]
const logoHit = outro.phrases.length >= 3 ? outro.phrases[2][0] : outro.voiceStart + (outro.voiceEnd - outro.voiceStart) * 0.45
const chordAt = (time: number) => CHORDS[Math.floor((time - drop) / BAR + 1e-6) % CHORDS.length]
const [pads, low, arps, drums, effects] = [bus(), bus(), bus(), bus(), bus()]

for (const note of CHORDS[0].pad) place(pads, padNote(note - 12, drop + 0.5, 500), 0, 0.5)
for (let time = 0; time < drop - 1e-6; time += BEAT) place(drums, hat(0.01), time + BEAT / 2, 0.25, 0.3)
place(effects, riser(1.2), drop - 1.2, 0.5)
place(effects, impact(), drop, 1)

for (let time = drop; time < logoHit - 1e-6; time += BAR) {
  const chord = chordAt(time)
  const main = time < outro.start - 1e-6
  const tones = [...chord.pad, chord.pad[0] + 12]
  chord.pad.forEach((note, i) => place(pads, padNote(note, Math.min(BAR, logoHit - time) + 0.5, main ? 1500 : 1000), time, 0.42, (i - 1) * 0.5))
  for (let step = 0; step < 16 && time + step * STEP < logoHit - 1e-6; step++) {
    const now = time + step * STEP
    const driving = now < outro.start - 1e-6
    place(arps, arpNote(tones[ARP_ORDER[step % ARP_ORDER.length]] + 12), now, driving ? 0.3 : 0.16, step % 2 ? 0.45 : -0.45)
    if (!driving) continue
    if (step % 2 === 0) place(low, bassNote(chord.bass), now, 0.75)
    if (step % 4 === 0) place(drums, kick(), now, 0.95)
    if (step % 8 === 4) place(drums, clap(), now, 0.3)
    place(drums, hat(step % 4 === 2 ? 0.03 : 0.008), now, step % 4 === 2 ? 0.3 : 0.12, 0.25)
  }
}
scenes.slice(2).forEach((scene, i) => place(effects, whoosh(), scene.start - 0.25, 0.3, i % 2 ? 0.4 : -0.4))
const build = Math.min(1.6, logoHit - outro.start)
place(effects, riser(build), logoHit - build, 0.4)
place(effects, impact(), logoHit, 0.9)
FINAL_CHORD.forEach((note, i) => place(pads, padNote(note, length - logoHit, 1800), logoHit, 0.36, ((i % 3) - 1) * 0.5))

const DELAY = Math.round(0.375 * RATE)
for (let i = DELAY; i < total; i++) for (const side of SIDES) arps[side][i] += arps[1 - side][i - DELAY] * 0.38

const music = bus()
for (let i = 0; i < total; i++) {
  const time = i / RATE
  const pumping = time >= drop && time < outro.start ? 1 - 0.4 * Math.exp(-((time - drop) % BEAT) / 0.11) : 1
  for (const side of SIDES) music[side][i] = (pads[side][i] * 0.5 + low[side][i]) * pumping + arps[side][i] + drums[side][i] + effects[side][i]
}
const level = MUSIC_RMS / rms(music[0], Math.round(drop * RATE), Math.round(outro.start * RATE))

const voice = new Float32Array(total)
for (const scene of scenes) {
  const take = takes.get(scene.id)!
  const gain = VOICE_RMS / rms(take)
  const offset = Math.round(scene.voiceStart * RATE)
  take.forEach((value, i) => (voice[offset + i] = Math.tanh(value * gain * 1.4) / 1.4))
}

let envelope = 0
let peak = 0
const FADE = 1.4
const mixed = bus()
for (let i = 0; i < total; i++) {
  const loud = Math.abs(voice[i])
  envelope = loud > envelope ? envelope + (loud - envelope) * 0.002 : envelope * 0.99992
  const duck = 1 - DUCK_DEPTH * Math.min(1, envelope / 0.05)
  const fade = Math.min(1, (length - i / RATE) / FADE) ** 1.5
  for (const side of SIDES) {
    mixed[side][i] = Math.tanh(voice[i] + music[side][i] * level * duck * fade)
    peak = Math.max(peak, Math.abs(mixed[side][i]))
  }
}
const toPcm = (side: Float32Array, gain: number): Int16Array => Int16Array.from(side, (value) => Math.round(Math.max(-1, Math.min(1, value * gain)) * 32767))

const frames = (seconds: number): number => Math.round(seconds * FPS)
const timeline = {
  fps: FPS,
  durationInFrames: frames(length),
  beatFrames: frames(BEAT),
  logoHit: frames(logoHit),
  scenes: scenes.map((scene) => ({
    id: scene.id,
    from: frames(scene.start),
    duration: frames(scene.duration),
    voiceFrom: frames(scene.voiceStart),
    voiceTo: frames(scene.voiceEnd),
    phrases: scene.phrases.map(([a, b]) => [frames(a), frames(b)]),
  })),
}
const audioDir = path.join(root, 'public', 'audio')
fs.mkdirSync(audioDir, { recursive: true })
writeWav(
  path.join(audioDir, 'mix.wav'),
  mixed.map((side) => toPcm(side, PEAK / peak)),
  RATE,
)
fs.writeFileSync(path.join(root, 'src', 'timeline.json'), JSON.stringify(timeline, null, 2) + '\n')
if (process.argv.includes('--stems')) {
  writeWav(
    path.join(audioDir, 'music-only.wav'),
    music.map((side) => toPcm(side, level)),
    RATE,
  )
  writeWav(path.join(audioDir, 'voice-only.wav'), [toPcm(voice, 1)], RATE)
}
console.log(`${length} s, ${timeline.durationInFrames} frames, logo hit at ${logoHit.toFixed(2)} s`)
for (const scene of scenes)
  console.log(`${scene.id.padEnd(7)} ${scene.start.toFixed(2).padStart(5)} to ${(scene.start + scene.duration).toFixed(2).padStart(5)}  phrases at ${scene.phrases.map(([a]) => a.toFixed(2)).join(', ')}`)
