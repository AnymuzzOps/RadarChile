import { CoverageInsight } from '../components/CoverageInsight';
import { CoverageByDate } from '../components/CoverageByDate';
import { COVERAGE_LABELS } from '../../shared/coverage';
import type { CSSProperties } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Clock,
  ExternalLink,
  EyeOff,
  MapPin,
  Newspaper,
  Radio,
  Timer,
} from 'lucide-react';
import type { ArticleItem, CoverageRow, EventDetail } from '../../shared/types';
import { CATEGORY_LABELS, TYPE_COLORS } from '../../shared/sources';
import { useApi, useDocumentTitle } from '../api';
import {
  fmtDate,
  fmtDelay,
  fmtScore,
  fmtShortDate,
  plural,
  relativeTime,
} from '../format';
import {
  CategoryChip,
  CoverageBar,
  Loader,
  SafeImage,
  ScoreDims,
  ScoreRing,
  StateBox,
  TypeChip,
} from '../components/Common';
import { CoverageDonut, CoverageSeriesChart, ScoreRadar } from '../components/Charts';

function coverageRow(row: CoverageRow) {
  return (
    <div className={`cov-row ${row.covered ? '' : row.status==='undetected' ? 'is-silent' : 'is-unknown'}`} key={row.sourceId}>
      <div className="cov-row__src">
        <i className="src-dot" style={{ background: TYPE_COLORS[row.type] }} />
        <b title={row.name}>{row.name}</b>
      </div>
      <div className="cov-row__article">
        {row.covered && row.topArticleUrl ? (
          <a href={row.topArticleUrl} target="_blank" rel="noopener noreferrer" title={row.topArticleTitle ?? ''}>
            {row.topArticleTitle}
          </a>
        ) : (
          <span className="silent-pill">
            <EyeOff size={11} /> {COVERAGE_LABELS[row.status]}
          </span>
        )}
      </div>
      <div className="cov-row__delay">{row.covered ? `+${fmtDelay(row.delayMinutes)}` : '—'}</div>
      <div className="cov-row__count">
        {row.covered ? `${row.articleCount} ${plural(row.articleCount, 'nota', 'notas')}` : ''}
      </div>
    </div>
  );
}

