import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import type { Database, Row } from '../server/cloud/database.ts'

const SCHEMA = path.resolve(import.meta.dirname, '..', 'migrations', '0001_init.sql')

export function memoryDatabase(): Database {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec('PRAGMA foreign_keys = ON')
  sqlite.exec(fs.readFileSync(SCHEMA, 'utf8'))
  return {
    async all<T extends Row>(sql: string, ...params: unknown[]) {
      return sqlite.prepare(sql).all(...(params as SQLInputValue[])) as T[]
    },
    async run(sql, ...params) {
      return Number(sqlite.prepare(sql).run(...(params as SQLInputValue[])).changes)
    },
  }
}
