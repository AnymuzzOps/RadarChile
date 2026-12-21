import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { prepare, edition } from '../api/core.ts'
import type { Article, EventRecord } from '../api/core.ts'
import prior from './approved.json' with { type: 'json' }
import { strict as assert } from 'node:assert'

const file = process.argv[2]
assert(file, 'Indica la ruta de una ficha revisada.')
const doc = JSON.parse(readFileSync(file, 'utf8'))
assert(doc.chile === true && doc.reviewed === true, 'Confirma pertinencia en Chile y revisión de fuentes.')
assert(
  doc.short && doc.reason && doc.category && doc.origin && doc.start && doc.cut,
  'Faltan metadatos de revisión.',
)
assert(/^[a-z0-9-]+$/.test(doc.image), 'Usa una imagen local.')
readFileSync('public/' + doc.image + '.webp')
if (!['andes', 'bosque', 'agua', 'sol', 'sur'].includes(doc.image))
  assert(doc.credit && /^https:\/\//.test(doc.license), 'Falta el crédito fotográfico o su licencia.')
const db = new DatabaseSync(process.env.RADAR_DB || '.local/direct.sqlite', { readOnly: true })
const start = new Date(doc.start).toISOString()
const cut = new Date(doc.cut).toISOString()
assert(Date.parse(cut) <= Date.now() && start < cut, 'Ventana de observación inválida.')
const rows = db
  .prepare(
    'SELECT id AS ref,title,link,source,date,observed,official FROM items WHERE date BETWEEN ? AND ? AND observed<=?',
  )
  .all(start, cut, cut)
const media = [...new Set(rows.filter((row) => !row.official).map((row) => String(row.source)))].sort()
const articles = rows
  .filter((a) => doc.refs.includes(a.ref))
  .map((a) => ({ ...a, official: !!a.official })) as Article[]
assert(
  articles.length === doc.refs.length,
  'Hay referencias que faltan o que no corresponden a esta ventana.',
)
const event: EventRecord = { ...doc, start, cut, media, articles }
prepare(event)
const next = [...(prior as EventRecord[]).filter((x) => x.id !== doc.id), event]
assert(
  !edition().stories.some((s) => s.id === doc.id && s.origin === 'Kimün'),
  'ID reservado para la edición de archivo.',
)
writeFileSync('data/approved.json.new', JSON.stringify(next, null, 2) + '\n')
renameSync('data/approved.json.new', 'data/approved.json')
console.log('Ficha editorial registrada en data/approved.json. Revisa el cambio antes de desplegar.')
