export type Params = (string | number | null)[]
export type Query = [string, Params]
export interface DB {
  all<T>(sql: string, ...args: Params): Promise<T[]>
  batch(q: Query[]): Promise<void>
}
export function cloud(db: D1Database): DB {
  return {
    async all<T>(sql: string, ...args: Params) {
      return (
        await db
          .prepare(sql)
          .bind(...args)
          .all<T>()
      ).results
    },
    async batch(queries) {
      if (queries.length) await db.batch(queries.map(([s, a]) => db.prepare(s).bind(...a)))
    },
  }
}
export const iso = (ms = Date.now()) => new Date(ms).toISOString()
export const one = async <T>(db: DB, s: string, ...args: Params) => (await db.all<T>(s, ...args))[0]
export const run = (db: DB, s: string, ...args: Params) => db.batch([[s, args]])
