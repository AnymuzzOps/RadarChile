import { useEffect, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Clock,
  ExternalLink,
  EyeOff,
  Gauge,
  Layers,
  MapPin,
  Newspaper,
  Radar,
  ShieldCheck,
} from 'lucide-react';
import type { OverviewResponse } from '../../shared/types';
import { useApi, useDocumentTitle } from '../api';
import { fmtInt, fmtPct, plural, relativeTime } from '../format';
import HeroCarousel from '../components/HeroCarousel';
import { CategoryChart, DailyChart } from '../components/Charts';
import {
  Loader,
  RankRow,
  Reveal,
  SafeImage,
  StateBox,
  TypeChip,
  UndercoveredCard,
} from '../components/Common';

function Mission({status}:{status:string}){return (
      <section className="mission container container--wide" aria-label="Objetivo de RadarChile">
        <span className="eyebrow">Observatorio independiente · Chile</span>
        <h1>¿Qué medios no registran cobertura de las noticias importantes?</h1>
        <p>RadarChile compara hechos de interés público con noticias verificables de medios nacionales, regionales y organismos oficiales. Sin detección no es ausencia de cobertura comprobada.</p>
        <div className="mission-status">{status}</div>
      </section>);}
export default function HomePage() {
  const { data, loading, error, reload } = useApi<OverviewResponse>('/api/overview');
  useDocumentTitle('');
  useEffect(()=>{const id=window.setInterval(reload, 120000); return ()=>window.clearInterval(id);},[reload]);

  const status = data?.stats.lastIngestAt ? `Última ingesta: ${new Date(data.stats.lastIngestAt).toLocaleString('es-CL',{timeZone:'America/Santiago'})} · ${data.stats.sourcesOkLastCycle}/${data.stats.sourcesTotal} fuentes con consulta reciente · Estado ${data.stats.lastIngestStatus??'desconocido'}` : error?'Monitor no disponible: no se ha podido comprobar el estado.':loading?'Consultando estado del monitor…':'Monitoreo aún sin ingestas. La base está esperando la primera actualización.';
  if (loading && !data) {
    return (
      <><Mission status={status} /><div className="container"><Loader label="Calibrando el radar" /></div></>
    );
  }

  if (error && !data) {
    return (
      <><Mission status={status} /><div className="container">
        <StateBox
          title="No se pudo cargar el observatorio"
          message={error}
          onRetry={reload}
        />
      </div></>
    );
  }

  if (!data) return null;

  const { stats, hero, ranking, undercovered, latestArticles, daily, categoryCoverage } = data;

  return (
    <>
      <Mission status={status} />
      <HeroCarousel slides={hero} />

      <div className="container container--wide">
        {/* Indicadores */}
        <section className="section section--tight" aria-label="Indicadores del observatorio">
          <Reveal>
            <div className="stat-strip">
              <div className="stat-strip__item">
                <div className="stat-strip__label">
                  <Radar size={13} /> Acontecimientos
                </div>
                <div className="stat-strip__value">{fmtInt(stats.events)}</div>
                <div className="stat-strip__hint">
                  {fmtInt(stats.events24h)} en las últimas 24 h · ventana de {stats.windowDays} días
                </div>
              </div>
              <div className="stat-strip__item">
                <div className="stat-strip__label">
                  <Newspaper size={13} /> Artículos analizados
                </div>
                <div className="stat-strip__value">{fmtInt(stats.articles)}</div>
                <div className="stat-strip__hint">{fmtInt(stats.articles24h)} publicados en las últimas 24 h</div>
              </div>
              <div className="stat-strip__item">
                <div className="stat-strip__label">
                  <Layers size={13} /> Fuentes monitoreadas
                </div>
                <div className="stat-strip__value">
                  {stats.sourcesTotal}
                  <small>{stats.sourcesOkLastCycle} activas</small>
                </div>
                <div className="stat-strip__hint">
                  {stats.mediaSources} medios de prensa y {stats.officialSources} organismos oficiales
                </div>
              </div>
              <div className="stat-strip__item">
                <div className="stat-strip__label">
                  <Gauge size={13} /> Cobertura detectada / universo configurado
                </div>
                <div className="stat-strip__value">{fmtPct(stats.avgCoverageRate)}</div>
                <div className="stat-strip__hint">
                  {stats.regionsCovered} {plural(stats.regionsCovered, 'región', 'regiones')} con hechos activos
                </div>
              </div>
            </div>
          </Reveal>
        </section>

        {/* Ranking */}
        <section className="section" id="ranking">
          <div className="section-head">
            <div>
              <span className="eyebrow">Ranking de relevancia</span>
              <h2>Lo que más importa, no lo más visto</h2>
              <p className="sub">
                Puntaje transparente por gravedad, urgencia e impacto social, ambiental y económico. La popularidad no
                entra en la fórmula.
              </p>
            </div>
            <Link className="link-arrow" to="/ranking">
              Ver ranking completo <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="rank-list">
            {ranking.slice(0, 6).map((event, i) => (
              <Reveal key={event.id} delay={i * 40}>
                <RankRow event={event} rank={i + 1} />
              </Reveal>
            ))}
          </div>
        </section>

        {/* Vacíos informativos */}
        {undercovered.length > 0 ? (
          <section className="section" id="subcobertura">
            <div className="section-head">
              <div>
                <span className="eyebrow">Vacíos informativos</span>
                <h2>Lo importante que casi nadie está cubriendo</h2>
                <p className="sub">
                  Acontecimientos con puntaje alto de relevancia pública y cobertura esperada baja. Mostramos qué medios
                  no tienen cobertura detectada, sin suponer intenciones.
                </p>
              </div>
              <Link className="link-arrow" to="/ranking?undercovered=1">
                Ver todos los vacíos <ArrowUpRight size={14} />
              </Link>
            </div>
            <div className="undercovered-grid">
              {undercovered.map((event, i) => (
                <Reveal key={event.id} delay={i * 60}>
                  <UndercoveredCard event={event} />
                </Reveal>
              ))}
            </div>
          </section>
        ) : null}

        {/* Gráficos */}
        <section className="section" id="agenda">
          <div className="section-head">
            <div>
              <span className="eyebrow">Radiografía de la agenda</span>
              <h2>Cómo se mueve la cobertura en el tiempo</h2>
              <p className="sub">
                Historial persistente de los últimos 14 días: acontecimientos detectados, notas publicadas y cobertura
                media según la categoría del hecho.
              </p>
            </div>
            <Link className="link-arrow" to="/datos">
              Ver todos los datos <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="chart-grid">
            <Reveal>
              <div className="chart-panel">
                <div className="chart-panel__head">
                  <div>
                    <h3>Ritmo de la agenda</h3>
                    <p>Notas publicadas y acontecimientos agrupados por día en los últimos 14 días.</p>
                  </div>
                  <div className="chart-legend">
                    <span>
                      <i style={{ '--c': '#ffb454' } as CSSProperties} /> Artículos
                    </span>
                    <span>
                      <i style={{ '--c': '#63d6b1' } as CSSProperties} /> Acontecimientos
                    </span>
                  </div>
                </div>
                <DailyChart data={daily} />
              </div>
            </Reveal>
            <Reveal delay={80}>
              <div className="chart-panel">
                <div className="chart-panel__head">
                  <div>
                    <h3>Cobertura por categoría</h3>
                    <p>Porcentaje promedio de medios esperados que cubren cada tipo de hecho.</p>
                  </div>
                </div>
                <CategoryChart data={categoryCoverage} />
              </div>
            </Reveal>
          </div>
        </section>

        {/* Últimas noticias */}
        <section className="section" id="ultimas">
          <div className="section-head">
            <div>
              <span className="eyebrow">Última hora</span>
              <h2>Recién publicado en los medios</h2>
              <p className="sub">
                Las notas más recientes capturadas por el observatorio. Cada tarjeta enlaza directamente a la nota
                original.
              </p>
            </div>
            <Link className="link-arrow" to="/cronologia">
              Ver cronología <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="news-grid">
            {latestArticles.map((article, i) => (
              <Reveal key={article.id} delay={(i % 3) * 60}>
                <a className="news-card" href={article.url} target="_blank" rel="noopener noreferrer">
                  <div className="news-card__media">
                    <SafeImage src={article.imageUrl} alt={article.title} />
                  </div>
                  <div className="news-card__body">
                    <div className="news-card__meta">
                      <span className="src">{article.sourceShortName}</span>
                      <span>·</span>
                      <span>
                        <Clock size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                        {relativeTime(article.publishedAt)}
                      </span>
                    </div>
                    <h3 className="news-card__title">{article.title}</h3>
                    <div className="news-card__foot">
                      <TypeChip type={article.sourceType} />
                      <span className="ext">
                        Leer nota <ExternalLink size={12} />
                      </span>
                    </div>
                  </div>
                </a>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Cómo funciona */}
        <section className="section" id="como-funciona">
          <div className="section-head">
            <div>
              <span className="eyebrow">Cómo leer el observatorio</span>
              <h2>Tres pasos para mirar la agenda con distancia</h2>
              <p className="sub">
                No rankeamos lo más clickeado ni lo que más titulares genera: medimos relevancia pública y cobertura
                verificable.
              </p>
            </div>
            <Link className="link-arrow" to="/metodologia">
              Leer la metodología <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="steps-grid">
            <div className="step-card">
              <div className="step-card__num">01 · CAPTURA</div>
              <h3>Recolección automática y trazable</h3>
              <p>
                Leemos RSS, sitemaps y portadas de medios nacionales, regionales y organismos oficiales. Cada nota
                conserva su enlace, fuente y hora de publicación.
              </p>
            </div>
            <div className="step-card">
              <div className="step-card__num">02 · AGRUPACIÓN</div>
              <h3>Un acontecimiento, muchas notas</h3>
              <p>
                Agrupamos notas que hablan del mismo hecho mediante similitud de texto y entidades, con ventanas de 5
                días y perfiles temáticos por ángulo.
              </p>
            </div>
            <div className="step-card">
              <div className="step-card__num">03 · COBERTURA</div>
              <h3>Quién cubre, quién llega tarde y quién no</h3>
              <p>
                Comparamos cada acontecimiento contra los medios esperados: nacionales y regionales de la región. Los
                organismos oficiales se informan por separado.
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 22 }}>
            <span className="chip">
              <ShieldCheck size={12} /> Sin opiniones propias
            </span>
            <span className="chip">
              <EyeOff size={12} /> «Sin cobertura detectada» ≠ inexistencia
            </span>
            <span className="chip">
              <MapPin size={12} /> Cobertura esperada nacional + regional
            </span>
          </div>
        </section>
      </div>
    </>
  );
}
