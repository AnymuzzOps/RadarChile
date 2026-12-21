import type { SourceState } from '../api/monitor'
import type { Story } from '../api/core'
export function state(c?: SourceState) {
  if (!c?.checked) return 'Pendiente'
  if (c.status === 'error') return 'Inaccesible'
  if (Date.parse(c.next) < Date.now() - 1800000) return 'Consulta vencida'
  return 'Disponible'
}
export function mark(s: Story, name: string, channels: SourceState[]) {
  if (s.articles.some((a) => a.source === name && !a.official)) return 'Con cobertura'
  if (s.origin === 'Kimün') return 'Sin detección'
  const c = channels.find((a) => a.name === name)
  const label = state(c)
  if (label !== 'Disponible') return label
  if (!c?.success || Date.parse(c.success) < Date.parse(s.articles[0].date)) return 'Pendiente'
  return 'Sin detección'
}
