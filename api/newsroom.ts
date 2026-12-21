import { edition, prepare, unique } from './core.ts'
import type { EventRecord, Article, Story, Edition } from './core.ts'
import { analyze, draft, similarity, eligible } from './match.ts'
import { health } from './monitor.ts'
import { photos } from './photos.ts'
import type { DB, Query } from './store.ts'
import { iso, one, run } from './store.ts'
export type Entry = { id: string; data: EventRecord; status: string; edited: number; version: number }
interface Row extends Omit<Entry, 'data'> {
  data: string
}
const archived = edition()
const pick = (r: Row): Entry => ({ ...r, data: JSON.parse(r.data) })
const articlesSQL = 'SELECT id AS ref,title,source,date,observed,link,official FROM items '
export async function entries(db: DB, admin = false) {
  const result = (
    await db.all<Row>(
      admin
        ? 'SELECT * FROM cases ORDER BY updated DESC LIMIT 400'
        : "SELECT * FROM cases WHERE status='published' ORDER BY updated DESC LIMIT 150",
    )
  ).map(pick)
  const archives = await db.all<Row>(
    'SELECT * FROM cases WHERE id IN (' + archived.stories.map(() => '?').join(',') + ')',
    ...archived.stories.map((s) => s.id),
  )
  const set = new Set(archives.map((r) => r.id))
  for (const a of archived.stories)
    if (!set.has(a.id)) result.push({ id: a.id, data: a, status: 'published', edited: 0, version: 0 })
  for (const r of archives)
    if (!result.some((e) => e.id === r.id) && (admin || r.status === 'published')) result.push(pick(r))
  return result
}
export async function cluster(db: DB, auto = true) {
  const cursor = await one<{ value: number }>(db, "SELECT value FROM cursors WHERE key='last'")
  const rows = await db.all<Article>(
    articlesSQL + "WHERE id>? AND channel!='Kimün' ORDER BY id LIMIT 35",
    cursor?.value || 0,
  )
  if (!rows.length) return 0
  const recent = (
    await db.all<Row>(
      "SELECT * FROM cases WHERE updated>=? AND edited=0 AND status!='rejected' ORDER BY updated DESC LIMIT 250",
      iso(Date.now() - 72 * 3600000),
    )
  ).map(pick)
  const changed = new Set<Entry>()
  const features = new Map<string, ReturnType<typeof analyze>>()
  for (const a of rows) {
    a.official = !!a.official
    const signal = analyze(a.title)
    if (signal.foreign || (!signal.scope && !a.official && !signal.topic)) continue
    let best = 0.695,
      target: Entry | undefined
    for (const r of recent) {
      const lead = r.data.articles[0]
      if (!features.has(r.id)) features.set(r.id, analyze(lead.title))
      const value = similarity(
        signal,
        features.get(r.id)!,
        Math.abs(Date.parse(a.date) - Date.parse(lead.date)) / 3600000,
      )
      if (value > best && r.data.articles.length < 60) {
        best = value
        target = r
      }
    }
    if (!target) {
      const id = 'direct-' + a.ref
      target = { id, data: draft([a], id), status: 'pending', edited: 0, version: 0 }
      recent.unshift(target)
    } else target.data = draft(unique([...target.data.articles, a]), target.id)
    if (auto && eligible(target.data.articles) && Date.now() - Date.parse(a.date) < 72 * 3600000)
      target.status = 'published'
    changed.add(target)
  }
  const batch: Query[] = []
  for (const r of changed)
    batch.push([
      `INSERT INTO cases(id,data,status,updated) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,status=excluded.status,updated=excluded.updated,version=cases.version+1 WHERE cases.edited=0 AND cases.version=?`,
      [r.id, JSON.stringify(r.data), r.status, iso(), r.version],
    ])
  batch.push([
    "INSERT INTO cursors(key,value) VALUES('last',?) ON CONFLICT(key) DO UPDATE SET value=max(value,excluded.value)",
    [rows.at(-1)!.ref],
  ])
  await db.batch(batch)
  return rows.length
}
export async function publicData(db: DB): Promise<Edition> {
  const [all, channels, pins] = await Promise.all([
    entries(db),
    health(db),
    db.all<{ slot: number; entry: string }>('SELECT * FROM pins ORDER BY slot'),
  ])
  const stories = all
    .map((r) => prepare(r.data))
    .sort((a, b) => b.score - a.score || Date.parse(b.updated) - Date.parse(a.updated))
  const active = stories.filter((s) => s.origin !== 'Kimün')
  const pool = active.length ? active : stories
  const latest = Math.max(...pool.map((s) => Date.parse(s.cut)))
  const order = pool.filter((s) => latest - Date.parse(s.cut) <= 72 * 3600000).map((s) => s.id)
  for (const p of pins) {
    if (!pool.some((s) => s.id === p.entry)) continue
    const i = order.indexOf(p.entry)
    if (i >= 0) order.splice(i, 1)
    order.splice(p.slot - 1, 0, p.entry)
  }
  return { ...archived, stories, cover: order.slice(0, 5), cut: iso(latest), channels }
}
export async function desk(db: DB) {
  return {
    cases: await entries(db, true),
    channels: await health(db),
    pins: await db.all<{ slot: number; entry: string }>('SELECT * FROM pins ORDER BY slot'),
    attempts: await db.all<{
      channel: string
      at: string
      status: string
      url: string
      error: string
      method: string
      code: number
      total: number
      added: number
    }>('SELECT * FROM attempts ORDER BY id DESC LIMIT 100'),
    audit: await db.all<{ entry: string; action: string; at: string }>(
      'SELECT entry,action,at FROM audit ORDER BY seq DESC LIMIT 80',
    ),
    items: await db.all<Article>(articlesSQL + "WHERE channel!='Kimün' ORDER BY id DESC LIMIT 300"),
  }
}
export type Desk = Awaited<ReturnType<typeof desk>>
export async function edit(
  db: DB,
  body: { action: string; ids?: string[]; id: string; version: number; status: string; data: EventRecord },
) {
  const all = await entries(db, true)
  if (body.action === 'pin') {
    const ids = body.ids || []
    if (
      ids.length > 5 ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !all.some((r) => r.id === id && r.status === 'published'))
    )
      throw Error('Selección inválida')
    const batch: Query[] = [['DELETE FROM pins', []]]
    ids.forEach((id, i) => batch.push(['INSERT INTO pins VALUES(?,?)', [i + 1, id]]))
    batch.push([
      'INSERT INTO audit(entry,at,action,payload) VALUES(?,?,?,?)',
      ['portada', iso(), 'orden', JSON.stringify(ids)],
    ])
    await db.batch(batch)
    return
  }
  const original = all.find((r) => r.id === body.id)
  if (!original || original.version !== body.version)
    throw Error('La ficha cambió. Actualiza antes de guardar.')
  const { status, data } = body
  if (!['published', 'pending', 'rejected'].includes(status)) throw Error('Estado inválido')
  if (status !== 'published' && !all.some((r) => r.status === 'published' && r.id !== original.id))
    throw Error('Conserva al menos una ficha publicada.')
  if (
    !Array.isArray(data.refs) ||
    !data.refs.length ||
    data.refs.length > 60 ||
    !Array.isArray(data.evidence)
  )
    throw Error('Selecciona entre 1 y 60 notas.')
  const history = original.data.origin === 'Kimün'
  const source = history
    ? archived.stories.flatMap((s) => s.articles)
    : await db.all<Article>(
        articlesSQL + "WHERE channel!='Kimün' AND id IN (" + data.refs.map(() => '?').join(',') + ')',
        ...data.refs,
      )
  const articles = source
    .filter((a) => data.refs.includes(a.ref))
    .map((a) => ({ ...a, official: !!a.official }))
  if (articles.length !== data.refs.length || !Object.hasOwn(photos, data.image))
    throw Error('Referencias inválidas.')
  const event = {
    ...original.data,
    articles,
    automatic: false,
    cut: history ? original.data.cut : iso(),
    refs: data.refs,
    evidence: data.evidence,
    scores: data.scores,
    image: data.image,
  }
  for (const name of ['title', 'short', 'summary', 'reason', 'category', 'region'] as const) {
    if (typeof data[name] !== 'string' || !data[name].trim() || data[name].length > 900)
      throw Error('Revisa ' + name)
    event[name] = data[name].trim()
  }
  prepare(event)
  const stamp = iso()
  const result = await one<{ id: string }>(
    db,
    `INSERT INTO cases(id,data,status,updated,edited) VALUES(?,?,?,?,1)
 ON CONFLICT(id) DO UPDATE SET data=excluded.data,status=excluded.status,edited=1,updated=excluded.updated,version=cases.version+1 WHERE cases.version=? RETURNING id`,
    original.id,
    JSON.stringify(event),
    status,
    stamp,
    body.version,
  )
  if (!result) throw Error('Conflicto de versión')
  if (status !== 'published') await run(db, 'DELETE FROM pins WHERE entry=?', original.id)
}
