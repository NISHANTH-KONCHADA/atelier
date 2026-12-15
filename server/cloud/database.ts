export type Row = Record<string, unknown>

export interface Database {
  all<T extends Row>(sql: string, ...params: unknown[]): Promise<T[]>
  run(sql: string, ...params: unknown[]): Promise<number>
}

export async function first<T extends Row>(db: Database, sql: string, ...params: unknown[]): Promise<T | null> {
  return (await db.all<T>(sql, ...params))[0] ?? null
}
