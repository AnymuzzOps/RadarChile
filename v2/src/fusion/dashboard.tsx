import { CoverageInsight } from '../client/components/CoverageInsight'
import { CoverageByDate } from '../client/components/CoverageByDate'
import { HealthPanel } from './health'
import { mark } from './availability'
import { download } from './assets'
import { useState } from 'react'
import { ArrowUpRight, ArrowRight, ChevronDown, ExternalLink, Download, Info } from 'lucide-react'
import type { Article, Edition, Story } from '../shared/edition'
import { day, delta, full, hour, plural, sections, stamp } from './utils'
export function ArticleLink({ a }: { a: Article }) {
  return (
    <a target="_blank" rel="noreferrer" href={a.link} className="article">
      <div>
        <small>
          {a.source} · {a.dateOnly ? 'Publicación' : a.observed ? 'Publicación' : 'Marca del archivo'} {a.dateOnly ? full(a.date) : stamp(a.date)}
          <br />
          Detección · {a.observed ? stamp(a.observed) : 'No registrada'}
          {a.link.startsWith('https://news.google.com/') ? ' · vía Google Noticias' : ''}
        </small>
        {a.title}
      </div>
      <ExternalLink size={16} />
    </a>
  )
}
function Observatory({ s, data }: { s: Story; data: Edition }) {
  const direct = s.origin !== 'Kimün'
  const labels = [
    'Todos',
    'Con cobertura',
    'Sin detección',
    ...(direct ? ['Inaccesible', 'Pendiente', 'Consulta vencida'] : []),
  ]

  const [filter, set] = useState(0),
    [sort, order] = useState('Hora')
  const rows = s.media.map((name) => ({
    name,
    status: mark(s, name, data.channels),
    channel: direct ? data.channels.find((c) => c.name === name) : undefined,
    items: s.articles.filter((a) => a.source === name && !a.official),
  }))
  const max = Math.max(1, ...rows.map((r) => r.items.length))
  rows.sort((a, b) =>
    sort === 'Medio'
      ? a.name.localeCompare(b.name)
      : sort === 'Artículos'
        ? b.items.length - a.items.length
        : (Date.parse(a.items[0]?.date) || Infinity) - (Date.parse(b.items[0]?.date) || Infinity),
  )
  return (
    <>
      <div className="filter">
        <div className="chips">
          {labels.map((n, i) => (
            <button key={i} className={filter === i ? 'chosen' : ''} onClick={() => set(i)}>
              {n} {i ? rows.filter((r) => r.status === n).length : rows.length}
            </button>
          ))}
        </div>
        <label>
          Ordenar por{' '}
          <select value={sort} onChange={(e) => order(e.target.value)}>
            {['Hora', 'Artículos', 'Medio'].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="table">
        <div className="row heading">
          <span>Medio</span>
          <span>{direct ? 'Publicación' : 'Marca del archivo'}</span>
          <span>Diferencia</span>
          <span>Artículos</span>
        </div>
        {rows
          .filter((r) => !filter || r.status === labels[filter])
          .map(({ name, items, status, channel }) =>
            items.length ? (
              <details key={name}>
                <summary className="row">
                  <b>
                    <i />
                    <span>
                      {name}
                      {channel && (
                        <small>Consulta · {channel.checked ? stamp(channel.checked) : 'Pendiente'}</small>
                      )}
                    </span>
                  </b>
                  <span>
                    {day(items[0].date)}{items[0].dateOnly ? '' : ' · '+hour(items[0].date)}
                  </span>
                  <span>{items[0].dateOnly || s.articles[0].dateOnly ? '—' : delta(s, items[0])}</span>
                  <span className="bar">
                    <i style={{ width: (items.length / max) * 75 + '%' }} />
                    {items.length}
                  </span>
                  <ChevronDown size={17} />
                </summary>
                {items.map((a) => (
                  <ArticleLink key={a.ref} a={a} />
                ))}
              </details>
            ) : (
              <div className="row absent" key={name}>
                <b>
                  <i />
                  <span>
                    {name}
                    {channel && (
                      <small>Consulta · {channel.checked ? stamp(channel.checked) : 'Pendiente'}</small>
                    )}
                  </span>
                </b>
                <span>{status}</span>
                <span>—</span>
                <span>{status === 'Sin detección' ? '0' : '—'}</span>
              </div>
            ),
          )}
      </div>
      {s.articles.some((a) => a.official) && (
        <>
          <h3>Organismos oficiales</h3>
          {s.articles
            .filter((a) => a.official)
            .map((a) => (
              <ArticleLink key={a.ref} a={a} />
            ))}
        </>
      )}
    </>
  )
}
function Timeline({ s }: { s: Story }) {
  const [only, set] = useState(false),
    [source, filter] = useState('')
  return (
    <>
      <div className="filter">
        <div className="chips">
          <button className={!only ? 'chosen' : ''} onClick={() => set(false)}>
            Todas las notas
          </button>
          <button className={only ? 'chosen' : ''} onClick={() => set(true)}>
            Primera por fuente
          </button>
        </div>
        <select aria-label="Filtrar fuente" value={source} onChange={(e) => filter(e.target.value)}>
          <option value="">Todas las fuentes</option>
          {[...new Set(s.articles.map((a) => a.source))].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </div>
      <div className="timeline">
        {s.articles.map((a, i) => {
          const first = s.articles.findIndex((x) => a.source === x.source) === i
          if ((only && !first) || (source && a.source !== source)) return null
          return (
            <div key={a.ref} className="moment">
              <time>
                {day(a.date)}{a.dateOnly?'':' · '+hour(a.date)}
                <small>{a.dateOnly || s.articles[0].dateOnly?'Hora no verificada':delta(s, a)}</small>
              </time>
              <a href={a.link} target="_blank" rel="noreferrer">
                <small>
                  {a.source} {first ? '· Primera nota del grupo' : ''} ·{' '}
                  {a.observed ? 'Detección ' + stamp(a.observed) : 'Detección desconocida'}
                </small>
                {a.title} <ArrowUpRight size={16} />
              </a>
            </div>
          )
        })}
      </div>
    </>
  )
}
type Props = {
  story: Story
  data: Edition
  section: number
  changeTab: (t: number) => void
  choose: (s: Story, section: number) => void
  method: () => void
  priority: () => void
  sources: () => void
}
function Revisions() {
 return <section className="revisions"><h3>Historial y estadísticas</h3><p>Consulta las métricas acumuladas de los últimos 14 días, categorías y actividad de las fuentes.</p><a className="link" href="/datos">Ver datos y estadísticas ↗</a></section>
}
function History({ data, choose }: Pick<Props, 'data' | 'choose'>) {
  const [metric, change] = useState(0),
    [low, filter] = useState(false),
    [date, setDate] = useState('')
  const days = [
    ...new Set(
      data.stories
        .flatMap((s) => s.articles.map((a) => a.date))
        .sort((a, b) => Date.parse(a) - Date.parse(b))
        .map((d) => full(d)),
    ),
  ]
  const rows = data.stories
    .filter((s) => !low || s.count <= 2)
    .map((s) => {
      const a = s.articles.filter((a) => !a.official && (!date || full(a.date) === date))
      return { s, n: metric === 1 ? a.length : new Set(a.map((x) => x.source)).size }
    })
  const max = Math.max(1, ...rows.map((r) => r.n))
  return (
    <>
      <div className="filter">
        <div className="chips">
          {['Medios', 'Artículos'].map((t, i) => (
            <button className={metric === i ? 'chosen' : ''} onClick={() => change(i)} key={t}>
              {t}
            </button>
          ))}
        </div>
        <label>
          <input type="checkbox" checked={low} onChange={() => filter(!low)} /> Hasta dos medios en total
        </label>
        <select aria-label="Día" value={date} onChange={(e) => setDate(e.target.value)}>
          <option value="">Todo el período</option>
          {days.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </div>
      <div className="compare">
        {rows.map(({ s, n }) => (
          <button key={s.id} onClick={() => choose(s, 1)}>
            <span>{s.short}</span>
            <span className="bar">
              <i style={{ width: (85 * n) / max + '%' }} />
              {n}
            </span>
            <ArrowRight size={18} />
          </button>
        ))}
      </div>
      <h3>Artículos por día</h3>
      <div className="days">
        {days.map((d) => (
          <button
            className={d === date ? 'chosen' : ''}
            key={d}
            onClick={() => setDate(date === d ? '' : d)}
          >
            {d}
            <strong>
              {rows.reduce(
                (t, r) => t + r.s.articles.filter((a) => !a.official && full(a.date) === d).length,
                0,
              )}
            </strong>
          </button>
        ))}
      </div>
      <p>
        Solo se cuentan los acontecimientos seleccionados. Los días inicial y final pueden ser parciales. Un
        cero indica ausencia de coincidencias en la muestra.
      </p>
      <Revisions />
    </>
  )
}
function directUnknown(s:Story,data:Edition){return s.origin==='Kimün'?0:s.media.filter(n=>!['Con cobertura','Sin detección'].includes(mark(s,n,data.channels))).length}
export function Dashboard(props: Props) {
  const { data, story: s, section, changeTab, choose, method, priority, sources } = props
  return (
    <>
      <div className="eyebrow">
        <span className="topic">
          <i />
          {section === 3 ? 'Historial' : s.origin === 'Kimün' ? 'Archivo' : 'Monitoreo'} ·{' '}
          {full(section === 3 ? data.cut : s.cut)}
        </span>
      </div>
      <div className="dashTitle">
        <h2>
          {section === 1
            ? 'Observatorio de medios'
            : section === 2
              ? 'Cronología de cobertura'
              : 'Historial de cobertura'}
        </h2>
        {section !== 3 && (
          <select
            className="picker"
            aria-label="Acontecimiento"
            value={s.id}
            onChange={(e) =>
              choose(
                data.stories.find((a) => a.id === e.target.value)!,
                section,
              )
            }
          >
            {data.stories.map((a) => (
              <option key={a.id} value={a.id}>
                {a.short}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="tabs">
        {sections.slice(1).map((n, i) => (
          <button key={n} className={section === i + 1 ? 'current' : ''} onClick={() => changeTab(i + 1)}>
            {n}
          </button>
        ))}
      </div>
      {section !== 3 ? (
        <>
          <h3>{s.title}</h3>
          <CoverageInsight id={s.id} eventStart={s.eventStart} articles={s.articles} archive={s.origin==='Kimün'} />
          <p>
            {s.origin === 'Kimün'
              ? 'Muestra histórica de Kimün. No se conocen las horas de detección ni de consulta originales.'
              : s.automatic
                ? 'Agrupación automática provisional. Revisa los enlaces para contrastar el contenido.'
                : 'Muestra de publicaciones verificadas; no es una auditoría exhaustiva.'}
          </p>
          <div className="metrics">
            <div>
              <small>Medios detectados</small>
              <strong>
                {s.count} {s.origin!=='Muestra verificada' && <em>/ {s.media.length}</em>}
              </strong>
            </div>
            <div>
              <small>Sin detección</small>
              <strong>{s.origin==='Muestra verificada'?'—':s.media.filter((n) => mark(s, n, data.channels) === 'Sin detección').length}</strong>
              {directUnknown(s,data)>0 && <small>{directUnknown(s,data)} sin comprobar</small>}
            </div>
            <button onClick={sources}>
              <small>
                Publicaciones <ArrowUpRight size={15} />
              </small>
              <strong>{s.articles.length}</strong>
            </button>
            <button onClick={priority}>
              <small>
                Prioridad <Info size={15} />
              </small>
              <strong>
                {s.score} <em>/ 100</em>
              </strong>
            </button>
          </div>
          <p>
            Los registros no equivalen a cobertura total. {' '}
            <button className="inline" onClick={method}>
              Metodología
            </button>
          </p>
          {section === 1 ? (
            <>
              <CoverageByDate id={s.id} eventStart={s.eventStart} articles={s.articles} archive={s.origin==='Kimün'} priority={s.score} />
              <details className="coverageTableDetails"><summary>Ver detalle por medio y enlaces</summary><Observatory s={s} data={data} /></details>
              {data.channels.length>0 && <details className="health-accordion"><summary>Estado de las {data.channels.length} fuentes monitoreadas</summary><HealthPanel channels={data.channels} monitorEnabled={data.monitorEnabled} monitorRoundMinutes={data.monitorRoundMinutes} lastIngestAt={data.lastIngestAt} /></details>}
            </>
          ) : (
            <Timeline s={s} />
          )}
        </>
      ) : (
        <History data={data} choose={choose} />
      )}
      <div className="filter">
        <button className="link" onClick={method}>
          <Info size={17} /> Alcance y fuentes
        </button>
        <a className="link" href={download} download="radarchile.json">
          <Download size={17} /> Descargar datos
        </a>
      </div>
    </>
  )
}

