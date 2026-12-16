import fs from 'node:fs'

const HEADER_BYTES = 44

export function writeWav(file: string, channels: Int16Array[], rate: number): void {
  const frames = channels[0].length
  const data = Buffer.alloc(frames * channels.length * 2)
  for (let i = 0; i < frames; i++) for (let c = 0; c < channels.length; c++) data.writeInt16LE(channels[c][i], (i * channels.length + c) * 2)
  const header = Buffer.alloc(HEADER_BYTES)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + data.length, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(channels.length, 22)
  header.writeUInt32LE(rate, 24)
  header.writeUInt32LE(rate * channels.length * 2, 28)
  header.writeUInt16LE(channels.length * 2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(data.length, 40)
  fs.writeFileSync(file, Buffer.concat([header, data]))
}

export function readMonoWav(file: string): { samples: Float32Array; rate: number } {
  const buffer = fs.readFileSync(file)
  const start = buffer.indexOf('data', 12, 'latin1') + 8
  const samples = new Float32Array((buffer.length - start) >> 1)
  for (let i = 0; i < samples.length; i++) samples[i] = buffer.readInt16LE(start + i * 2) / 32768
  return { samples, rate: buffer.readUInt32LE(24) }
}
