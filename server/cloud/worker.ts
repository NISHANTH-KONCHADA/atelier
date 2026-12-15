import starterTex from '../../templates/master.tex'
import { remoteCompiler } from '../core/remote.ts'
import { createCloudApp } from './app.ts'
import { createCipher } from './cipher.ts'
import type { Database, Row } from './database.ts'
import { github, google } from './oauth.ts'

interface D1Result {
  results: Row[]
  meta: { changes: number }
}

interface D1Statement {
  bind(...values: unknown[]): D1Statement
  all(): Promise<D1Result>
  run(): Promise<D1Result>
}

interface Env {
  DB: { prepare(sql: string): D1Statement }
  ENCRYPTION_KEY: string
  COMPILER_URL: string
  COMPILER_PRIVATE_KEY: string
  GITHUB_CLIENT_ID?: string
  GITHUB_CLIENT_SECRET?: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
}

let app: Promise<(request: Request) => Promise<Response>> | null = null

const database = (d1: Env['DB']): Database => ({
  all: async <T extends Row>(sql: string, ...params: unknown[]) => (await d1.prepare(sql).bind(...params).all()).results as T[],
  run: async (sql, ...params) => (await d1.prepare(sql).bind(...params).run()).meta.changes,
})

async function build(env: Env): Promise<(request: Request) => Promise<Response>> {
  return createCloudApp({
    db: database(env.DB),
    cipher: await createCipher(env.ENCRYPTION_KEY),
    compile: remoteCompiler(env.COMPILER_URL, env.COMPILER_PRIVATE_KEY),
    providers: [
      ...(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET ? [github(env.GITHUB_CLIENT_ID, env.GITHUB_CLIENT_SECRET)] : []),
      ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? [google(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET)] : []),
    ],
    starterTex,
  })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    app ??= build(env)
    return (await app)(request)
  },
  async scheduled(_event: unknown, env: Env): Promise<void> {
    await fetch(`${env.COMPILER_URL.replace(/\/+$/, '')}/health`).catch(() => {})
  },
}
