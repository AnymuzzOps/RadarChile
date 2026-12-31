import type { Article, Story } from '../shared/edition'
export const date = (value: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('es-CL', { ...options, timeZone: 'America/Santiago' })
    .format(new Date(value))
    .replaceAll('.', '')
export const day = (s: string) => date(s, { day: 'numeric', month: 'short' })
export const full = (s: string) => date(s, { day: 'numeric', month: 'short', year: 'numeric' })
export const hour = (s: string) => date(s, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export const stamp = (s: string) => full(s) + ' · ' + hour(s) + ' h'
export const two = (n: number) => String(n).padStart(2, '0')
export const delta = (s: Story, a: Article) => {
  const sec = Math.round((Date.parse(a.date) - Date.parse(s.articles[0].date)) / 1000)
  return sec === 0
    ? 'Inicio'
    : sec < 60
      ? '+' + sec + ' s'
      : '+' + (sec >= 3600 ? Math.floor(sec / 3600) + ' h ' : '') + Math.floor((sec % 3600) / 60) + ' min'
}
export const plural = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's')
export const words = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
export const sections = ['Portada', 'Observatorio', 'Cronología', 'Historial']
export const criteria = ['Gravedad', 'Urgencia', 'Impacto social', 'Impacto ambiental', 'Impacto económico']
export const weights = [30, 25, 20, 15, 10]

