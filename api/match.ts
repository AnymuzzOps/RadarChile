import { communes } from '@clregions/data/array'
import { fold } from './core.ts'
import type { Article, EventRecord } from './core.ts'
import { feeds } from './feeds.ts'

const zones = [
  'Tarapacá',
  'Antofagasta',
  'Atacama',
  'Coquimbo',
  'Valparaíso',
  "O'Higgins",
  'Maule',
  'Biobío',
  'Araucanía',
  'Los Lagos',
  'Aysén',
  'Magallanes',
  'Metropolitana',
  'Los Ríos',
  'Arica y Parinacota',
  'Ñuble',
]
const generic = new Set([
  'el bosque',
  'la union',
  'la cruz',
  'los lagos',
  'el monte',
  'navidad',
  'los angeles',
  'victoria',
  'independencia',
  'providencia',
  'la estrella',
  'primavera',
  'san pedro',
  'casablanca',
  'rio negro',
  'florida',
  'sierra gorda',
  'el tabo',
  'central',
  'lago verde',
  'tierra amarilla',
  'estacion central',
  'los sauces',
  'nacimiento',
  'retiro',
  'san nicolas',
  'porvenir',
  'litueche',
  'chile chico',
])
const names = new Map<string, string>()
for (const c of communes) {
  const key = fold(c.name)
  if (!generic.has(key)) names.set(key, zones[Number(c.id.slice(0, 2)) - 1])
}
for (const z of zones) names.set(fold(z), z)
for (const [name, z] of [
  ['region metropolitana', 'Metropolitana'],
  ['rm', 'Metropolitana'],
  ['mapocho', 'Metropolitana'],
  ['los bronces', 'Metropolitana'],
  ['gran santiago', 'Metropolitana'],
  ['la cruz', 'Valparaíso'],
  ['la araucania', 'Araucanía'],
  ['rancagua', "O'Higgins"],
])
  names.set(name, z)
