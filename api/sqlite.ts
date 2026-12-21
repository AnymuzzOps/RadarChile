import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import type { DB, Params } from './store.ts'
export function sqlite(file: string): DB {
  const db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode=WAL;PRAGMA busy_timeout=5000;')
  for (const name of readdirSync('migrations')
    .filter((s) => s.endsWith('.sql'))
    .sort())
    db.exec(readFileSync('migrations/' + name, 'utf8'))
  return {
    async all<T>(s: string, ...args: Params) {
      return db.prepare(s).all(...args) as T[]
    },
    async batch(queries) {
      db.exec('BEGIN IMMEDIATE')
      try {
        for (const [s, a] of queries) db.prepare(s).run(...a)
        db.exec('COMMIT')
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
  }
}
