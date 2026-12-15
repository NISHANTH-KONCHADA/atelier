import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createCipher, generateCipherKey } from '../server/cloud/cipher.ts'

const API_KEY = 'sk-test-1234567890'

test('a sealed value opens only with the same key and the same owner', async () => {
  const [ours, theirs] = await Promise.all([createCipher(generateCipherKey()), createCipher(generateCipherKey())])
  const sealed = await ours.seal(API_KEY, 'user-a')
  assert.equal(sealed.includes(API_KEY), false)
  assert.equal(await ours.open(sealed, 'user-a'), API_KEY)
  await assert.rejects(ours.open(sealed, 'user-b'))
  await assert.rejects(theirs.open(sealed, 'user-a'))
})

test('sealing the same value twice gives different results', async () => {
  const cipher = await createCipher(generateCipherKey())
  assert.notEqual(await cipher.seal(API_KEY, 'user-a'), await cipher.seal(API_KEY, 'user-a'))
})

test('a tampered value is refused', async () => {
  const cipher = await createCipher(generateCipherKey())
  const sealed = await cipher.seal(API_KEY, 'user-a')
  const tampered = sealed.slice(0, -4) + (sealed.endsWith('AAAA') ? 'BBBB' : 'AAAA')
  await assert.rejects(cipher.open(tampered, 'user-a'))
})

test('an empty value stays empty, and a key of the wrong size is refused', async () => {
  const cipher = await createCipher(generateCipherKey())
  assert.equal(await cipher.seal('', 'user-a'), '')
  assert.equal(await cipher.open('', 'user-a'), '')
  await assert.rejects(createCipher(btoa('too short')))
})
