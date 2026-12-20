import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import type { Database, Row } from '../server/cloud/database.ts'

const MIGRATIONS = path.resolve(import.meta.dirname, '..', 'migrations')

export function memoryDatabase(): Database {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec('PRAGMA foreign_keys = ON')
  for (const name of fs.readdirSync(MIGRATIONS).sort()) sqlite.exec(fs.readFileSync(path.join(MIGRATIONS, name), 'utf8'))
  return {
    async all<T extends Row>(sql: string, ...params: unknown[]) {
      return sqlite.prepare(sql).all(...(params as SQLInputValue[])) as T[]
    },
    async run(sql, ...params) {
      return Number(sqlite.prepare(sql).run(...(params as SQLInputValue[])).changes)
    },
  }
}
