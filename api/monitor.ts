import robotsParser from 'robots-parser'
import { XMLParser } from 'fast-xml-parser'
import { parseHTML } from 'linkedom'
import { canonical, fold, unique } from './core.ts'
import { feeds, parseFeed } from './feeds.ts'
import type { Item, Feed, Method } from './feeds.ts'
import { iso, one, run } from './store.ts'
import type { DB, Query } from './store.ts'

export type Health = {
  name: string
  checked: string | null
  success: string | null
  changed: string | null
  next: string
  failures: number
  method: string
  etag: string
  modified: string
  status: string
  error: string
  fetched: number
  inserted: number
  interval: number
}
export type SourceState = Health & {
  official: boolean
  regional: boolean
  url: string
  activity?: { n: number; avgMinutes: number | null }
}
type Endpoint = { url: string; method: Method; selector?: string }
const bot = 'RadarChile'
const headers = { 'User-Agent': bot + '/1.0 (lector de noticias de Chile)' }
const minute = 60000
const maxSize = 1500000
class Failure extends Error {
  code: number
  stop: boolean
  retry: number
  constructor(message: string, code = 0, stop = false, retry = 0) {
    super(message)
    this.code = code
    this.stop = stop
    this.retry = retry
  }
}
async function body(res: Response, limit = maxSize) {
  if (!res.body) throw new Failure('Respuesta vacía')
  const r = res.body.getReader(),
    decoder = new TextDecoder()
  let text = '',
    len = 0
  while (true) {
    const { value, done } = await r.read()
    if (done) break
    len += value.length
    if (len > limit) {
      await r.cancel()
      throw new Failure('Supera el límite de tamaño', res.status, true)
    }
    text += decoder.decode(value, { stream: true })
  }
  return text + decoder.decode()
}
function failure(res: Response) {
  const raw = res.headers.get('retry-after')
  const wait = raw ? (Number.isFinite(+raw) ? Number(raw) * 1000 : Date.parse(raw) - Date.now()) : 0
  return new Failure(
    'HTTP ' + res.status,
    res.status,
    [401, 403, 407, 429, 451].includes(res.status) || (res.status >= 300 && res.status < 400),
    Math.max(0, wait || 0),
  )
}
async function permissions(db: DB, url: string, get: typeof fetch) {
  const origin = new URL(url).origin
  const robots = origin + '/robots.txt'
  let rules = (
    await one<{ rules: string }>(db, 'SELECT rules FROM robots WHERE origin=? AND expires>?', origin, iso())
  )?.rules
  if (rules === undefined) {
    const response = await get(robots, { headers, signal: AbortSignal.timeout(9000), redirect: 'manual' })
    if (!response.ok && response.status !== 404) {
      const e = failure(response)
      e.stop = true
      throw e
    }
    rules = response.status === 404 ? '' : await body(response, 512000)
    if (/<html/i.test(rules)) throw new Failure('robots.txt ilegible', 0, true)
    await run(
      db,
      'INSERT OR REPLACE INTO robots(origin,rules,expires) VALUES(?,?,?)',
      origin,
      rules,
      iso(Date.now() + 360 * minute),
    )
  }
  const policy = robotsParser(robots, rules)
  if (policy.isAllowed(url, bot) === false) throw new Failure('Ruta excluida por robots.txt', 0, true)
  return (policy.getCrawlDelay(bot) || 0) * 1000
}
export function extract(feed: Feed, target: Endpoint, text: string): Item[] {
  if (target.method === 'api' || target.method === 'rss')
    return parseFeed({ ...feed, url: target.url, json: target.method === 'api' }, text)
  if (/<!ENTITY/i.test(text)) throw Error('Entidad no admitida')
  let list: { title: string; link: string; date: string }[] = []
  if (target.method === 'sitemap') {
    if (/<!DOCTYPE/i.test(text)) throw Error('XML no admitido')
    const entries = new XMLParser({
      removeNSPrefix: true,
      parseTagValue: false,
      processEntities: false,
    }).parse(text).urlset?.url
    list = [entries]
      .flat()
      .slice(0, 300)
      .map((r) => ({ title: r?.news?.title, link: r?.loc, date: r?.news?.publication_date }))
  } else {
    if (!target.selector) throw Error('Falta selector de índice autorizado')
    const dom = parseHTML(text).document
    list = Array.from(dom.querySelectorAll(target.selector))
      .slice(0, 100)
      .map((e) => {
        const a = e.querySelector('h2 a[href], h3 a[href], a[rel=bookmark]')
        return {
          title: a?.textContent || '',
          link: a?.getAttribute('href') || '',
          date: e.querySelector('time[datetime]')?.getAttribute('datetime') || '',
        }
      })
  }
  const results: Item[] = []
  for (const r of list) {
    try {
      if (
        typeof r.title !== 'string' ||
        !r.title.trim() ||
        !r.link ||
        !/(Z|[+-]\d\d:?\d\d)$/i.test(r.date) ||
        !(Date.parse(r.date) <= Date.now())
      )
        continue
      const url = new URL(r.link, target.url)
      if (url.origin !== new URL(target.url).origin) continue
      results.push({
        source: feed.name,
        link: canonical(url.href),
        title: r.title.trim().slice(0, 400),
        date: iso(Date.parse(r.date)),
        official: Number(!!feed.official),
      })
    } catch {
      continue
    }
  }
  if (!results.length) throw Error('Índice sin noticias con título y fecha de publicación')
  return unique(results)
}
export async function health(db: DB, stats = true): Promise<SourceState[]> {
  const activity = stats
    ? await db.all<{ channel: string; n: number; avgMinutes: number | null }>(
        `SELECT channel, count(*) n, round((julianday(max(date))-julianday(min(date)))*1440.0/nullif(count(*)-1,0),1) avgMinutes FROM items WHERE date>=? AND channel!='Kimün' GROUP BY channel`,
        iso(Date.now() - 86400000),
      )
    : []
  const rows = await db.all<Health>('SELECT * FROM channels')
  return feeds.map((f) => ({
    name: f.name,
    activity: activity.find((row) => row.channel === f.name),
    url: f.url,
    official: !!f.official,
    regional: !!f.regional,
    checked: null,
    success: null,
    changed: null,
    next: '',
    failures: 0,
    interval: f.minutes || 30,
    status: 'pending',
    error: '',
    fetched: 0,
    inserted: 0,
    method: '',
    modified: '',
    etag: '',
    ...rows.find((r) => r.name === f.name),
  }))
}
async function ingest(db: DB, feed: Feed, list: Item[], at: string) {
  let added = 0
  for (let i = 0; i < list.length; i += 12) {
    const batch = list.slice(i, i + 12)
    const keys = batch.map((r) => feed.name + '|' + r.date.slice(0, 10) + '|' + fold(r.title))
    const seen = await db.all<{ fingerprint: string }>(
      'SELECT fingerprint FROM signatures WHERE fingerprint IN (' + keys.map(() => '?').join(',') + ')',
      ...keys,
    )
    const known = new Set(seen.map((r) => r.fingerprint))
    const fresh = batch.map((item, j) => ({ item, key: keys[j] })).filter((x) => !known.has(x.key))
    const queries: Query[] = []
    if (fresh.length) {
      queries.push([
        'INSERT OR IGNORE INTO items(source,link,title,date,observed,official,channel) VALUES ' +
          fresh.map(() => '(?,?,?,?,?,?,?)').join(','),
        fresh.flatMap(({ item: a }) => [a.source, a.link, a.title, a.date, at, a.official, feed.name]),
      ])
      queries.push([
        'INSERT OR IGNORE INTO signatures(fingerprint,first_link) VALUES ' +
          fresh.map(() => '(?,?)').join(','),
        fresh.flatMap(({ item, key }) => [key, item.link]),
      ])
    }
    if (queries.length) await db.batch(queries)
  }
  if (list.length)
    added = (await one<{ n: number }>(
      db,
      'SELECT count(*) n FROM items WHERE source=? AND observed=?',
      feed.name,
      at,
    ))!.n
  return added
}
export async function poll(db: DB, f: Feed, get: typeof fetch = fetch, force = false) {
  const now = Date.now()
  await run(db, 'INSERT OR IGNORE INTO channels(name,next) VALUES(?,?)', f.name, iso(0))
  const prev = await one<Health>(
    db,
    'UPDATE channels SET next=? WHERE name=? AND (next<=? OR ?=1) RETURNING *',
    iso(now + 5 * minute),
    f.name,
    iso(now),
    Number(force),
  )
  if (!prev) return
  const methods: Endpoint[] = [{ url: f.url, method: f.json ? 'api' : 'rss' }, ...(f.alternatives || [])]
  let code = 0,
    wait = 0,
    err = '',
    status = 'error',
    total = 0,
    added = 0,
    etag = '',
    modified = '',
    method = '',
    delay = 0
  const log: Query[] = []
  for (const target of methods) {
    const started = Date.now()
    method = target.method
    let stop = false
    try {
      if (!target.url.startsWith('https://') || new URL(target.url).origin !== new URL(f.url).origin)
        throw new Failure('Dominio no autorizado', 0, true)
      delay = await permissions(db, target.url, get)
      if (delay > 0 && started - now < delay && log.length)
        throw new Failure('Pausa requerida por el sitio', 0, true, delay)
      const conditional: Record<string, string> = {}
      if (prev.method === method && prev.success) {
        if (prev.etag) conditional['If-None-Match'] = prev.etag
        if (prev.modified) conditional['If-Modified-Since'] = prev.modified
      }
      const res = await get(target.url, {
        headers: { ...headers, ...conditional },
        signal: AbortSignal.timeout(12000),
        redirect: 'manual',
      })
      code = res.status
      if (code === 304 && Object.keys(conditional).length) {
        etag = prev.etag
        modified = prev.modified
        status = 'unchanged'
      } else {
        if (!res.ok) throw failure(res)
        const list = extract(f, target, await body(res)).slice(0, 100)
        total = list.length
        added = await ingest(db, f, list, iso())
        etag = res.headers.get('etag') || ''
        modified = res.headers.get('last-modified') || ''
        status = 'ok'
      }
      err = ''
    } catch (e) {
      const failure =
        e instanceof Failure
          ? e
          : new Failure(e instanceof Error ? e.message : 'Error de consulta', code, e instanceof TypeError)
      err = failure.message.slice(0, 180)
      code = failure.code
      stop = failure.stop
      wait = Math.max(
        failure.retry,
        [401, 403, 407, 451].includes(code) || err.includes('robots.txt') ? 360 * minute : 0,
      )
    }
    log.push([
      'INSERT INTO attempts(channel,at,method,url,status,code,total,added,error,duration) VALUES(?,?,?,?,?,?,?,?,?,?)',
      [f.name, iso(), method, target.url, status, code, total, added, err, Date.now() - started],
    ])
    if (stop || !err || delay > 0) break
  }
  const failures = err ? prev.failures + 1 : 0
  const interval = Math.ceil(
    Math.max(
      wait / minute,
      delay / minute,
      err ? Math.min(360, 5 * 2 ** Math.min(failures - 1, 7)) : f.minutes || 30,
    ),
  )
  const checked = iso()
  log.push([
    'UPDATE channels SET checked=?,success=?,changed=?,next=?,failures=?,method=?,etag=?,modified=?,status=?,error=?,fetched=?,inserted=?,interval=? WHERE name=?',
    [
      checked,
      err ? prev.success : checked,
      added ? checked : prev.changed,
      iso(Date.now() + interval * minute),
      failures,
      method,
      etag,
      modified,
      status,
      err,
      total,
      added,
      interval,
      f.name,
    ],
  ])
  await db.batch(log)
  return { name: f.name, status, total, added, err }
}
export async function due(db: DB, max = 1) {
  const channels = await health(db, false)
  const ready = channels
    .filter((c) => c.next <= iso())
    .sort((a, b) => a.next.localeCompare(b.next))
    .slice(0, max)
  for (const c of ready)
    await poll(
      db,
      feeds.find((f) => f.name === c.name)!,
    )
}
