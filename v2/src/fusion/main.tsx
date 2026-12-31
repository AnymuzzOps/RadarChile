import { asset, readEdition } from './assets'
import { useState, useRef, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDown,
  ArrowRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ChartNoAxesColumn,
  MapPin,
  Menu,
  Newspaper,
  Pause,
  Play,
  Search,
  Share2,
  X,
  Image as Photo,
  ExternalLink,
  BookOpen,
  ArrowUpRight,
} from 'lucide-react'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/manrope/wght.css'
import type { Edition, Story } from '../shared/edition'
import { sections, stamp, plural, two, words, criteria, weights } from './utils'
import { Dashboard, ArticleLink } from './dashboard'
import { coverageInsight,formatDay } from '../shared/coverage-insight'
import './style.css'

type Panel = 'Buscar' | 'Guardados' | 'Fuentes' | 'Metodología' | 'Menú' | 'Compartir' | 'Prioridad'
const currentId = () => new URLSearchParams(location.search).get('caso')
const stored = () => {
  try {
    return JSON.parse(localStorage.radar || '[]') as string[]
  } catch {
    return []
  }
}
function App({ data: initial }: { data: Edition }) {
  const [data, update] = useState(initial)
  useEffect(() => {
    if (window.radarArchive) return
    const timer = setInterval(() => {
      if (!document.hidden && !document.querySelector('dialog[open]'))
        readEdition()
          .then(update)
          .catch(() => {})
    }, 180000)
    return () => clearInterval(timer)
  }, [])
  const cover = data.cover.map((id) => data.stories.find((s) => s.id === id)!)
  const [id, select] = useState(currentId() || cover[0].id)
  const story = data.stories.find((s) => s.id === id) || cover[0]
  const dateInsight=coverageInsight(story.id,story.articles,story.origin==='Kimün',story.eventStart)
  const idx = cover.indexOf(story)
  const isArchive = Boolean(window.radarArchive) || story.origin === 'Kimün' || Date.parse(story.updated)<Date.now()-7*86400000
  const checked = data.channels.map((c) => c.checked).filter((at): at is string => !!at && Number.isFinite(Date.parse(at))).sort()
  const latestCheck = checked.at(-1)
  const recentSources = data.channels.filter((c) => c.success && Date.parse(c.success) >= Date.now() - 3600000 && ['ok', 'unchanged'].includes(c.status)).length
  const monitorText = window.radarArchive ? 'Monitoreo en vivo no conectado' : data.monitorEnabled===false ? 'Esperando actualización automática' : !latestCheck ? 'Monitor sin consultas verificadas' : recentSources === 0 ? 'Sin fuentes consultadas con éxito en la última hora' : recentSources + ' de ' + data.channels.length + ' fuentes con éxito en la última hora' + (data.lastIngestStatus ? ' · Última ingesta: '+data.lastIngestStatus : '')

  const [panel, setPanel] = useState<Panel | null>(null)
  const [query, setQuery] = useState('')
  const [saved, save] = useState<string[]>(stored)
  const [paused, pause] = useState(matchMedia('(prefers-reduced-motion: reduce)').matches || !!currentId())
  useEffect(() => {
    if (!paused && idx < 0 && cover[0]) select(cover[0].id)
  }, [data])
  const [section, changeTab] = useState(1)
  const [inHero, setInHero] = useState(true)
  const [copied, copy] = useState(false)
  const startX = useRef(0),
    dialog = useRef<HTMLDialogElement>(null),
    dash = useRef<HTMLElement>(null)
  useEffect(()=>{
    if(new URLSearchParams(location.search).get('vista')==='cobertura'){
      requestAnimationFrame(()=>{const target=dash.current;if(target){window.scrollTo({top:target.offsetTop-65,behavior:'instant'});setInHero(false);}});
    }
  },[]);
  const link = window.radarArchive
    ? story.articles.find((a) => story.evidence.includes(a.ref))!.link
    : location.origin + location.pathname + '?caso=' + story.id
  function navigate(tab: number) {
    if (tab) changeTab(tab)
    setPanel(null)
    requestAnimationFrame(() =>
      window.scrollTo({
        top: tab ? dash.current!.offsetTop - 65 : 0,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      }),
    )
  }
  function choose(s: Story, tab?: number) {
    select(s.id)
    pause(true)
    if (!window.radarArchive) history.replaceState(null, '', '?caso=' + s.id)
    if (tab !== undefined) navigate(tab)
  }
  function shift(d: number) {
    choose(cover[(Math.max(0, idx) + d + cover.length) % cover.length])
  }
  function open(p: Panel) {
    setQuery('')
    copy(false)
    setPanel(p)
  }
  function toggle(s: Story) {
    const next = saved.includes(s.id) ? saved.filter((x) => x !== s.id) : [...saved, s.id]
    save(next)
    try {
      localStorage.radar = JSON.stringify(next)
    } catch {
      /* private browsing */
    }
  }
  useEffect(() => {
    const onScroll = () => setInHero(window.scrollY < dash.current!.offsetTop * 0.5)
    onScroll()
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  useEffect(() => {
    if (paused || panel || !inHero || idx < 0 || cover.length < 2) return
    const t = setInterval(() => {
      if (!document.hidden && window.scrollY < 80) select(cover[(idx + 1) % cover.length].id)
    }, 15000)
    return () => clearInterval(t)
  }, [paused, panel, inHero, idx])
  useEffect(() => {
    if (panel) {
      dialog.current?.showModal()
      document.body.style.overflow = 'hidden'
      dialog.current?.scrollTo(0, 0)
      dialog.current?.querySelector('input')?.focus()
    } else {
      dialog.current?.close()
      document.body.style.overflow = ''
    }
  }, [panel])
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (panel || !inHero || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') shift(e.key === 'ArrowRight' ? 1 : -1)
      if (e.key === '/') {
        e.preventDefault()
        open('Buscar')
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  })
  const isSaved = saved.includes(story.id)
  const results = data.stories.filter((s) =>
    panel === 'Guardados'
      ? saved.includes(s.id)
      : words(
          [
            s.title,
            s.summary,
            s.region,
            s.category,
            ...s.articles.map((a) => a.source + ' ' + a.title),
          ].join(' '),
        ).includes(words(query.trim())),
  )
  const nav = (
    <>
      {sections.map((n, i) => (
        <button
          className={(inHero ? 0 : section) === i ? 'current' : ''}
          key={n}
          onClick={() => navigate(i)}
        >
          {n}
        </button>
      ))}
      <button onClick={() => open('Metodología')}>Metodología</button>
    </>
  )
  return (
    <>
      <header className={inHero ? '' : 'solid'}>
        <div className="wrap head">
          <button className="brand" onClick={() => navigate(0)}>
            <img src={asset('/radar.svg')} width="39" alt="" />
            Radar<span>Chile</span>
          </button>
          <nav>{nav}</nav>
          <div className="tools">
            <button className="icon" aria-label="Buscar" onClick={() => open('Buscar')}>
              <Search />
            </button>
            <button aria-label="Guardados" className="saved" onClick={() => open('Guardados')}>
              <Bookmark size={18} fill={saved.length ? 'currentColor' : 'none'} />
              <span>Guardados{saved.length ? ' (' + saved.length + ')' : ''}</span>
            </button>
            <button aria-label="Menú" className="mobile icon" onClick={() => open('Menú')}>
              <Menu />
            </button>
          </div>
        </div>
      </header>
      <main>
        <section
          className="hero"
          aria-label="Portada de Chile"
          onTouchStart={(e) => {
            startX.current = e.touches[0].clientX
          }}
          onTouchEnd={(e) => {
            const dx = startX.current - e.changedTouches[0].clientX
            if (Math.abs(dx) > 75) shift(dx > 0 ? 1 : -1)
          }}
        >
          <img
            className={'scene ' + story.image}
            key={story.image}
            src={asset('/' + story.image + '.webp')}
            alt={story.credit || 'Fotografía referencial'}
          />
          <div className="shade" />
          <div className="wrap heroInner">
            <div className="mission">
              <span className="missionLabel">OBSERVATORIO DE MEDIOS · CHILE</span>
              <h1>Las 5 noticias clave de Chile</h1>
              <p>Qué pasó, quién lo cubrió y cuándo.</p>
              <div className="monitorStatus" role="status">
                <span className={isArchive ? 'archiveBadge' : 'editionBadge'}>{isArchive ? 'Edición histórica' : story.automatic ? 'Edición directa' : 'Muestra verificada'} · corte {stamp(story.cut)}</span>
                <span>{monitorText}{latestCheck && !window.radarArchive ? ' · Última consulta: ' + stamp(latestCheck) : ''}</span>
              </div>
              <small className="missionCaveat">La muestra no representa toda la prensa.</small>
            </div>
            <div className="lead">
              <div key={story.id} className="intro">
                <div className="eyebrow">
                  <span className="topic">
                    <i />
                    {story.category}
                  </span>
                  <span className="location">
                    <MapPin size={16} />
                    {story.region}
                  </span>
                </div>
                <h2 className="storyTitle">{story.title}</h2>
                <p className="summary">{story.summary}</p>
                <div className="metadata">
                  <span>
                    <Clock3 />
                    {dateInsight.start
                      ? 'Inicio documentado · '+formatDay(dateInsight.start.day)
                      : dateInsight.first
                        ? (story.origin==='Kimün'?'Primer registro del archivo · ':'Primer registro de prensa · ')+formatDay(dateInsight.first.day)
                        : 'Inicio por confirmar'}
                  </span>
                  <button onClick={() => open('Fuentes')}>
                    <Newspaper />
                    {plural(story.count, 'medio')}
                  </button>
                </div>
              </div>
              <div className="actions">
                <button className="mainAction" onClick={() => navigate(1)}>
                  <ChartNoAxesColumn size={21} strokeWidth={2.6} />
                  Ver cobertura
                  <ArrowDown size={17} />
                </button>
                <button className="sources" onClick={() => open('Fuentes')}>
                  <BookOpen size={19} />
                  Ver fuentes
                </button>
                <button
                  className={'round ' + (isSaved ? 'active' : '')}
                  aria-label={isSaved ? 'Quitar de guardados' : 'Guardar noticia'}
                  aria-pressed={isSaved}
                  onClick={() => toggle(story)}
                >
                  <Bookmark size={20} fill={isSaved ? 'currentColor' : 'none'} />
                </button>
                <button className="round" aria-label="Compartir" onClick={() => open('Compartir')}>
                  <Share2 size={19} />
                </button>
              </div>
            </div>
            <div className="rail">
              <div className="railTop">
                <div className="counter">
                  <b>{idx < 0 ? 'Archivo' : two(idx + 1)}</b>
                  <span className="track">
                    <i style={{ width: ((idx + 1) * 100) / cover.length + '%' }} />
                  </span>
                  {two(cover.length)}
                </div>
                <div className="railTools">
                  <button
                    className="credit"
                    onClick={() => {
                      open('Metodología')
                      setTimeout(() => dialog.current?.scrollTo(0, dialog.current.scrollHeight), 70)
                    }}
                  >
                    <Photo size={14} />
                    <span className="wideCredit">Foto referencial · {story.credit?.split(' · ')[0]}</span>
                    <span className="shortCredit">Foto referencial</span>
                  </button>
                  <button
                    className="quiet icon"
                    aria-label={paused ? 'Reproducir' : 'Pausar'}
                    onClick={() => pause(!paused)}
                  >
                    {paused ? <Play size={17} /> : <Pause size={17} />}
                  </button>
                  <button className="round" aria-label="Anterior" onClick={() => shift(-1)}>
                    <ChevronLeft />
                  </button>
                  <button className="round" aria-label="Siguiente" onClick={() => shift(1)}>
                    <ChevronRight />
                  </button>
                </div>
              </div>
              <div
                className="thumbs"
                style={
                  {
                    '--pos': Math.min(Math.max(idx, 0), Math.max(0, cover.length - 2)),
                  } as React.CSSProperties
                }
              >
                {cover.map((s, i) => (
                  <button
                    key={s.id}
                    className={'thumbnail ' + (story.id === s.id ? 'selected' : '')}
                    aria-pressed={story.id === s.id}
                    onClick={() => choose(s)}
                  >
                    <img src={asset('/' + s.image + '.webp')} alt="" />
                    <span>{two(i + 1)} <small className="thumbScore">{s.score}/100</small></span>
                    <strong>{s.short}</strong>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
        <section className="dashboard wrap" id="cobertura" ref={dash}>
          <Dashboard
            key={story.id + section}
            {...{ story, data, section, changeTab, choose }}
            method={() => open('Metodología')}
            priority={() => open('Prioridad')}
            sources={() => open('Fuentes')}
          />
        </section>
      </main>
      <footer className="wrap">
        <button onClick={() => navigate(0)}>RadarChile ↑</button>
        <a href="/ranking" className="link">Ranking completo ↗</a>
        <a href="/observatorio" className="link">Observatorio de las 5 noticias ↗</a>
        <button onClick={() => open('Metodología')}>
          Metodología y datos <ArrowUpRight size={16} />
        </button>
      </footer>
      <dialog
        ref={dialog}
        aria-label={panel || ''}
        onCancel={() => setPanel(null)}
        onClick={(e) => {
          if (e.target === dialog.current) setPanel(null)
        }}
      >
        <div className="dialogInner" key={panel}>
          <div className="dialogHead">
            <h2>{panel}</h2>
            <button className="round" aria-label="Cerrar" onClick={() => setPanel(null)}>
              <X size={19} />
            </button>
          </div>
          {panel === 'Menú' && <div className="menuList">{nav}</div>}
          {panel === 'Compartir' && (
            <>
              <h3>{story.title}</h3>
              {window.radarArchive && <p>Enlace a una de las fuentes del resumen</p>}
              <input value={link} readOnly onFocus={(e) => e.target.select()} />
              <button
                className="mainAction"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link)
                    copy(true)
                  } catch {
                    dialog.current?.querySelector('input')?.select()
                    copy(document.execCommand('copy'))
                  }
                }}
              >
                {copied ? (
                  <>
                    <Check />
                    Enlace copiado
                  </>
                ) : (
                  'Copiar enlace'
                )}
              </button>
            </>
          )}
          {(panel === 'Guardados' || panel === 'Buscar') && (
            <>
              {panel === 'Buscar' && (
                <input
                  type="search"
                  aria-label="Buscar noticias"
                  placeholder="Busca por tema, región o medio…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              )}
              {!results.length && (
                <p>
                  {panel === 'Buscar'
                    ? 'Sin resultados. Intenta con otro término.'
                    : 'Aún no tienes noticias guardadas en este dispositivo.'}
                </p>
              )}
              {results.map((s) => (
                <div key={s.id} className="result">
                  <button onClick={() => choose(s, 0)}>
                    <img src={asset('/' + s.image + '.webp')} alt="" />
                    <div>
                      <small>
                        {s.category} · {s.region}
                      </small>
                      <strong>{s.title}</strong>
                    </div>
                  </button>
                  {panel === 'Guardados' ? (
                    <button className="icon" aria-label="Quitar de guardados" onClick={() => toggle(s)}>
                      <X size={17} />
                    </button>
                  ) : (
                    <ArrowRight size={17} />
                  )}
                </div>
              ))}
            </>
          )}
          {panel === 'Fuentes' && (
            <>
              <h3>{story.title}</h3>
              <p>{story.summary}</p>
              <small>
                {story.origin} · Corte del {stamp(story.cut)} · {story.media.length} medios en la muestra
              </small>
              <h4>Respaldo del resumen</h4>
              {story.articles
                .filter((a) => story.evidence.includes(a.ref))
                .map((a) => (
                  <ArticleLink key={a.ref} a={a} />
                ))}
              <h4>Todas las publicaciones ({story.articles.length})</h4>
              {story.articles.map((a) => (
                <ArticleLink key={a.ref} a={a} />
              ))}
              <button className="link" onClick={() => open('Metodología')}>
                Procedencia y limitaciones <ArrowRight size={16} />
              </button>
            </>
          )}
          {panel === 'Prioridad' && (
            <>
              <h3>
                {story.short} · {story.score}/100
              </h3>
              <p>{story.reason}</p>
              {criteria.map((n, i) => (
                <div key={n} className="rating">
                  <span>
                    {n} ({(story.origin==='Kimün'?weights:[30,20,20,15,15])[i]} %)
                  </span>
                  <strong>{story.scores[i]} / {story.origin==='Kimün'?4:100}</strong>
                </div>
              ))}
              <button className="link" onClick={() => open('Metodología')}>
                Ver metodología <ArrowRight size={16} />
              </button>
            </>
          )}
          {panel === 'Metodología' && (
            <div className="prose">
              <h3>Qué medimos</h3>
              <p>
                El motor principal consulta canales directos de medios y organismos de Chile. El panel de
                fuentes registra disponibilidad e intervalos. Si no hay fichas directas publicadas se
                presenta una edición de archivo identificada. El archivo histórico recoge una selección a
                partir de {data.total.toLocaleString('es-CL')} registros de 20 medios recopilados por Kimün
                Noticias Chile del 19 al 21 de diciembre de 2026. Corte del archivo a las 12:47 h del día
                21, hora de Santiago. La selección reúne siete acontecimientos en Chile. No es un monitoreo
                en vivo.
              </p>
              <a
                className="link"
                href={
                  'https://github.com/lramirezq/kimun-noticias-chile/blob/' +
                  data.commit +
                  '/data/news.json'
                }
                target="_blank"
                rel="noreferrer"
              >
                Archivo de origen en GitHub <ExternalLink size={16} />
              </a>
              <h3>Cómo interpretarlo</h3>
              <p>
                Una publicación cuenta una vez por medio y enlace. También se eliminan títulos idénticos del
                mismo medio y día UTC. Las coincidencias se agrupan por tema, lugar y fecha. Un artículo
                puede reproducir información de otra fuente. Las fuentes oficiales se separan del conteo de
                medios.
              </p>
              <p>
                «Sin detección» significa que no identificamos una nota en esta selección. El canal puede
                ser parcial o tener interrupciones. No permite concluir que un medio omitió el hecho ni
                atribuirle motivos.
              </p>
              <p>
                La referencia es la primera marca de tiempo de cada grupo. Si falta la fecha, Kimün puede
                usar la hora de lectura. Las diferencias son aproximadas y no miden la demora real desde el
                suceso. La fecha en portada indica la última publicación incluida. Todas las horas se
                muestran en Santiago. Algunos enlaces pasan por Google Noticias.
              </p>
              <h3>Prioridad editorial</h3>
              <p>
                En directo se pondera gravedad (30 %), urgencia (20 %), impacto social (20 %), ambiental (15 %) y económico (15 %). Cada dimensión se expresa de 0 a 100. El archivo histórico usa su valoración original de 0 a 4. La popularidad no determina relevancia.
              </p>
              <p>
                La valoración puede revisarse. En el monitor se estima por categoría hasta la revisión
                editorial. Los resúmenes de portada se elaboraron a partir de los titulares y las bajadas
                enlazadas. El motor combina similitud textual y entidades para agrupar publicaciones. Las fichas automáticas son provisionales; verifica siempre los enlaces originales.
              </p>
              <h3>Imágenes</h3>
              <p>Fotografía de contexto. No documenta este acontecimiento ni indica su ubicación.</p>
              <a className="link" href={story.original} target="_blank" rel="noreferrer">
                {story.credit} ↗
              </a>
              <br />
              <a className="link" href={story.license} target="_blank" rel="noreferrer">
                Licencia · {story.license?.includes('unsplash') ? 'Unsplash' : 'CC0'} ↗
              </a>
              {' · '}
              <a className="link" href={story.attribution} target="_blank" rel="noreferrer">
                Créditos de distribución ↗
              </a>
            </div>
          )}
        </div>
      </dialog>
    </>
  )
}

const root = createRoot(document.getElementById('root')!)
readEdition()
    .then((data) => root.render(<App data={data} />))
    .catch(() =>
      root.render(
        <div className="wrap dashboard">
          <h2>No pudimos cargar la edición</h2>
          <button className="mainAction" onClick={() => location.reload()}>
            Reintentar
          </button>
        </div>,
      ),
    )

