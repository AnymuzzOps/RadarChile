import { photos } from './photos.ts'
import type { SourceState } from './monitor.ts'
import archive from '../data/archive.json' with { type: 'json' }
import events from '../data/events.json' with { type: 'json' }
import approved from '../data/approved.json' with { type: 'json' }
export type Article = (typeof archive.articles)[number] & { observed?: string; official?: boolean }
export type EventRecord = (typeof events)[number] & {
  articles: Article[]
  media: string[]
  cut: string
  origin: string
  start?: string
  credit?: string
  license?: string
  original?: string
  attribution?: string
  automatic?: boolean
}
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
export function canonical(link: string) {
  const u = new URL(link)
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) throw Error('Enlace inválido')
  u.hash = ''
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/i.test(k)) u.searchParams.delete(k)
  u.searchParams.sort()
  return u.href
}
export function unique<T extends { title: string; link: string; source: string; date: string }>(
  items: T[],
) {
  const seen = new Set<string>()
  return items.filter((a) => {
    const keys = [a.source + canonical(a.link), a.source + a.date.slice(0, 10) + fold(a.title)]
    if (keys.some((k) => seen.has(k))) return false
    keys.forEach((k) => seen.add(k))
    return true
  })
}
export const weights = [30, 25, 20, 15, 10]
export const score = (s: number[]) => Math.round(s.reduce((t, n, i) => t + (n * weights[i]) / 4, 0))
export function prepare(e: EventRecord) {
  const articles = unique(e.articles).sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
  if (
    !e.reason ||
    !e.category ||
    !e.short ||
    !e.title ||
    !e.summary ||
    !e.region ||
    !e.id.match(/^[a-z0-9-]+$/) ||
    !e.evidence.length ||
    e.evidence.some((id) => !articles.some((a) => a.ref === id)) ||
    e.scores.length !== 5 ||
    e.scores.some((n) => !Number.isInteger(n) || n > 4 || n < 0) ||
    !Number.isFinite(Date.parse(e.cut)) ||
    articles.some(
      (a) => !(Date.parse(a.date) <= Date.parse(e.cut)) || (!a.official && !e.media.includes(a.source)),
    )
  )
    throw Error('Revisar datos de ' + e.id)
  return {
    ...e,
    ...photos[e.image],
    refs: articles.map((a) => a.ref),
    articles,
    score: score(e.scores),
    updated: articles.at(-1)!.date,
    count: new Set(articles.filter((a) => !a.official).map((a) => a.source)).size,
  }
}
export type Story = ReturnType<typeof prepare>
export function edition() {
  const original = events.map((e) =>
    prepare({
      ...e,
      origin: 'Kimün',
      cut: archive.cut,
      media: archive.media,
      articles: archive.articles.filter((a) => e.refs.includes(a.ref)),
    }),
  )
  const all = [...(approved as EventRecord[]).map(prepare), ...original]
  if (new Set(all.map((e) => e.id)).size !== all.length) throw Error('ID repetido')
  const latest = Math.max(...all.map((e) => Date.parse(e.cut)))
  const stories = all.sort((a, b) => b.score - a.score || Date.parse(b.updated) - Date.parse(a.updated))
  const cover = stories.filter((e) => latest - Date.parse(e.cut) < 72 * 3600000).slice(0, 5)
  return {
    stories,
    cover: cover.map((e) => e.id),
    cut: new Date(latest).toISOString(),
    commit: archive.commit,
    total: archive.total,
    channels: [] as SourceState[],
  }
}
export type Edition = ReturnType<typeof edition>
