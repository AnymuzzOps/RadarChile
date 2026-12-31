import { COVERAGE_LABELS } from '../../shared/coverage';
import { useMemo, useState, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, EyeOff, Gauge, LayoutGrid, Radio, Timer, Users } from 'lucide-react';
import type { EventSummary, ObservatoryCell, ObservatoryResponse } from '../../shared/types';
import { useApi, useDocumentTitle } from '../api';
import { fmtDelay, fmtDelayCompact, fmtInt, fmtPct, fmtShortDate } from '../format';
import { CategoryChip, Loader, Reveal, StateBox, UndercoveredCard } from '../components/Common';

interface TipState {
  x: number;
  y: number;
  event: EventSummary;
  source: ObservatoryResponse['sources'][number];
  cell: ObservatoryCell | null;
}

const LIMITS = [8, 12, 16, 20];

export default function ObservatoryPage() {
  const [limit, setLimit] = useState(12);
  const { data, loading, error, reload } = useApi<ObservatoryResponse>(`/api/observatory?limit=${limit}`);
  const [tip, setTip] = useState<TipState | null>(null);
  const navigate = useNavigate();
  useDocumentTitle('Observatorio de medios');

  const coveredBySource = useMemo(() => {
    const set = new Set<string>();
    if (!data) return set;
    for (const event of data.events) {
      const row = data.cells[event.id];
      if (!row) continue;
      for (const [sourceId, cell] of Object.entries(row)) {
        if (cell.count > 0) set.add(sourceId);
      }
    }
    return set;
  }, [data]);

  const showTip = (
    event: MouseEvent<HTMLTableCellElement>,
    item: EventSummary,
    source: ObservatoryResponse['sources'][number],
    cell: ObservatoryCell | null,
  ) => {
    const x = Math.max(12, Math.min(window.innerWidth - 320, event.clientX + 18));
    const y = Math.max(12, Math.min(window.innerHeight - 200, event.clientY + 18));
    setTip({ x, y, event: item, source, cell });
  };

  return (
    <main className="container container--wide page">
      <div className="page-head">
        <div>
          <span className="eyebrow">Observatorio de medios</span>
          <h1>Qué medios cubren cada acontecimiento y cuáles no</h1>
          <p className="lede">
            Una matriz de cobertura construida solo con notas verificables. Cada celda indica cuántas notas publicó un
            medio nacional sobre un acontecimiento y cuánto tardó desde la primera publicación detectada.
          </p>
        </div>
      </div>

      {loading && !data ? (
        <Loader label="Cruzando medios y acontecimientos" />
      ) : error && !data ? (
        <StateBox title="No se pudo cargar el observatorio" message={error} onRetry={reload} />
      ) : data ? (
        <>
          <div className="obs-summary">
            <div className="obs-stat">
              <div className="obs-stat__label">
                <LayoutGrid size={12} style={{ verticalAlign: '-1px', marginRight: 6 }} />
                Acontecimientos analizados
              </div>
              <div className="obs-stat__value">{fmtInt(data.summary.events)}</div>
              <div className="obs-stat__hint">Los de mayor relevancia en los últimos 7 días</div>
            </div>
            <div className="obs-stat">
              <div className="obs-stat__label">
                <Gauge size={12} style={{ verticalAlign: '-1px', marginRight: 6 }} />
                Cobertura media
              </div>
              <div className="obs-stat__value">{fmtPct(data.summary.avgCoverage, 1)}</div>
              <div className="obs-stat__hint">Medios esperados que publicaron al menos una nota</div>
            </div>
            <div className="obs-stat">
              <div className="obs-stat__label">
                <Users size={12} style={{ verticalAlign: '-1px', marginRight: 6 }} />
                Pares medio × hecho
              </div>
              <div className="obs-stat__value">{fmtInt(data.summary.coveredPairs)}</div>
              <div className="obs-stat__hint">
                {fmtInt(data.summary.silentPairs)} sin detección · {fmtInt(data.summary.unknownPairs)} sin comprobar
              </div>
            </div>
            <div className="obs-stat">
              <div className="obs-stat__label">
                <Timer size={12} style={{ verticalAlign: '-1px', marginRight: 6 }} />
                Fuente más rápida
              </div>
              <div className="obs-stat__value" style={{ fontSize: '1.55rem' }}>
                {data.summary.fastestSource ? data.summary.fastestSource.name : '—'}
              </div>
              <div className="obs-stat__hint">
                {data.summary.fastestSource
                  ? `Demora promedio de ${fmtDelay(data.summary.fastestSource.avgDelayMinutes)} (mín. 2 hechos cubiertos)`
                  : 'Sin datos suficientes para comparar'}
              </div>
            </div>
          </div>

          <div className="section-head" style={{ marginBottom: 18 }}>
            <div>
              <span className="eyebrow">Matriz de cobertura</span>
              <h2 style={{ fontSize: 'clamp(1.5rem, 2.4vw, 2rem)' }}>Medios nacionales frente a cada acontecimiento</h2>
              <p className="sub">
                Ordenada por puntaje de relevancia. Pasa el cursor sobre una celda para ver el detalle; haz clic para
                abrir la ficha completa con medios regionales y organismos oficiales.
              </p>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: 'var(--muted)', fontSize: '0.84rem' }}>
              Mostrar
              <select
                className="select"
                value={limit}
                onChange={(event) => setLimit(Number(event.target.value))}
                aria-label="Cantidad de acontecimientos en la matriz"
              >
                {LIMITS.map((value) => (
                  <option key={value} value={value}>
                    Top {value}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="matrix-wrap" style={{ opacity: loading ? 0.6 : 1, transition: 'opacity 0.2s ease' }}>
            <div className="matrix-scroll" onScroll={() => setTip(null)}>
              <table className="matrix">
                <thead>
                  <tr>
                    <th className="corner">
                      Acontecimiento · score · cobertura
                      <div style={{ marginTop: 6, color: 'var(--faint)', letterSpacing: '0.06em', fontWeight: 400 }}>
                        {data.events.length} hechos × {data.sources.length} medios nacionales
                      </div>
                    </th>
                    {data.sources.map((source) => (
                      <th
                        key={source.id}
                        className={`src-head ${coveredBySource.has(source.id) ? 'is-covered' : ''}`}
                        title={source.name}
                      >
                        <span>{source.shortName}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.events.map((event, index) => (
                    <tr key={event.id}>
                      <th scope="row">
                        <div className="mx-event">
                          <div className="mx-event__top">
                            <span className="mono faint">{String(index + 1).padStart(2, '0')}</span>
                            <CategoryChip category={event.category} />
                            {event.undercovered ? (
                              <span className="silent-pill">
                                <EyeOff size={10} /> Subcobertura
                              </span>
                            ) : null}
                          </div>
                          <Link className="mx-event__title" to={`/evento/${event.slug}`}>
                            {event.title}
                          </Link>
                          <div className="mx-event__meta">
                            Score {Math.round(event.scores.score)} · {event.mediaCount}/{event.auditedMedia} medios evaluados (
                            {fmtPct(event.coverageRate)}) · {event.region}
                          </div>
                        </div>
                      </th>
                      {data.sources.map((source) => {
                        const cell = data.cells[event.id]?.[source.id] ?? null;
                        const count = cell?.count ?? 0;
                        const status=data.states[event.id]?.[source.id]??'pending';
                        const level = count === 0 ? (status==='undetected'?'none':'unknown') : count >= 4 ? '4' : String(count);
                        return (
                          <td
                            key={source.id}
                            className={`mx-cell mx-cell--${level}`}
                            onMouseEnter={(event_) => showTip(event_, event, source, cell)}
                            onMouseMove={(event_) => showTip(event_, event, source, cell)}
                            onMouseLeave={() => setTip(null)}
                            onClick={() => navigate(`/evento/${event.slug}`)}
                            aria-label={`${source.name} en «${event.title}»: ${
                              count > 0 ? `${count} notas` : COVERAGE_LABELS[status]
                            }`}
                          >
                            <span className="mx-cell__inner">
                              {count > 0 ? count : status==='undetected'?'·':'?'}
                              {cell ? <span className="mx-cell__delay">{fmtDelayCompact(cell.delayMinutes)}</span> : null}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="matrix-legend">
              <span className="lg">
                <span className="sw mx-cell--none" style={{ border: '1px dashed rgba(255,255,255,0.16)' }}>
                  ·
                </span>
                Sin detección
              </span>
              <span className="lg"><span className="sw mx-cell--unknown">?</span> Sin comprobar</span>
              <span className="lg">
                <span className="sw mx-cell--1" style={{ background: 'rgba(255,180,84,0.18)', color: '#ffd699' }}>
                  1
                </span>
                1 nota
              </span>
              <span className="lg">
                <span className="sw mx-cell--2" style={{ background: 'rgba(255,180,84,0.36)', color: '#fff1dc' }}>
                  2
                </span>
                2 notas
              </span>
              <span className="lg">
                <span className="sw mx-cell--3" style={{ background: 'rgba(255,180,84,0.64)', color: '#1d1304' }}>
                  3
                </span>
                3 notas
              </span>
              <span className="lg">
                <span className="sw mx-cell--4" style={{ background: '#ffb454', color: '#1a1206' }}>
                  4+
                </span>
                4 o más notas
              </span>
              <span className="lg faint">
                <Radio size={13} /> El texto pequeño bajo el número indica la demora de la primera nota (m = minutos, h =
                horas, d = días).
              </span>
            </div>
          </div>

          <div className="steps-grid" style={{ marginTop: 26 }}>
            <div className="step-card">
              <div className="step-card__num">CÓMO LEER · FILAS</div>
              <h3>Un acontecimiento por fila</h3>
              <p>
                Cada fila agrupa notas de distintos medios que describen el mismo hecho. El score mide relevancia pública
                y no depende de la popularidad del medio.
              </p>
            </div>
            <div className="step-card">
              <div className="step-card__num">CÓMO LEER · COLUMNAS</div>
              <h3>Un medio nacional por columna</h3>
              <p>
                Solo se muestran medios nacionales monitoreados. La cobertura esperada de cada hecho suma además los
                medios regionales de su región, visibles en la ficha.
              </p>
            </div>
            <div className="step-card">
              <div className="step-card__num">CÓMO LEER · CELDAS</div>
              <h3>Notas publicadas y demora</h3>
              <p>
                Un punto indica sin detección tras una consulta reciente. Un signo de interrogación indica que falta comprobar el medio.
              </p>
            </div>
          </div>

          {data.undercovered.length > 0 ? (
            <section className="section" id="vacios">
              <div className="section-head">
                <div>
                  <span className="eyebrow">Vacíos informativos</span>
                  <h2>Hechos relevantes con cobertura esperada baja</h2>
                  <p className="sub">
                    Acontecimientos con score alto y cobertura por debajo de los umbrales definidos en la metodología.
                  </p>
                </div>
                <Link className="link-arrow" to="/ranking?undercovered=1">
                  Ver en el ranking <ArrowUpRight size={14} />
                </Link>
              </div>
              <div className="undercovered-grid">
                {data.undercovered.map((event, index) => (
                  <Reveal key={event.id} delay={index * 50}>
                    <UndercoveredCard event={event} />
                  </Reveal>
                ))}
              </div>
            </section>
          ) : null}
        </>
      ) : null}

      {tip ? (
        <div className="obs-tip" style={{ left: tip.x, top: tip.y }} role="tooltip">
          <b>{tip.source.shortName}</b>
          <div style={{ color: 'var(--muted)', fontSize: '0.76rem', marginBottom: 8 }}>{tip.source.name}</div>
          <div style={{ color: 'var(--text)', marginBottom: 10, lineHeight: 1.35 }}>{tip.event.title}</div>
          {tip.cell ? (
            <>
              <div className="row">
                <span>Estado</span>
                <span style={{ color: 'var(--accent-2)' }}>Cubierto</span>
              </div>
              <div className="row">
                <span>Notas publicadas</span>
                <span>{tip.cell.count}</span>
              </div>
              <div className="row">
                <span>Demora primera nota</span>
                <span>+{fmtDelay(tip.cell.delayMinutes)}</span>
              </div>
              <div className="row">
                <span>Primera nota</span>
                <span>{fmtShortDate(tip.cell.firstArticleAt)}</span>
              </div>
            </>
          ) : (
            <>
              <div className="row">
                <span>Estado</span>
                <span>{COVERAGE_LABELS[data?.states[tip.event.id]?.[tip.source.id]??'pending']}</span>
              </div>
              <div className="row">
                <span>Fuente monitoreada</span>
                <span>Sí</span>
              </div>
            </>
          )}
          <div style={{ marginTop: 10, fontSize: '0.7rem', color: 'var(--faint)' }}>Clic para abrir la ficha del hecho</div>
        </div>
      ) : null}
    </main>
  );
}
