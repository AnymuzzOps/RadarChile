import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, EyeOff, Search, X } from 'lucide-react';
import type { EventsResponse, EventSummary } from '../../shared/types';
import { CATEGORY_COLORS, CATEGORY_LABELS, REGIONS } from '../../shared/sources';
import { apiGet, useDocumentTitle } from '../api';
import { fmtInt, plural } from '../format';
import { Loader, RankRow, StateBox } from '../components/Common';

const PAGE_SIZE = 30;

const SORTS = [
  { value: 'relevance', label: 'Relevancia (score)' },
  { value: 'urgency', label: 'Urgencia' },
  { value: 'severity', label: 'Gravedad' },
  { value: 'recent', label: 'Más recientes' },
  { value: 'coverage', label: 'Menor cobertura' },
  { value: 'articles', label: 'Más cubiertos' },
];

const WINDOWS = [
  { value: '3', label: 'Últimos 3 días' },
  { value: '7', label: 'Últimos 7 días' },
  { value: '14', label: 'Últimos 14 días' },
  { value: '30', label: 'Últimos 30 días' },
];

const CATEGORIES = Object.keys(CATEGORY_LABELS) as Array<keyof typeof CATEGORY_LABELS>;

export default function RankingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [category, setCategory] = useState(() => searchParams.get('category') ?? '');
  const [region, setRegion] = useState(() => searchParams.get('region') ?? '');
  const [sort, setSort] = useState(() => searchParams.get('sort') ?? 'relevance');
  const [windowDays, setWindowDays] = useState(() => searchParams.get('window') ?? '7');
  const [onlyUnder, setOnlyUnder] = useState(() => {
    const flag = searchParams.get('undercovered');
    return flag === '1' || flag === 'true';
  });
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '');
  const [debouncedQ, setDebouncedQ] = useState(() => (searchParams.get('q') ?? '').trim());

  const [events, setEvents] = useState<EventSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const requestId = useRef(0);

  useDocumentTitle('Ranking de relevancia');

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQ(query.trim()), 280);
    return () => window.clearTimeout(id);
  }, [query]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (category) params.set('category', category);
    if (region) params.set('region', region);
    if (debouncedQ) params.set('q', debouncedQ);
    if (sort !== 'relevance') params.set('sort', sort);
    if (windowDays !== '7') params.set('window', windowDays);
    if (onlyUnder) params.set('undercovered', '1');
    return params.toString();
  }, [category, region, debouncedQ, sort, windowDays, onlyUnder]);

  useEffect(() => {
    setSearchParams(new URLSearchParams(queryString), { replace: true });
  }, [queryString, setSearchParams]);

  useEffect(() => {
    const id = ++requestId.current;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const prefix = queryString ? `${queryString}&` : '';
    apiGet<EventsResponse>(`/api/events?${prefix}limit=${PAGE_SIZE}&offset=0`, {
      signal: controller.signal,
      fresh: true,
    })
      .then((res) => {
        if (id !== requestId.current) return;
        setEvents(res.events);
        setTotal(res.total);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || id !== requestId.current) return;
        setError(err instanceof Error ? err.message : 'Error inesperado');
        setLoading(false);
      });
    return () => controller.abort();
  }, [queryString, nonce]);

  const loadMore = () => {
    if (loadingMore) return;
    setLoadingMore(true);
    const prefix = queryString ? `${queryString}&` : '';
    apiGet<EventsResponse>(`/api/events?${prefix}limit=${PAGE_SIZE}&offset=${events.length}`, { fresh: true })
      .then((res) => {
        setEvents((prev) => {
          const seen = new Set(prev.map((e) => e.id));
          return [...prev, ...res.events.filter((e) => !seen.has(e.id))];
        });
        setTotal(res.total);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Error inesperado'))
      .finally(() => setLoadingMore(false));
  };

  const hasFilters = Boolean(category || region || debouncedQ || onlyUnder || sort !== 'relevance' || windowDays !== '7');

  const clearFilters = () => {
    setCategory('');
    setRegion('');
    setQuery('');
    setDebouncedQ('');
    setSort('relevance');
    setWindowDays('7');
    setOnlyUnder(false);
  };

  const remaining = Math.max(0, total - events.length);

  return (
    <main className="container container--wide page">
      <div className="page-head">
        <div>
          <span className="eyebrow">Ranking</span>
          <h1>Acontecimientos ordenados por relevancia pública</h1>
          <p className="lede">
            El puntaje combina gravedad (30%), urgencia (20%), impacto social (20%), ambiental (15%) y económico (15%).
            No depende de clics, audiencia ni popularidad. La urgencia se recalcula en cada consulta según el tiempo
            transcurrido desde la última nota.
          </p>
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
              placeholder="Buscar por título, lugar o palabra clave…"
              aria-label="Buscar acontecimientos"
            />
          </label>
          <select
            className="select"
            value={region}
            onChange={(event) => setRegion(event.target.value)}
            aria-label="Filtrar por región"
          >
            <option value="">Todas las regiones</option>
            <option value="Nacional">Nacional (todo el país)</option>
            {REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={sort}
            onChange={(event) => setSort(event.target.value)}
            aria-label="Ordenar resultados"
          >
            {SORTS.map((option) => (
              <option key={option.value} value={option.value}>
                Orden: {option.label}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={windowDays}
            onChange={(event) => setWindowDays(event.target.value)}
            aria-label="Ventana de tiempo"
          >
            {WINDOWS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <label className="toggle">
            <input type="checkbox" checked={onlyUnder} onChange={(event) => setOnlyUnder(event.target.checked)} />
            <span className="toggle__dot" aria-hidden="true" />
            <EyeOff size={14} /> Solo subcobertura
          </label>
        </div>
        <div className="chips-scroll" role="group" aria-label="Filtrar por categoría">
          <button
            type="button"
            className={`cat-pill ${category === '' ? 'is-active' : ''}`}
            onClick={() => setCategory('')}
          >
            Todas
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`cat-pill ${category === cat ? 'is-active' : ''}`}
              style={{ '--c': CATEGORY_COLORS[cat] } as CSSProperties}
              onClick={() => setCategory(category === cat ? '' : cat)}
              aria-pressed={category === cat}
            >
              <i aria-hidden="true" />
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      <div className="results-bar">
        <span>
          {loading ? (
            'Buscando…'
          ) : (
            <>
              <b>{fmtInt(total)}</b> {plural(total, 'acontecimiento', 'acontecimientos')}
              {debouncedQ ? (
                <>
                  {' '}
                  para «<b>{debouncedQ}</b>»
                </>
              ) : null}
            </>
          )}
        </span>
        {hasFilters ? (
          <button type="button" className="btn btn--ghost btn--sm" onClick={clearFilters}>
            <X size={14} /> Limpiar filtros
          </button>
        ) : null}
      </div>

      {error && events.length === 0 ? (
        <StateBox title="No se pudo cargar el ranking" message={error} onRetry={() => setNonce((n) => n + 1)} />
      ) : loading && events.length === 0 ? (
        <Loader label="Ordenando acontecimientos" />
      ) : events.length === 0 ? (
        <StateBox
          tone="info"
          title="No hay acontecimientos con estos filtros"
          message="Prueba ampliando la ventana de tiempo, cambiando la categoría o limpiando los filtros."
        >
          {hasFilters ? (
            <button type="button" className="btn btn--ghost btn--sm" onClick={clearFilters}>
              <X size={14} /> Limpiar filtros
            </button>
          ) : null}
        </StateBox>
      ) : (
        <>
          <div className="rank-list" style={{ opacity: loading ? 0.55 : 1, transition: 'opacity 0.2s ease' }}>
            {events.map((event, index) => (
              <RankRow key={event.id} event={event} rank={index + 1} />
            ))}
          </div>
          {error ? (
            <p className="muted" style={{ marginTop: 16, fontSize: '0.85rem' }}>
              No se pudieron cargar más resultados: {error}
            </p>
          ) : null}
          {remaining > 0 ? (
            <div className="load-more">
              <button type="button" className="btn btn--ghost" onClick={loadMore} disabled={loadingMore}>
                <ChevronDown size={16} />
                {loadingMore ? 'Cargando…' : `Cargar más (${fmtInt(remaining)} restantes)`}
              </button>
            </div>
          ) : (
            <p className="muted" style={{ marginTop: 26, textAlign: 'center', fontSize: '0.84rem' }}>
              Mostrando los {fmtInt(events.length)} acontecimientos que cumplen los filtros.
            </p>
          )}
        </>
      )}
    </main>
  );
}