const topics: [RegExp, string, string, number[]][] = [
  [/incendio|fuego|siniestro forestal|llamas|quema forestal/, 'Incendios', 'bosque', [3, 4, 3, 3, 1]],
  [/sismo|temblor|terremoto|movimiento telurico/, 'Actividad sísmica', 'andes', [2, 3, 2, 0, 1]],
  [/inundacion|desborde|anegamiento|aluvion/, 'Inundaciones', 'sur', [3, 4, 3, 3, 2]],
  [
    /corte de agua|suspension de agua|suministro (de agua|sanitario)|agua potable/,
    'Agua potable',
    'agua',
    [2, 3, 3, 0, 1],
  ],
  [
    /corte de luz|corte electrico|apag[o]n|suministro electrico|sin electricidad/,
    'Energía',
    'sol',
    [2, 3, 3, 0, 2],
  ],
  [/derrame|contaminacion|vertimiento|residuos mineros/, 'Medio ambiente', 'agua', [3, 3, 3, 4, 2]],
  [/alerta sanitaria|brote|vacunacion|epidemia/, 'Salud pública', 'andes', [3, 3, 4, 0, 1]],
  [/ola de calor|calor extremo|altas temperaturas/, 'Calor extremo', 'sol', [3, 3, 3, 1, 1]],
  [/tormenta|lluvias|precipitaciones|sistema frontal|tornado/, 'Meteorología', 'sur', [2, 3, 2, 1, 1]],
  [
    /transporte publico|metro de santiago|buses electricos|ferrocarril/,
    'Transporte',
    'andes',
    [1, 1, 3, 1, 2],
  ],
  [
    /compra publica|licitacion|gasto eficiente|mercado publico/,
    'Compras públicas',
    'andes',
    [1, 1, 2, 0, 3],
  ],
]
const stop = new Set(
  'para desde hacia con nueva una tras mas por las del los sobre esta sus este hay que sin entre donde como chile region comunas comuna reportan registra afectan afecta anuncia horas hoy alerta rojo roja emite declaran reporta por'.split(
    ' ',
  ),
)
export function analyze(title: string) {
  const t = fold(title),
    words = t.split(' ')
  const locations = new Map<string, string>()
  for (let i = 0; i < words.length; i++) {
    for (let n = Math.min(5, words.length - i); n >= 1; n--) {
      const phrase = words.slice(i, i + n).join(' ')
      if (names.has(phrase)) {
        locations.set(phrase, names.get(phrase)!)
        i += n - 1
        break
      }
    }
  }
  const topic = topics.find(([re]) => re.test(t))
  const foreign =
    /\b(argentina|bolivia|peru|colombia|ecuador|estados unidos|donald trump|brasil|venezuela|uruguay|mexico|espana|paraguay|china|israel|iran|santiago del estero|santiago de compostela)\b/.test(
      t,
    )
  const scope = !!(locations.size || /\b(chile|senapred|conaf|chilecompra|minsal)\b/.test(t)) && !foreign
  const region = [...new Set(locations.values())].join(' · ') || 'Chile'
  const terms = new Set(
    words
      .filter((w) => w.length >= 3 && !stop.has(w))
      .map((w) => w.replace(/(ciones|cion|es|os|as|s)$/, '')),
  )
  return { locations, region, topic, scope, terms, foreign }
}
type Signal = ReturnType<typeof analyze>
export function similarity(a: Signal, b: Signal, hours: number) {
  if (hours > 48 || a.foreign || b.foreign) return 0
  const place = [...a.locations.keys()].some((k) => b.locations.has(k))
  if (a.locations.size && b.locations.size && !place) {
    const common = [...a.locations.values()].some((v) => [...b.locations.values()].includes(v))
    const differentCities = [a, b].every((s) =>
      [...s.locations].some(([name, zone]) => name !== fold(zone)),
    )
    if (!common || differentCities) return 0
  }
  const overlap =
    [...a.terms].filter((w) => b.terms.has(w)).length / Math.max(1, Math.sqrt(a.terms.size * b.terms.size))
  const concept = a.topic && a.topic === b.topic
  if (!concept && overlap < 0.56) return 0
  return Math.min(
    1,
    (concept ? 0.36 : 0) + (place ? 0.3 : 0) + overlap * 0.5 + Math.exp(-hours / 18) * 0.14,
  )
}
export function draft(articles: Article[], id: string): EventRecord {
  const lead = articles.find((a) => a.official) || articles[0]
  const signals = articles.map((a) => analyze(a.title))
  const signal = signals.find((s) => s.topic && s.scope) || signals[0]
  const category = signal.topic?.[1] || 'Información nacional'
  const title = lead.title
  const extra = articles.find((a) => a.source !== lead.source && a.title !== title)
  const summary = extra
    ? extra.source + ' publicó «' + extra.title + '».'
    : 'El primer registro disponible proviene de ' + lead.source + '.'
  return {
    id,
    articles,
    category,
    region: signal.region,
    title,
    short: title.length > 46 ? category + ' · ' + signal.region : title,
    summary,
    image: signal.topic?.[2] || 'andes',
    scores: signal.topic?.[3] || [1, 1, 1, 0, 1],
    reason:
      'Estimación automática provisional según la categoría. El número de notas no modifica la prioridad.',
    refs: articles.map((a) => a.ref),
    evidence: extra ? [lead.ref, extra.ref] : [lead.ref],
    media: feeds.filter((f) => !f.official).map((f) => f.name),
    origin: 'Monitoreo directo',
    automatic: true,
    cut: new Date().toISOString(),
    start: articles.map((a) => a.date).sort()[0],
  }
}
export function eligible(articles: Article[]) {
  const signals = articles.map((a) => analyze(a.title))
  if (
    signals.some((s) => s.foreign) ||
    articles.some(
      (a) =>
        /[!?¡¿]|impactante|insolito|terror|escandalo|milagro|brutal/i.test(fold(a.title)) ||
        /[!?¡¿]/.test(a.title),
    )
  )
    return false
  if (
    articles.some((a) =>
      /\b(oferta|inscribete|participa|postula|publicidad|patrocinado)\b/.test(fold(a.title)),
    )
  )
    return false
  return (
    signals.some((s, i) => s.topic && s.scope && s.locations.size === 1 && articles[i].official) ||
    (new Set(articles.map((a) => a.source)).size >= 2 &&
      signals.every(
        (s) =>
          s.topic &&
          s.scope &&
          s.locations.size === 1 &&
          s.topic === signals[0].topic &&
          s.region === signals[0].region,
      ))
  )
}
