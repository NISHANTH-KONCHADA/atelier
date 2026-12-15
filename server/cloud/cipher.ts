import { fromBase64, toBase64 } from '../core/base64.ts'

export interface Cipher {
  seal(text: string, context: string): Promise<string>
  open(sealed: string, context: string): Promise<string>
}

const ALGORITHM = 'AES-GCM'
const KEY_BYTES = 32
const IV_BYTES = 12
const encoder = new TextEncoder()

export const generateCipherKey = (): string => toBase64(crypto.getRandomValues(new Uint8Array(KEY_BYTES)).buffer)

export async function createCipher(secret: string): Promise<Cipher> {
  const raw = fromBase64(secret)
  if (raw.length !== KEY_BYTES) throw new Error(`The encryption key must be ${KEY_BYTES} bytes, base64 encoded`)
  const key = await crypto.subtle.importKey('raw', raw, ALGORITHM, false, ['encrypt', 'decrypt'])
  return {
    async seal(text, context) {
      if (text === '') return ''
      const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
      const params = { name: ALGORITHM, iv, additionalData: encoder.encode(context) }
      const sealed = new Uint8Array(await crypto.subtle.encrypt(params, key, encoder.encode(text)))
      const packed = new Uint8Array(IV_BYTES + sealed.length)
      packed.set(iv)
      packed.set(sealed, IV_BYTES)
      return toBase64(packed.buffer)
    },
    async open(sealed, context) {
      if (sealed === '') return ''
      const packed = fromBase64(sealed)
      const params = { name: ALGORITHM, iv: packed.subarray(0, IV_BYTES), additionalData: encoder.encode(context) }
      return new TextDecoder().decode(await crypto.subtle.decrypt(params, key, packed.subarray(IV_BYTES)))
    },
  }
}
