import { backup, DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
const file = process.env.RADAR_DB || '.local/direct.sqlite'
const db = new DatabaseSync(file, { readOnly: true })
mkdirSync('.local/backups', { recursive: true })
const copy = '.local/backups/radar-' + new Date().toISOString().replace(/[:.]/g, '-') + '.sqlite'
await backup(db, copy)
const verify = new DatabaseSync(copy, { readOnly: true })
if (verify.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok')
  throw Error('Error de integridad')
verify.close()
db.close()
console.log(copy)
