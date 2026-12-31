import { useMemo, useState, type CSSProperties } from 'react';
import { ExternalLink, Rss, Search } from 'lucide-react';
import type { FeedKind, SourceStatus, SourcesResponse, SourceType } from '../../shared/types';
import { TYPE_COLORS, TYPE_LABELS } from '../../shared/sources';
import { useApi, useDocumentTitle } from '../api';
import { fmtInt, relativeTime } from '../format';
import { Loader, StateBox, TypeChip } from '../components/Common';

const STATUS_LABEL: Record<SourceStatus['statusLabel'], string> = {
  operativa: 'Operativa',
  degradada: 'Degradada',
  sin_datos: 'Sin datos',
  inactiva: 'Inactiva',
};

const KIND_LABEL: Record<FeedKind, string> = {
  rss: 'RSS / Atom',
  sitemap_news: 'Sitemap de noticias',
  html: 'Portada HTML',
};

const TYPE_ORDER: SourceType[] = ['nacional', 'regional', 'oficial'];

export default function SourcesPage() {
  const { data, loading, error, reload } = useApi<SourcesResponse>('/api/sources');
  const [type, setType] = useState<'all' | SourceType>('all');
  const [status, setStatus] = useState<'all' | SourceStatus['statusLabel']>('all');
  const [query, setQuery] = useState('');
  useDocumentTitle('Fuentes monitoreadas');

  const filtered = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();
    return data.sources
      .filter((source) => type === 'all' || source.type === type)
      .filter((source) => status === 'all' || source.statusLabel === status)
      .filter((source) => {
        if (!needle) return true;
        return `${source.name} ${source.shortName} ${source.region ?? ''} ${source.description}`
          .toLowerCase()
          .includes(needle);
      })
      .sort(
        (a, b) =>
          TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || a.name.localeCompare(b.name, 'es'),
      );
  }, [data, type, status, query]);

  return (
    <main className="container container--wide page">
      <div className="page-head">
        <div>
          <span className="eyebrow">Fuentes monitoreadas</span>
          <h1>El catálogo completo, con su estado de captura</h1>
          <p className="lede">
            Medios nacionales, regionales y organismos oficiales de Chile que Radar Chile revisa automáticamente. La
            cobertura esperada de cada acontecimiento se calcula solo con medios de prensa; los organismos oficiales se
            informan por separado.
          </p>
        </div>
      </div>

      {loading && !data ? (
        <Loader label="Revisando el estado de las fuentes" />
      ) : error && !data ? (
        <StateBox title="No se pudo cargar el catálogo de fuentes" message={error} onRetry={reload} />
      ) : data ? (
        <>
          <div className="obs-summary">
            <div className="obs-stat">
              <div className="obs-stat__label">Fuentes en el catálogo</div>
              <div className="obs-stat__value">{data.summary.total}</div>
              <div className="obs-stat__hint">
                {data.summary.byType.map((item) => `${item.total} ${TYPE_LABELS[item.type].toLowerCase()}${item.total === 1 ? '' : 'es'}`).join(' · ')}
              </div>
            </div>
            <div className="obs-stat">
              <div className="obs-stat__label">Operativas</div>
              <div className="obs-stat__value" style={{ color: 'var(--accent-2)' }}>
                {data.summary.operational}
              </div>
              <div className="obs-stat__hint">Con lectura exitosa en las últimas 24 horas</div>
            </div>
            <div className="obs-stat">
              <div className="obs-stat__label">Degradadas</div>
              <div className="obs-stat__value" style={{ color: data.summary.degraded > 0 ? 'var(--danger)' : undefined }}>
                {data.summary.degraded}
              </div>
              <div className="obs-stat__hint">La última lectura registró un error</div>
            </div>
            <div className="obs-stat">
              <div className="obs-stat__label">Sin datos o inactivas</div>
              <div className="obs-stat__value">{data.summary.noData}</div>
              <div className="obs-stat__hint">
                {data.summary.byKind.map((item) => `${item.total} vía ${KIND_LABEL[item.kind].split(' ')[0].toLowerCase()}`).join(' · ')}
              </div>
            </div>
          </div>

          <div className="filters">
            <div className="filters__row">
              <label className="search-box">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Buscar fuente por nombre, región o descripción…"
                  aria-label="Buscar fuentes"
                />
              </label>
              <select
                className="select"
                value={status}
                onChange={(event) => setStatus(event.target.value as 'all' | SourceStatus['statusLabel'])}
                aria-label="Filtrar por estado"
              >
                <option value="all">Todos los estados</option>
                <option value="operativa">Operativas</option>
                <option value="degradada">Degradadas</option>
                <option value="sin_datos">Sin datos</option>
                <option value="inactiva">Inactivas</option>
              </select>
            </div>
            <div className="chips-scroll" role="group" aria-label="Filtrar por tipo de fuente">
              <button
                type="button"
                className={`cat-pill ${type === 'all' ? 'is-active' : ''}`}
                onClick={() => setType('all')}
              >
                Todas ({data.summary.total})
              </button>
              {data.summary.byType.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  className={`cat-pill ${type === item.type ? 'is-active' : ''}`}
                  style={{ '--c': TYPE_COLORS[item.type] } as CSSProperties}
                  onClick={() => setType(item.type)}
                  aria-pressed={type === item.type}
                >
                  <i aria-hidden="true" />
                  {TYPE_LABELS[item.type]}es ({item.total})
                </button>
              ))}
            </div>
          </div>

          <div className="results-bar">
            <span>
              <b>{filtered.length}</b> {filtered.length === 1 ? 'fuente' : 'fuentes'} en pantalla
            </span>
            <span className="faint">Catálogo verificado · los estados se actualizan con cada ingesta</span>
          </div>

          {filtered.length === 0 ? (
            <StateBox
              tone="info"
              title="Ninguna fuente coincide con los filtros"
              message="Prueba con otro tipo, estado o término de búsqueda."
            />
          ) : (
            <div className="src-grid">
              {filtered.map((source) => (
                <article className="src-card" key={source.id}>
                  <div className="src-card__head">
                    <h3 className="src-card__name">
                      <a href={source.homepage} target="_blank" rel="noopener noreferrer">
                        {source.name} <ExternalLink size={12} style={{ verticalAlign: '-1px' }} />
                      </a>
                    </h3>
                    <span className={`status-pill status-pill--${source.statusLabel}`}>
                      {STATUS_LABEL[source.statusLabel]}
                    </span>
                  </div>
                  <div className="src-card__chips">
                    <TypeChip type={source.type} />
                    <span className="chip">{source.region ?? 'Cobertura nacional'}</span>
                    <span className="chip">
                      <Rss size={11} /> {KIND_LABEL[source.feedKind]}
                    </span>
                  </div>
                  <p className="src-card__desc">{source.description}</p>
                  <div className="src-card__stats">
                    <div>
                      <b>{fmtInt(source.storedArticles)}</b>
                      <span>Notas guardadas</span>
                    </div>
                    <div>
                      <b>{fmtInt(source.coveredEvents)}</b>
                      <span>Hechos cubiertos</span>
                    </div>
                    <div>
                      <b>{source.avgLatencyMs != null ? `${fmtInt(source.avgLatencyMs)} ms` : '—'}</b>
                      <span>Latencia media</span>
                    </div>
                  </div>
                  <div className="src-card__foot">
                    <span>
                      Última lectura:{' '}
                      {source.lastFetchAt ? relativeTime(source.lastFetchAt) : 'sin registro'}
                    </span>
                    <span className={source.lastError ? 'src-card__error' : ''}>
                      {source.lastError
                        ? `Error: ${source.lastError}`
                        : source.lastSuccessAt
                          ? `OK ${relativeTime(source.lastSuccessAt)}`
                          : 'Pendiente'}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      ) : null}
    </main>
  );
}
