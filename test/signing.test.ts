import assert from 'node:assert/strict'
import { test } from 'node:test'
import { generateKeyPair, isSigned, sign } from '../server/core/signing.ts'

const MINUTE_MS = 60_000

const signatureOf = (headers: Record<string, string>) => ({
  timestamp: headers['X-Atelier-Timestamp'],
  signature: headers['X-Atelier-Signature'],
})

test('a signed request verifies only with the matching key and the same body', async () => {
  const [ours, theirs] = await Promise.all([generateKeyPair(), generateKeyPair()])
  const body = JSON.stringify({ tex: 'hello' })
  const signature = signatureOf(await sign(ours.privateKey, body))
  assert.equal(await isSigned(ours.publicKey, signature, body), true)
  assert.equal(await isSigned(theirs.publicKey, signature, body), false)
  assert.equal(await isSigned(ours.publicKey, signature, `${body} `), false)
  assert.equal(await isSigned('', signature, body), false)
  assert.equal(await isSigned(ours.publicKey, { timestamp: null, signature: null }, body), false)
})

test('a signature is accepted for five minutes and refused after that', async (t) => {
  const { publicKey, privateKey } = await generateKeyPair()
  const now = Date.now()
  const signedAt = async (time: number) => {
    t.mock.timers.enable({ apis: ['Date'], now: time })
    const signature = signatureOf(await sign(privateKey, '{}'))
    t.mock.timers.reset()
    return signature
  }
  assert.equal(await isSigned(publicKey, await signedAt(now - MINUTE_MS), '{}'), true)
  assert.equal(await isSigned(publicKey, await signedAt(now - 6 * MINUTE_MS), '{}'), false)
})