export default function EventPage() {
  const { slug = '' } = useParams();
  const { data, loading, error, reload } = useApi<EventDetail>(
    slug ? `/api/events/${encodeURIComponent(slug)}` : null,
  );
  useDocumentTitle(data ? data.title : 'Acontecimiento');

  if (loading && !data) {
    return (
      <div className="container page">
        <Loader label="Abriendo ficha del acontecimiento" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <main className="container page">
        <StateBox title="No se pudo abrir el acontecimiento" message={error} onRetry={reload}>
          <Link to="/ranking" className="btn btn--ghost btn--sm">
            <ArrowLeft size={14} /> Volver al ranking
          </Link>
        </StateBox>
      </main>
    );
  }

  if (!data) return null;

  const event = data;
  const cs = event.coverageSummary;
  const firstMs = new Date(event.firstSeenAt).getTime();
  const uniqueSources = new Set(event.articles.map((article) => article.sourceId)).size;

  const expectedRows = event.coverage
    .filter((row) => row.expected)
    .sort(
      (a, b) =>
        Number(b.covered) - Number(a.covered) ||
        (a.delayMinutes ?? Number.MAX_SAFE_INTEGER) - (b.delayMinutes ?? Number.MAX_SAFE_INTEGER) ||
        a.name.localeCompare(b.name),
    );
  const extraRows = event.coverage.filter((row) => !row.expected && row.covered);

  const summaryArticles = event.summaryArticleIds
    .map((id) => event.articles.find((article) => article.id === id))
    .filter((article): article is ArticleItem => Boolean(article));
  const fallbackArticles: ArticleItem[] = [];
  for (const article of event.articles) {
    if (fallbackArticles.length >= 3) break;
    if (!fallbackArticles.some((item) => item.sourceId === article.sourceId)) fallbackArticles.push(article);
  }
  const cited = summaryArticles.length > 0 ? summaryArticles : fallbackArticles;
  const citedUnique = cited.filter(
    (article, index, list) => list.findIndex((item) => item.sourceId === article.sourceId) === index,
  );

  const delayOf = (iso: string) => Math.max(0, Math.round((new Date(iso).getTime() - firstMs) / 60000));

  return (
    <article className="event-page">
      <header className="event-hero">
        <div className="event-hero__bg">
          <SafeImage src={event.imageUrl} alt="" />
        </div>
        <div className="container container--wide">
          <div className="event-hero__inner">
            <div>
              <nav className="event-hero__crumbs" aria-label="Migas de pan">
                <Link to="/">Inicio</Link>
                <span className="sep">/</span>
                <Link to={`/ranking?category=${event.category}`}>{CATEGORY_LABELS[event.category]}</Link>
                <span className="sep">/</span>
                <span>{event.region}</span>
              </nav>
              <div className="event-hero__chips">
                <CategoryChip category={event.category} />
                <span className="chip">
                  <MapPin size={11} /> {event.region}
                </span>
                {event.undercovered ? (
                  <span className="chip chip--danger">
                    <EyeOff size={11} /> Subcobertura
                  </span>
                ) : null}
                <span className="chip">
                  {event.summaryMethod === 'ia' ? 'Resumen con IA' : 'Resumen extractivo'}
                </span>
              </div>
              <h1>{event.title}</h1>
              <div className="event-hero__meta">
                <span>
                  <Clock size={14} /> Primera publicación: {fmtDate(event.firstSeenAt)}
                </span>
                <span>
                  <Newspaper size={14} /> {event.articleCount} {plural(event.articleCount, 'nota', 'notas')} ·{' '}
                  {uniqueSources} {plural(uniqueSources, 'fuente', 'fuentes')}
                </span>
                <span>
                  <Timer size={14} /> Última nota {relativeTime(event.lastArticleAt)}
                </span>
              </div>
            </div>
            <div className="event-hero__score">
              <span className="lbl">Puntaje de relevancia</span>
              <ScoreRing value={event.scores.score} size={112} stroke={7} label="de 100" />
              <span className="rank">
                {event.undercovered ? 'Cobertura esperada insuficiente' : 'Ordenado por relevancia pública'}
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="container container--wide">
        <div className="event-layout">
          <div className="event-main">
            <section className="summary-block" aria-label="Resumen del acontecimiento">
              <div className="summary-block__label">
                <span>Resumen con respaldo de fuentes</span>
                <span className="chip" style={{ height: 22 }}>
                  {event.summaryMethod === 'ia'
                    ? 'Síntesis con IA sobre notas citadas'
                    : 'Extracto de las notas más representativas'}
                </span>
              </div>
              <p className="summary-block__text">{event.summary}</p>
              {citedUnique.length > 0 ? (
                <div className="summary-block__sources">
                  <span>Fuentes de este resumen:</span>
                  {citedUnique.map((article) => (
                    <a
                      key={article.id}
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={article.title}
                    >
                      {article.sourceShortName} <ExternalLink size={11} />
                    </a>
                  ))}
                  <span className="faint" style={{ marginLeft: 'auto' }}>
                    Actualizado {relativeTime(event.lastArticleAt)}
                  </span>
                </div>
              ) : null}
            </section>

            <section className="card-block">
              <div className="card-block__head">
                <div>
                  <h2>Evolución de la cobertura</h2>
                  <p>
                    Compara publicaciones por fecha y medio; el acumulado está disponible abajo.
                  </p>
                </div>
                <div className="chart-legend">
                  <span>
                    <i style={{ '--c': '#f4f1ea' } as CSSProperties} /> Nacionales
                  </span>
                  <span>
                    <i style={{ '--c': '#63d6b1' } as CSSProperties} /> Regionales
                  </span>
                  <span>
                    <i style={{ '--c': '#f5b955' } as CSSProperties} /> Oficiales
                  </span>
                </div>
              </div>
              <CoverageInsight id={event.id} articles={event.articles.map(a=>({source:a.sourceName,date:a.publishedAt,link:a.url,official:a.sourceType==='oficial'}))} />
              <CoverageByDate id={event.id} priority={event.scores.score} articles={event.articles.map(a=>({source:a.sourceName,date:a.publishedAt,link:a.url,official:a.sourceType==='oficial'}))} />
              <details><summary>Ver evolución acumulada</summary><CoverageSeriesChart series={event.series} /></details>
            </section>

            <section className="card-block" id="cobertura">
              <div className="card-block__head">
                <div>
                  <h2>Quién cubrió y quién no</h2>
                  <p>
                    Universo esperado: {cs.nationalTotal} medios nacionales + {cs.regionalExpected} regionales de{' '}
                    {event.region}. Los organismos oficiales se informan por separado.
                  </p>
                </div>
                <div style={{ minWidth: 220, flex: '0 1 280px' }}>
                  <CoverageBar
                    rate={event.coverageRate}
                    covering={event.mediaCount}
                    expected={event.auditedMedia}
                  />
                </div>
              </div>

              <div className="cov-group-title">
                Medios esperados · {cs.covering} con cobertura · {cs.silent} sin detección · {cs.unknown} sin comprobar
              </div>
              <div className="cov-table">{expectedRows.map(coverageRow)}</div>

              {extraRows.length > 0 ? (
                <>
                  <div className="cov-group-title">Cobertura adicional · fuera del universo esperado</div>
                  <div className="cov-table">{extraRows.map(coverageRow)}</div>
                </>
              ) : null}

              <p className="muted" style={{ fontSize: '0.78rem', marginTop: 16, lineHeight: 1.6 }}>
                «Sin cobertura detectada» significa que no encontramos notas de ese medio en las fuentes monitoreadas
                en una consulta reciente. Los medios inaccesibles, pendientes o con consulta vencida quedan fuera del cálculo. No implica que el medio no haya informado por otros canales. La demora
                se mide respecto de la primera publicación detectada en todo el monitoreo.
              </p>
            </section>

            <section className="card-block">
              <div className="card-block__head">
                <div>
                  <h2>Cronología de publicaciones</h2>
                  <p>
                    Primera nota detectada: {fmtDate(cs.firstPublicationAt)}. Cada fila indica la demora respecto de ese
                    inicio.
                  </p>
                </div>
                <Link className="link-arrow" to={`/cronologia?event=${encodeURIComponent(event.slug)}`}>
                  Ver reproducción <ArrowUpRight size={14} />
                </Link>
              </div>
              <div className="join-list" style={{ maxHeight: 560, overflowY: 'auto', paddingRight: 6 }}>
                {event.articles.map((article) => (
                  <div className="join-row" key={article.id}>
                    <div className="join-row__time">{fmtShortDate(article.publishedAt)}</div>
                    <span className="join-row__dot" style={{ background: TYPE_COLORS[article.sourceType] }} />
                    <div className="join-row__title">
                      <a href={article.url} target="_blank" rel="noopener noreferrer">
                        {article.title}
                      </a>
                      <small>
                        {article.sourceShortName} ·{' '}
                        {delayOf(article.publishedAt) === 0 ? 'en el minuto inicial' : `+${fmtDelay(delayOf(article.publishedAt))}`}
                      </small>
                    </div>
                    <ExternalLink size={13} className="faint" aria-hidden="true" />
                  </div>
                ))}
              </div>
            </section>

            <section className="card-block" id="notas">
              <div className="card-block__head">
                <div>
                  <h2>Todas las notas del acontecimiento</h2>
                  <p>
                    {event.articleCount} {plural(event.articleCount, 'nota agrupada', 'notas agrupadas')} por similitud
                    temática y temporal. Cada una enlaza a su fuente original.
                  </p>
                </div>
              </div>
              <div className="article-list">
                {event.articles.map((article) => (
                  <div className="article-item" key={article.id}>
                    <a
                      className="article-item__thumb"
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      tabIndex={-1}
                      aria-hidden="true"
                    >
                      <SafeImage src={article.imageUrl} alt="" />
                    </a>
                    <div className="article-item__body">
                      <div className="article-item__meta">
                        <span className="src">{article.sourceName}</span>
                        <TypeChip type={article.sourceType} />
                        <span>{fmtShortDate(article.publishedAt)}</span>
                      </div>
                      <a
                        className="article-item__title"
                        href={article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {article.title}
                      </a>
                      {article.summary ? <p className="article-item__summary">{article.summary}</p> : null}
                      <a
                        className="article-item__ext"
                        href={article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Leer nota original <ExternalLink size={11} />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <aside className="event-aside">
            <div className="score-card">
              <div className="score-card__top">
                <div>
                  <h3>Puntaje de relevancia</h3>
                  <p>Escala 0–100 · recalculado en cada consulta</p>
                </div>
                <span className="mono" style={{ color: 'var(--accent)', fontSize: '0.8rem' }}>
                  {fmtScore(event.scores.score)}/100
                </span>
              </div>
              <ScoreRadar scores={event.scores} />
              <ScoreDims scores={event.scores} />
              <div className="score-formula">
                <div>
                  <b>score</b> = 0.30·gravedad + 0.20·urgencia + 0.20·social + 0.15·ambiental + 0.15·económico
                </div>
                <div style={{ marginTop: 6, color: 'var(--faint)' }}>
                  La popularidad no participa. La urgencia decae con el tiempo desde la última nota.
                </div>
              </div>
            </div>

            <div className="card-block">
              <div className="card-block__head" style={{ marginBottom: 12 }}>
                <div>
                  <h3 style={{ fontSize: '1.28rem' }}>Resumen de cobertura</h3>
                </div>
              </div>
              <CoverageDonut data={cs.articlesByType} />
              <div className="mini-stats">
                <div className="mini-stat">
                  <b>
                    {cs.covering}/{cs.expected}
                  </b>
                  <span>Medios esperados</span>
                </div>
                <div className="mini-stat">
                  <b>{cs.silent}</b>
                  <span>Sin detección</span>
                </div>
                <div className="mini-stat"><b>{cs.unknown}</b><span>Sin comprobar</span>
                </div>
                <div className="mini-stat">
                  <b>{cs.medianDelayMinutes != null ? `+${fmtDelay(cs.medianDelayMinutes)}` : '—'}</b>
                  <span>Demora mediana</span>
                </div>
                <div className="mini-stat">
                  <b>
                    {cs.officialCovering}/{cs.officialTotal}
                  </b>
                  <span>Organismos oficiales</span>
                </div>
                <div className="mini-stat">
                  <b>
                    {cs.nationalCovering}/{cs.nationalTotal}
                  </b>
                  <span>Medios nacionales</span>
                </div>
                <div className="mini-stat">
                  <b>
                    {cs.regionalCovering}/{cs.regionalExpected}
                  </b>
                  <span>Regionales de la región</span>
                </div>
              </div>
              <div
                style={{
                  marginTop: 14,
                  fontSize: '0.8rem',
                  color: 'var(--muted)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <span>
                  <Clock size={12} style={{ verticalAlign: '-1px', marginRight: 6 }} />
                  Primera nota: {fmtDate(cs.firstPublicationAt)}
                </span>
                <span>
                  <Timer size={12} style={{ verticalAlign: '-1px', marginRight: 6 }} />
                  Última nota: {fmtDate(cs.lastPublicationAt)}
                </span>
                {cs.regionalAdditionalCovering > 0 ? (
                  <span>
                    <Radio size={12} style={{ verticalAlign: '-1px', marginRight: 6 }} />+
                    {cs.regionalAdditionalCovering}{' '}
                    {plural(cs.regionalAdditionalCovering, 'medio regional', 'medios regionales')} de otras regiones
                  </span>
                ) : null}
              </div>
            </div>

            {event.keywords.length > 0 ? (
              <div className="card-block">
                <div className="card-block__head" style={{ marginBottom: 12 }}>
                  <div>
                    <h3 style={{ fontSize: '1.28rem' }}>Palabras clave</h3>
                  </div>
                </div>
                <div className="kw-list">
                  {event.keywords.map((keyword) => (
                    <span className="chip" key={keyword}>
                      {keyword}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {event.topArticleUrl ? (
              <a
                className="btn btn--ghost"
                href={event.topArticleUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ width: '100%' }}
              >
                Leer la primera nota en {event.topSourceName ?? 'la fuente'} <ExternalLink size={14} />
              </a>
            ) : null}
          </aside>
        </div>
      </div>
    </article>
  );
}
