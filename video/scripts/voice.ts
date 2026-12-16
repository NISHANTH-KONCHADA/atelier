import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { writeWav } from './wav.ts'

interface Script {
  voice: string
  direction: string
  lines: { id: string; text: string }[]
}

const MODELS = ['gemini-2.5-flash-preview-tts']
const API = 'https://generativelanguage.googleapis.com/v1beta/models'
const SOURCE_RATE = 24000
const RETRY_WAIT_MS = 25000
const ATTEMPTS = 4
const WAV_HEADER_BYTES = 44
const MAX_SECONDS_PER_WORD = 0.8
const BYTES_PER_SECOND = SOURCE_RATE * 2
const TRIM = 'silenceremove=start_periods=1:start_threshold=-48dB'

const root = path.resolve(import.meta.dirname, '..')
const script: Script = JSON.parse(fs.readFileSync(path.join(root, 'script.json'), 'utf8'))
const outDir = path.join(root, 'public', 'voice')
const force = process.argv.includes('--force')
const only = process.argv.find((arg) => arg.startsWith('--only='))?.slice(7)

function apiKey(): string {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY
  const settings = path.join(os.homedir(), '.config', 'atelier', 'settings.json')
  const saved = fs.existsSync(settings) ? JSON.parse(fs.readFileSync(settings, 'utf8')) : {}
  if (saved.apiKey && String(saved.baseUrl).includes('generativelanguage.googleapis.com')) return saved.apiKey
  throw new Error('Set GEMINI_API_KEY, or connect Google Gemini in Atelier settings.')
}

async function speak(text: string, key: string): Promise<Buffer> {
  let problem = ''
  for (const model of MODELS) {
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      const response = await fetch(`${API}/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${script.direction}\n\n${text}` }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: script.voice } } },
          },
        }),
      })
      const body = await response.json()
      const audio = body.candidates?.[0]?.content?.parts?.find((part: { inlineData?: unknown }) => part.inlineData)?.inlineData?.data
      if (response.ok && audio) {
        const bytes = Buffer.from(audio, 'base64')
        const pcm = bytes.subarray(0, 4).toString('latin1') === 'RIFF' ? bytes.subarray(WAV_HEADER_BYTES) : bytes
        if (pcm.length / BYTES_PER_SECOND <= text.split(' ').length * MAX_SECONDS_PER_WORD + 1) return pcm
        problem = `${model}: the take was ${(pcm.length / BYTES_PER_SECOND).toFixed(1)} s, too long for this line (it probably read the direction aloud)`
        console.log(`  ${problem}; retrying`)
        continue
      }
      problem = `${model}: ${response.status} ${String(body.error?.message ?? 'no audio returned').slice(0, 160)}`
      if (response.status !== 429 && response.status < 500 && response.ok === false) break
      console.log(`  ${problem}; retrying`)
      await new Promise((resolve) => setTimeout(resolve, RETRY_WAIT_MS))
    }
  }
  throw new Error(problem)
}

fs.mkdirSync(outDir, { recursive: true })
const key = apiKey()
for (const line of script.lines) {
  const file = path.join(outDir, `${line.id}.wav`)
  if (only ? only !== line.id : fs.existsSync(file) && !force) continue
  console.log(`${line.id}: ${line.text}`)
  const pcm = await speak(line.text, key)
  const raw = path.join(outDir, `${line.id}.raw.wav`)
  writeWav(raw, [new Int16Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / 2)], SOURCE_RATE)
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af', `${TRIM},areverse,${TRIM},areverse`, '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', file])
  fs.rmSync(raw)
}
console.log(`Voice lines are in ${path.relative(root, outDir)}. Run "npm run audio" next.`)
