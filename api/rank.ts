import { fold, unique } from './core.ts'
import type { Item } from './feeds.ts'
// Unsupervised TF-IDF clustering. Keep singletons so little-covered topics survive.
const stop = new Set(
  'que del las los para con por tras una ante mas sus sin desde entre como sobre este esta hasta Chile donde sera pero quien hoy todo estos antes hay'
    .toLowerCase()
    .split(' '),
)
export function suggest(input: Item[]) {
  const rows = unique(input)
  const df = new Map<string, number>()
  const docs = rows.map((a) => {
    const terms = new Set(
      fold(a.title)
        .split(' ')
        .filter((t) => t.length > 2 && !stop.has(t)),
    )
    terms.forEach((t) => df.set(t, (df.get(t) || 0) + 1))
    return terms
  })
  const vectors = docs.map((d) => {
    const v = new Map([...d].map((t) => [t, 1 + Math.log((docs.length + 1) / (1 + df.get(t)!))]))
    const norm = Math.hypot(...v.values()) || 1
    v.forEach((w, t) => v.set(t, w / norm))
    return v
  })
  const dot = (a: number, b: number) => {
    let value = 0
    vectors[a].forEach((w, t) => (value += w * (vectors[b].get(t) || 0)))
    return value
  }
  const groups: number[][] = []
  const index = new Map<string, Set<number>>()
  for (let i = 0; i < rows.length; i++) {
    const options = new Set<number>()
    docs[i].forEach((t) => index.get(t)?.forEach((j) => options.add(j)))
    let best = -1,
      max = 0.32
    for (const j of options) {
      if (Math.abs(Date.parse(rows[j].date) - Date.parse(rows[i].date)) > 48 * 3600000) continue
      const similarity = dot(i, j)
      if (similarity > max && [...docs[i]].filter((t) => docs[j].has(t)).length >= 2) {
        best = j
        max = similarity
      }
    }
    if (best < 0) {
      groups[i] = [i]
      docs[i].forEach((t) => {
        if (!index.has(t)) index.set(t, new Set())
        index.get(t)!.add(i)
      })
    } else groups[best].push(i)
  }
  // Extract the most central headline, preserving its exact source.
  return groups.filter(Boolean).map((group) => {
    const sum = (i: number) => group.reduce((s, j) => s + dot(i, j), 0)
    const central = group.reduce((a, b) => (sum(a) >= sum(b) ? a : b))
    return { summary: rows[central].title, citation: rows[central].link, items: group.map((i) => rows[i]) }
  })
}
