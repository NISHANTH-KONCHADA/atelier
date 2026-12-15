import { fromBase64, toBase64 } from './base64.ts'
import type { Bytes } from './platform.ts'

export interface Signature {
  timestamp: string | null
  signature: string | null
}

const ALGORITHM = 'Ed25519'
const MAX_SKEW_MS = 5 * 60_000
const encoder = new TextEncoder()

async function message(timestamp: string, body: string): Promise<Bytes> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(body))
  return encoder.encode(`${timestamp}.${toBase64(digest)}`)
}

export async function generateKeyPair(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = (await crypto.subtle.generateKey(ALGORITHM, true, ['sign', 'verify'])) as CryptoKeyPair
  const [publicKey, privateKey] = await Promise.all([
    crypto.subtle.exportKey('raw', pair.publicKey),
    crypto.subtle.exportKey('pkcs8', pair.privateKey),
  ])
  return { publicKey: toBase64(publicKey), privateKey: toBase64(privateKey) }
}

export async function sign(privateKey: string, body: string): Promise<Record<string, string>> {
  const key = await crypto.subtle.importKey('pkcs8', fromBase64(privateKey), ALGORITHM, false, ['sign'])
  const timestamp = String(Date.now())
  const signature = await crypto.subtle.sign(ALGORITHM, key, await message(timestamp, body))
  return { 'X-Atelier-Timestamp': timestamp, 'X-Atelier-Signature': toBase64(signature) }
}

export async function isSigned(publicKey: string, { timestamp, signature }: Signature, body: string): Promise<boolean> {
  if (!publicKey || !timestamp || !signature || Math.abs(Date.now() - Number(timestamp)) > MAX_SKEW_MS) return false
  try {
    const key = await crypto.subtle.importKey('raw', fromBase64(publicKey), ALGORITHM, false, ['verify'])
    return await crypto.subtle.verify(ALGORITHM, key, fromBase64(signature), await message(timestamp, body))
  } catch {
    return false
  }
}
