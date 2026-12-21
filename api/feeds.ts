import { XMLParser } from 'fast-xml-parser'
import { decode } from 'he'
import { canonical, unique } from './core.ts'
export type Method = 'rss' | 'api' | 'sitemap' | 'html'
export type Feed = {
  name: string
  url: string
  official?: boolean
  regional?: boolean
  json?: boolean
  minutes?: number
  alternatives?: { method: Method; url: string; selector?: string }[]
}
export const feeds: Feed[] = [
  { name: 'Cooperativa', url: 'https://www.cooperativa.cl/noticias/site/tax/port/all/rss_1___1.xml' },
  {
    name: 'La Tercera',
    url: 'https://www.latercera.com/arc/outboundfeeds/rss/category/nacional/?outputType=xml',
  },
  { name: 'ADN Radio', url: 'https://www.adnradio.cl/arc/outboundfeeds/rss/?outputType=xml' },
  {
    name: 'El Mostrador',
    url: 'https://www.elmostrador.cl/feed/',
    alternatives: [{ method: 'sitemap', url: 'https://www.elmostrador.cl/news-sitemap.xml' }],
  },
  {
    name: 'Diario Concepción',
    url: 'https://www.diarioconcepcion.cl/feed',
    regional: true,
    alternatives: [
      {
        method: 'api',
        url: 'https://www.diarioconcepcion.cl/wp-json/wp/v2/posts?per_page=20&_fields=link,title,date_gmt',
      },
    ],
  },
  { name: 'Diario Antofagasta', url: 'https://www.diarioantofagasta.cl/feed/', regional: true },
  { name: 'Minsal', url: 'https://www.minsal.cl/feed/', official: true },
  {
    name: 'Ministerio del Medio Ambiente',
    url: 'https://mma.gob.cl/wp-json/wp/v2/posts?per_page=20&_fields=link,title,date_gmt',
    official: true,
    json: true,
  },
  {
    name: 'ChileCompra',
    url: 'https://www.chilecompra.gob.cl/wp-json/wp/v2/posts?per_page=25&_fields=title,link,date_gmt',
    json: true,
    official: true,
    alternatives: [{ method: 'rss', url: 'https://www.chilecompra.gob.cl/feed/' }],
  },
  { name: 'MOP', url: 'https://www.mop.gob.cl/feed/', official: true },
]

export type Item = { source: string; title: string; date: string; link: string; official: number }
export function parseFeed(feed: Feed, text: string, now = Date.now()): Item[] {
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error('XML no admitido')
  let list
  if (feed.json) list = JSON.parse(text)
  else {
    const root = new XMLParser({
      ignoreAttributes: false,
      parseTagValue: false,
      removeNSPrefix: true,
      processEntities: false,
    }).parse(text)
    list = root?.rss?.channel?.item ?? root?.feed?.entry
  }
  const results: Item[] = []
  for (const a of (Array.isArray(list) ? list : [list]).slice(0, 100)) {
    try {
      const title = decode(String(a.title?.rendered ?? a.title?.['#text'] ?? a.title ?? ''))
        .replace(/<[^>]*>/g, '')
        .trim()
        .slice(0, 400)
      const raw = a.date_gmt ? a.date_gmt + 'Z' : (a.pubDate ?? a.published ?? a.date ?? '')
      if (!/(?:[zZ]|[+-]\d\d:?\d\d|GMT|UTC)$/.test(raw)) continue
      const time = Date.parse(raw)
      const link = canonical(a.link?.['@_href'] ?? a.link)
      const domain = new URL(feed.url).hostname.replace(/^www\./, '')
      const hostname = new URL(link).hostname
      if (hostname !== domain && !hostname.endsWith('.' + domain)) continue
      if (!title || !Number.isFinite(time) || time > now) continue
      results.push({
        title,
        link,
        date: new Date(time).toISOString(),
        source: feed.name,
        official: Number(!!feed.official),
      })
    } catch {
      continue
    }
  }
  if (!results.length) throw Error('Sin registros válidos')
  return unique(results)
}
export async function download(url: string, limit: number) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'RadarChile/0.1 (RSS reader)' },
    signal: AbortSignal.timeout(12000),
  })
  if (!res.ok || !res.body) throw Error('HTTP ' + res.status)
  const reader = res.body.getReader(),
    out = new Uint8Array(limit)
  let n = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (n + value.length > limit) {
      await reader.cancel()
      throw Error('Límite de descarga')
    }
    out.set(value, n)
    n += value.length
  }
  return out.subarray(0, n)
}
export type Command = [string, (string | number)[]]
export function commands(
  channel: string,
  items: Item[],
  err: string,
  now = new Date().toISOString(),
): Command[] {
  const queries: Command[] = items.map((a) => [
    'INSERT OR IGNORE INTO items(source,link,title,date,observed,official,channel) VALUES(?,?,?,?,?,?,?)',
    [a.source, a.link, a.title, a.date, now, a.official, channel],
  ])
  queries.push([
    'INSERT INTO polls(channel,at,total,error) VALUES(?,?,?,?)',
    [channel, now, items.length, err],
  ])
  return queries
}
