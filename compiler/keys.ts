import { generateKeyPair } from '../server/core/signing.ts'

const { publicKey, privateKey } = await generateKeyPair()
console.log(`COMPILER_PUBLIC_KEY=${publicKey}\n  Set this on the compiler service. It is not a secret.\n`)
console.log(`COMPILER_PRIVATE_KEY=${privateKey}\n  Set this as a secret on the app that calls the compiler. Never commit it.`)
