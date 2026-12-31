import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowUpRight, Clock, Database, Server, Terminal } from 'lucide-react';
import type { HealthResponse, StatsResponse } from '../../shared/types';
import { TYPE_COLORS, TYPE_LABELS } from '../../shared/sources';
import { useApi, useDocumentTitle } from '../api';
import { fmtInt, fmtPct, fmtShortDate, plural, relativeTime } from '../format';
import {
  CategoryChart,
  CoverageDistributionChart,
  DailyChart,
  TopSourcesChart,
} from '../components/Charts';
import { Loader, StateBox } from '../components/Common';

const TRIGGER_LABEL: Record<string, string> = {
  cron: 'Cron',
  manual: 'Manual',
  local: 'Local',
  script: 'Script',
};

export default function DataPage() {
  const { data, loading, error, reload } = useApi<StatsResponse>('/api/stats');
  const health = useApi<HealthResponse>('/api/health');
  useDocumentTitle('Datos y API');

  return (
    <main className="container container--wide page">
      <div className="page-head">
        <div>
          <span className="eyebrow">Datos y API</span>
          <h1>Datos abiertos para auditar la cobertura</h1>
          <p className="lede">
            Estadísticas agregadas, historial de ingestas y acceso directo a la API pública de Radar Chile. Todo lo que
            ves en el sitio proviene de estas mismas fuentes y puede consultarse sin autenticación.
          </p>
        </div>
      </div>

      {loading && !data ? (
        <Loader label="Cargando estadísticas del observatorio" />
      ) : error && !data ? (
        <StateBox title="No se pudieron cargar las estadísticas" message={error} onRetry={reload} />
      ) : data ? (
        <>
          <div className="stat-strip">
            <div className="stat-strip__item">
              <div className="stat-strip__label">
                <Database size={13} /> Acontecimientos
              </div>
              <div className="stat-strip__value">{fmtInt(data.stats.events)}</div>
              <div className="stat-strip__hint">Ventana de análisis de {data.stats.windowDays} días</div>
            </div>
            <div className="stat-strip__item">
              <div className="stat-strip__label">
                <Activity size={13} /> Artículos
              </div>
              <div className="stat-strip__value">{fmtInt(data.stats.articles)}</div>
              <div className="stat-strip__hint">{fmtInt(data.stats.articles24h)} en las últimas 24 h</div>
            </div>
            <div className="stat-strip__item">
              <div className="stat-strip__label">
                <Server size={13} /> Fuentes activas
              </div>
              <div className="stat-strip__value">
                {data.stats.sourcesOkLastCycle}
                <small>de {data.stats.sourcesTotal}</small>
              </div>
              <div className="stat-strip__hint">Con lectura exitosa en las últimas 2 horas</div>
            </div>
            <div className="stat-strip__item">
              <div className="stat-strip__label">
                <Clock size={13} /> Última ingesta
              </div>
              <div className="stat-strip__value" style={{ fontSize: 'clamp(1.5rem, 2.4vw, 2.1rem)' }}>
                {data.stats.lastIngestAt ? relativeTime(data.stats.lastIngestAt) : '—'}
              </div>
              <div className="stat-strip__hint">
                Estado: {data.stats.lastIngestStatus ?? 'sin registros'} · historial de {data.stats.historyDays} días
              </div>
            </div>
          </div>

          <section className="section section--tight">
            <div className="section-head">
              <div>
                <span className="eyebrow">Series y distribución</span>
                <h2>La agenda en números</h2>
              </div>
            </div>
            <div className="chart-grid" style={{ marginBottom: 22 }}>
              <div className="chart-panel">
                <div className="chart-panel__head">
                  <div>
                    <h3>Actividad diaria</h3>
                    <p>Notas publicadas y acontecimientos agrupados por día en los últimos {data.stats.historyDays} días.</p>
                  </div>
                </div>
                <DailyChart data={data.daily} />
              </div>
              <div className="chart-panel">
                <div className="chart-panel__head">
                  <div>
                    <h3>Distribución de cobertura</h3>
                    <p>Acontecimientos según el porcentaje de medios esperados que los cubrieron.</p>
                  </div>
                </div>
                <CoverageDistributionChart data={data.coverageDistribution} />
              </div>
            </div>
            <div className="chart-grid">
              <div className="chart-panel">
                <div className="chart-panel__head">
                  <div>
                    <h3>Fuentes con más notas</h3>
                    <p>Volumen de notas capturadas en la ventana de análisis. No implica mayor relevancia ni calidad.</p>
                  </div>
                  <div className="chart-legend">
                    {(['nacional', 'regional', 'oficial'] as const).map((type) => (
                      <span key={type}>
                        <i style={{ '--c': TYPE_COLORS[type] } as CSSProperties} /> {TYPE_LABELS[type]}es
                      </span>
                    ))}
                  </div>
                </div>
                <TopSourcesChart data={data.topSources} />
              </div>
              <div className="chart-panel">
                <div className="chart-panel__head">
                  <div>
                    <h3>Cobertura por categoría</h3>
                    <p>Porcentaje promedio de medios esperados que cubren cada tipo de hecho.</p>
                  </div>
                </div>
                <CategoryChart data={data.categoryCoverage} />
              </div>
            </div>
          </section>

          <section className="section">
            <div className="section-head">
              <div>
                <span className="eyebrow">Trazabilidad</span>
                <h2>Últimas corridas de ingesta</h2>
                <p className="sub">
                  Registro de cada ejecución de captura. En producción el cron se ejecuta cada 2 minutos y procesa las
                  fuentes en turnos rotativos.
                </p>
              </div>
              <Link className="link-arrow" to="/fuentes">
                Ver estado de fuentes <ArrowUpRight size={14} />
              </Link>
            </div>
            <div className="card-block" style={{ overflowX: 'auto' }}>
              {data.runs.length === 0 ? (
                <p className="muted">Todavía no hay corridas de ingesta registradas.</p>
              ) : (
                <table className="runs-table">
                  <thead>
                    <tr>
                      <th>Inicio</th>
                      <th>Disparo</th>
                      <th>Fuentes</th>
                      <th>Recibidos</th>
                      <th>Incluidos</th>
                      <th>Excluidos</th>
                      <th>Nuevos</th>
                      <th>Eventos</th>
                      <th>Duración</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.runs.map((run) => (
                      <tr key={run.id}>
                        <td className="num">{fmtShortDate(run.startedAt)}</td>
                        <td>
                          {TRIGGER_LABEL[run.trigger] ?? run.trigger}
                          {run.shardIndex != null && run.shardCount != null ? (
                            <span className="faint">
                              {' '}
                              · turno {run.shardIndex + 1}/{run.shardCount}
                            </span>
                          ) : null}
                        </td>
                        <td className="num">
                          {run.sourcesOk} OK{run.sourcesFailed > 0 ? ` · ${run.sourcesFailed} fallas` : ''}
                        </td>
                        <td className="num">{fmtInt(run.itemsFetched)}</td>
                        <td className="num">{fmtInt(run.itemsIncluded)}</td>
                        <td className="num">{fmtInt(run.itemsExcluded)}</td>
                        <td className="num">{fmtInt(run.itemsNew)}</td>
                        <td className="num">
                          +{run.eventsCreated} / ~{run.eventsUpdated}
                        </td>
                        <td className="num">{(run.durationMs / 1000).toFixed(1)} s</td>
                        <td>
                          <span
                            className="status-pill"
                            style={{
                              color: run.status === 'ok' ? 'var(--accent-2)' : 'var(--danger)',
                              border: '1px solid currentColor',
                              background: 'transparent',
                            }}
                          >
                            {run.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          <section className="section" id="api">
            <div className="section-head">
              <div>
                <span className="eyebrow">API pública</span>
                <h2>Endpoints JSON de solo lectura</h2>
                <p className="sub">
                  Sin claves ni registro. Las respuestas se cachean por 30 segundos con revalidación en segundo plano.
                  Uso responsable: sé prudente con la frecuencia de tus consultas.
                </p>
              </div>
            </div>
            <div className="data-grid">
              <div className="card-block">
                <table className="data-table" style={{ margin: 0 }}>
                  <thead>
                    <tr>
                      <th>Endpoint</th>
                      <th>Descripción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ['/api/overview', 'Portada completa: hero, ranking, subcobertura, stats y series.'],
                      ['/api/events', 'Listado filtrable: category, region, q, sort, window, undercovered, limit, offset.'],
                      ['/api/events/:id', 'Ficha del acontecimiento con notas, cobertura y series.'],
                      ['/api/timeline?event=slug', 'Cronología de publicaciones y incorporación de medios.'],
                      ['/api/observatory?limit=12', 'Matriz de acontecimientos por medios nacionales.'],
                      ['/api/sources', 'Catálogo de fuentes con estado y métricas.'],
                      ['/api/stats', 'Historial diario, distribución, rankings de fuentes y corridas.'],
                      ['/api/health', 'Estado del servicio y de la base de datos.'],
                    ].map(([path, description]) => (
                      <tr key={path}>
                        <td>
                          <a href={path} target="_blank" rel="noopener noreferrer">
                            <code>{path}</code>
                          </a>
                        </td>
                        <td>{description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="card-block">
                <div className="card-block__head">
                  <div>
                    <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Terminal size={17} /> Estado del servicio
                    </h3>
                    <p>Respuesta en vivo de /api/health.</p>
                  </div>
                  {health.data ? (
                    <span className={`status-pill status-pill--${health.data.ok ? 'operativa' : 'degradada'}`}>
                      {health.data.ok ? 'Operativo' : 'Con problemas'}
                    </span>
                  ) : null}
                </div>
                <pre className="formula-box" style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {health.data
                    ? JSON.stringify(health.data, null, 2)
                    : health.error
                      ? `Sin respuesta: ${health.error}`
                      : 'Consultando…'}
                </pre>
                <p className="muted" style={{ fontSize: '0.82rem', marginTop: 14 }}>
                  ¿Quieres entender cómo se calcula cada número? Revisa la{' '}
                  <Link to="/metodologia" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
                    metodología completa
                  </Link>{' '}
                  y las limitaciones del monitoreo.
                </p>
              </div>
            </div>
          </section>

          <p className="muted" style={{ fontSize: '0.8rem', marginTop: 26 }}>
            Cobertura media global: {fmtPct(data.stats.avgCoverageRate, 1)} sobre {data.stats.events}{' '}
            {plural(data.stats.events, 'acontecimiento', 'acontecimientos')} en {data.stats.regionsCovered}{' '}
            {plural(data.stats.regionsCovered, 'región', 'regiones')}.
          </p>
        </>
      ) : null}
    </main>
  );
}
