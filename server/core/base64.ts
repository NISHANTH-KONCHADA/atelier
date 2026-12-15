import type { Bytes } from './platform.ts'

export const fromBase64 = (value: string): Bytes => Uint8Array.from(atob(value), (character) => character.charCodeAt(0))

export const toBase64 = (bytes: ArrayBuffer): string => btoa(String.fromCharCode(...new Uint8Array(bytes)))
