import { asset, readEdition } from './assets'
import { StoryImage } from './story-image'
import { displayStoryPhoto } from '../shared/story-photos'
import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react'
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
import { HeroCoverage } from './hero-coverage'
import { coverageInsight,formatDay } from '../shared/coverage-insight'
import './style.css'
import { EditionPage } from './edition-page'
import { Ranking } from './ranking'
import { Observatory } from './observatory'
import { SourcesPage } from './sources-page'
import { AlertsPage } from './alerts-page'
import { coverageAlerts } from '../shared/media-audit'
import { publicSection, publicSections, type PublicSection } from './routes'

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
  const [loading,setLoading] = useState(false)
  const [error,setError] = useState(false)
  const inFlight = useRef(false)
  const refresh=useCallback(async()=>{
    if(inFlight.current)return
    inFlight.current=true;setLoading(true)
    try{update(await readEdition());setError(false)}
    catch{setError(true)}
    finally{inFlight.current=false;setLoading(false)}
  },[])
  useEffect(() => {
    if (window.radarArchive) return
    const timer = setInterval(() => {
      if (!document.hidden && !document.querySelector('dialog[open]')) void refresh()
    }, 180000)
    return () => clearInterval(timer)
  }, [refresh])
  const [route,setRoute]=useState<{section:PublicSection;href:string;scroll?:number}>(()=>({section:publicSection(location.pathname)??'portada',href:location.href}))
  const activePage=publicSections.find(p=>p.id===route.section)!
  const scrollPositions=useRef(new Map<string,number>())
  const cover = data.cover.map((id) => data.stories.find((s) => s.id === id)!)
  const [id, select] = useState(currentId() || cover[0].id)
  const story = data.stories.find((s) => s.id === id) || cover[0]
  const photo=displayStoryPhoto(story)
  const dateInsight=coverageInsight(story.id,story.articles,story.origin==='Kimün',story.eventStart)
  const idx = cover.indexOf(story)
  const isArchive = Boolean(window.radarArchive) || story.origin === 'Kimün' || Date.parse(story.updated)<Date.now()-7*86400000
  const checked = data.channels.map((c) => c.checked).filter((at): at is string => !!at && Number.isFinite(Date.parse(at))).sort()
  const latestCheck = checked.at(-1)
  const recentSources = data.channels.filter((c) => c.success && Date.parse(c.success) >= Date.now() - 3600000 && ['ok', 'unchanged'].includes(c.status)).length
  const monitorText = window.radarArchive ? 'Monitoreo en vivo no conectado' : data.monitorEnabled===false ? 'Esperando actualización automática' : !latestCheck ? 'Monitor sin consultas verificadas' : recentSources === 0 ? 'Sin fuentes consultadas con éxito en la última hora' : recentSources + '/' + data.channels.length + ' fuentes · última hora' + (data.lastIngestStatus==='parcial' ? ' · Ingesta parcial' : '')

  const [panel, setPanel] = useState<Panel | null>(null)
  const [query, setQuery] = useState('')
  const [saved, save] = useState<string[]>(stored)
  const [paused, pause] = useState(matchMedia('(prefers-reduced-motion: reduce)').matches || !!currentId())
  useEffect(() => {
    if (route.section==='portada' && !paused && idx < 0 && cover[0]) select(cover[0].id)
  }, [data])
  const [section, changeTab] = useState(1)
  const [inHero, setInHero] = useState(route.section==='portada')
  const [copied, copy] = useState(false)
  const startX = useRef(0),
    dialog = useRef<HTMLDialogElement>(null),
    dash = useRef<HTMLElement>(null)
  const link = window.radarArchive
    ? story.articles.find((a) => story.evidence.includes(a.ref))!.link
    : location.origin + '/?caso=' + encodeURIComponent(story.id)
  function closePanel(){
    setPanel(null)
    dialog.current?.close()
    document.body.style.overflow=''
  }
  function scrollTarget(target:Element|null){
    return target ? Math.max(0,target.getBoundingClientRect().top+window.scrollY-(document.querySelector('header')?.getBoundingClientRect().height??68)-12) : 0
  }
  function applyRoute(url:URL,restored?:number){
    const next=publicSection(url.pathname)
    if(!next)return
    closePanel()
    if(next==='portada'){
      const requested=url.searchParams.get('caso')
      select(requested&&data.stories.some(s=>s.id===requested)?requested:cover[0].id)
      pause(Boolean(requested)||matchMedia('(prefers-reduced-motion: reduce)').matches)
      changeTab(1)
    }
    setInHero(next==='portada'&&url.searchParams.get('vista')!=='cobertura')
    setRoute({section:next,href:url.href,scroll:restored})
  }
  function go(href:string){
    const url=new URL(href,location.href)
    if(url.origin!==location.origin||!publicSection(url.pathname)){location.assign(url.href);return}
    scrollPositions.current.set(location.href,window.scrollY)
    if(url.href!==location.href)history.pushState(null,'',url.href)
    applyRoute(url)
  }
  useEffect(()=>{
    const old=history.scrollRestoration
    history.scrollRestoration='manual'
    const remember=()=>scrollPositions.current.set(location.href,window.scrollY)
    const previous=()=>{const url=new URL(location.href);applyRoute(url,scrollPositions.current.get(url.href))}
    const internalLink=(event:MouseEvent)=>{
      if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||window.radarArchive)return
      const anchor=(event.target as Element|null)?.closest?.('a[href]') as HTMLAnchorElement|null
      if(!anchor||anchor.hasAttribute('download')||anchor.target&&anchor.target.toLowerCase()!=='_self')return
      const url=new URL(anchor.href)
      if(url.origin!==location.origin||!publicSection(url.pathname))return
      if(url.pathname===location.pathname&&url.search===location.search&&url.hash)return
      event.preventDefault();go(url.href)
    }
    document.addEventListener('click',internalLink)
    window.addEventListener('popstate',previous)
    window.addEventListener('scroll',remember,{passive:true})
    return()=>{document.removeEventListener('click',internalLink);window.removeEventListener('popstate',previous);window.removeEventListener('scroll',remember);history.scrollRestoration=old}
  })
  useLayoutEffect(()=>{
    const url=new URL(route.href)
    document.title=route.section==='portada'?activePage.title:activePage.title+' | RadarChile'
    let top=route.scroll
    if(top===undefined){
      if(route.section==='portada'&&url.searchParams.get('vista')==='cobertura')top=scrollTarget(dash.current)
      else if(url.hash){
        try{top=scrollTarget(document.getElementById(decodeURIComponent(url.hash.slice(1))))}catch{top=0}
      }else top=0
    }
    window.scrollTo({top,behavior:'instant'})
  },[route])
  function navigate(tab: number) {
    if (route.section!=='portada'){
      go('/?caso='+encodeURIComponent(story.id)+(tab?'&vista=cobertura':''))
      return
    }
    if (tab) changeTab(tab)
    closePanel()
    requestAnimationFrame(() =>
      window.scrollTo({
        top: tab ? scrollTarget(dash.current) : 0,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      }),
    )
  }
  function choose(s: Story, tab?: number) {
    if(route.section!=='portada'){
      go('/?caso='+encodeURIComponent(s.id)+(tab?'&vista=cobertura':''))
      return
    }
    select(s.id)
    pause(true)
    if (!window.radarArchive) history.replaceState(history.state, '', '?caso=' + encodeURIComponent(s.id))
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
    const onScroll = () => setInHero(route.section==='portada'&&Boolean(dash.current&&window.scrollY < dash.current.offsetTop * 0.5))
    onScroll()
    window.addEventListener('scroll', onScroll,{passive:true})
    return () => window.removeEventListener('scroll', onScroll)
  }, [route.section])
  useEffect(() => {
    if (route.section!=='portada' || paused || panel || !inHero || idx < 0 || cover.length < 2) return
    const t = setInterval(() => {
      if (!document.hidden && window.scrollY < 80) select(cover[(idx + 1) % cover.length].id)
    }, 15000)
    return () => clearInterval(t)
  }, [paused, panel, inHero, idx, route.section, data])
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
      if (panel || route.section!=='portada' || !inHero || e.metaKey || e.ctrlKey || e.altKey) return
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
  const activeAlerts=coverageAlerts(data,'cover').alertCases
  const nav = publicSections.map(page=><a key={page.id} href={page.href} className={(route.section===page.id?'current':'')+(page.id==='alertas'?' navAlerts':'')} aria-current={route.section===page.id?'page':undefined} aria-label={page.label}>{page.label}{page.id==='alertas'&&activeAlerts>0&&<span className="navAlertsCount" aria-hidden="true">{activeAlerts}</span>}</a>)
  return (
    <>
      <header className="solid appHeader">
        <div className="wrap head">
          <a className="brand" href="/" aria-label="RadarChile, inicio">
            <img src={asset('/radar.svg')} width="39" alt="" />
            Radar<span>Chile</span>
          </a>
          <nav aria-label="Navegación principal">{nav}</nav>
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
      {route.section==='portada'?<main id="contenido">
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
          <StoryImage key={story.id} story={story} className="scene" eager/>
          <div className="shade" />
          <div className="wrap heroInner">
            <div className="mission">
              <span className="missionLabel">OBSERVATORIO DE MEDIOS · CHILE</span>
              <h1>Las 5 noticias clave de Chile</h1>
              <p>Qué pasó, quién lo cubrió y cuándo.</p>
              <div className="monitorStatus" role="status">
                <span className={isArchive ? 'archiveBadge' : 'editionBadge'}>{isArchive ? 'Edición histórica' : story.automatic ? 'Edición directa' : 'Muestra verificada'} · corte {stamp(story.cut)}</span>
                <span title={latestCheck?'Última consulta: '+stamp(latestCheck):undefined}>{monitorText}</span>
                <small className="missionCaveat">Muestra parcial de prensa.</small>
              </div>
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
              <HeroCoverage story={story} start={dateInsight.start?.day} onOpen={()=>navigate(1)}/>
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
                  {photo ? <a className="credit" href={photo.articleUrl} target="_blank" rel="noopener noreferrer" title={'Ver publicación original: '+photo.title}>
                    <Photo size={14}/><span className="wideCredit">Imagen de la publicación · {photo.source}</span><span className="shortCredit">Foto · {photo.source}</span>
                  </a> : <span className="credit"><Photo size={14}/><span>Sin foto verificada</span></span>}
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
                    aria-label={(i+1)+'. '+s.title+' · importancia '+s.score+' de 100'}
                    onClick={() => choose(s)}
                  >
                    <StoryImage story={s} className="storyThumbPhoto" />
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
      </main>:<EditionPage title={activePage.title} subtitle={activePage.subtitle} edition={data} error={error} loading={loading} refresh={()=>void refresh()}>
        {route.section==='ranking'&&<Ranking key={route.href} edition={data}/>}
        {route.section==='observatorio'&&<Observatory key={route.href} edition={data}/>}
        {route.section==='alertas'&&<AlertsPage key={route.href} edition={data}/>}
        {route.section==='fuentes'&&<SourcesPage edition={data}/>}
        {route.section==='metodologia'&&<div className="prose">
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
              <p>Se muestra una imagen publicada por un medio en una nota vinculada al acontecimiento. RadarChile conserva su enlace y atribución; la imagen no constituye por sí sola una verificación independiente del lugar o de la fecha.</p>
              <p>Si no hay una foto verificable del acontecimiento, no se muestran imágenes genéricas.</p><h3>Datos abiertos</h3><p>La edición pública incluye los acontecimientos, sus publicaciones originales y el estado de cada fuente.</p><a className="link" href="/api/edition" target="_blank" rel="noopener noreferrer">Consultar edición JSON <ExternalLink size={16}/></a><p>También están disponibles las rutas de datos técnicos y la documentación de la API.</p><a className="link" href="/datos">Datos y API <ArrowUpRight size={16}/></a>
            </div>}
      </EditionPage>}
      <footer className="wrap">
        <a href="/">RadarChile ↑</a>
        <a href="/ranking" className="link">Ranking completo ↗</a>
        <a href="/observatorio" className="link">Observatorio de las 5 noticias ↗</a>
        <a href="/fuentes" className="link">Estado de fuentes</a>
        <a href="/metodologia">
          Metodología y datos <ArrowUpRight size={16} />
        </a>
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
                    <StoryImage story={s} className="storyResultPhoto" />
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
              <p>Se muestra una imagen publicada por un medio en una nota vinculada al acontecimiento. RadarChile conserva su enlace y atribución; la imagen no constituye por sí sola una verificación independiente del lugar o de la fecha.</p>
              {photo ? <a className="link" href={photo.articleUrl} target="_blank" rel="noopener noreferrer">Publicación original · {photo.source} <ExternalLink size={16}/></a> : <p>Sin foto verificada. No se muestran fotos de archivo ni paisajes de referencia.</p>}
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

