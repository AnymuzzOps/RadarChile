import { unzipSync } from 'fflate'
import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { feeds, parseFeed } from '../api/feeds.ts'
import { sqlite } from '../api/sqlite.ts'
import { poll } from '../api/monitor.ts'
import { cluster, desk } from '../api/newsroom.ts'
// Public snapshot, separate from the current collection. No simulated live results are persisted.
const commit = '14c532511b0d96b85a8abbd7b43ae111805316d3'
const data = process.argv[2]
  ? readFileSync(process.argv[2])
  : new Uint8Array(
      await (
        await fetch('https://codeload.github.com/SergioMolinaM/radar-chilecompra-datos/zip/' + commit)
      ).arrayBuffer(),
    )
const archive = unzipSync(data, {
  filter: (f) => f.name.endsWith('/posts.json') && f.originalSize < 5000000,
})
const { posts } = JSON.parse(new TextDecoder().decode(Object.values(archive)[0]))
const payload = JSON.stringify(posts)
const f = feeds.find((f) => f.name === 'ChileCompra')
const candidates = parseFeed(f, payload, Date.parse('2026-12-21T12:00:00Z'))
assert.equal(candidates.length, 29)
const db = sqlite(':memory:')
const get = async (u) =>
  new Response(String(u).endsWith('robots.txt') ? 'User-agent: *\nAllow: /' : payload)
const r = await poll(db, f, get)
assert.equal(r.added, 29)
assert.equal((await poll(db, f, get, true)).added, 0)
await cluster(db, false)
const state = await desk(db)
assert.equal(state.items.length, 29)
assert.ok(state.items.every((a) => a.official && a.link.startsWith('https://www.chilecompra.gob.cl/')))
console.log(
  'Archivo ChileCompra verificado ·',
  state.items.length,
  'notas ·',
  state.cases.filter((e) => e.status === 'pending').length,
  'grupos en revisión',
)
