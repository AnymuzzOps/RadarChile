import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CircleCheck,
  EyeOff,
  MapPin,
  Pause,
  Play,
  Radio,
  SkipBack,
  ArrowUpRight,
} from 'lucide-react';
import type { EventsResponse, TimelineEntry, TimelineResponse } from '../../shared/types';
import { TYPE_COLORS } from '../../shared/sources';
import { useApi, useDocumentTitle } from '../api';
import { fmtDayLong, fmtDayShort, fmtDelay, fmtDelayCompact, fmtTime, plural } from '../format';
import { CategoryChip, Loader, StateBox } from '../components/Common';

const KIND_LABEL: Record<TimelineEntry['kind'], string> = {
  first_publication: 'Primera publicación',
  source_join: 'Se suma un medio',
  official_join: 'Se suma organismo oficial',
  article: 'Nueva nota',
};

const SPEEDS = [1, 2, 4, 8];
/** Duración en milisegundos reales de toda la cronología a velocidad ×1. */
const BASE_DURATION_MS = 26_000;

const TimelineStream = memo(function TimelineStream({
  entries,
  visibleCount,
}: {
  entries: TimelineEntry[];
  visibleCount: number;
}) {
  const visible = entries.slice(0, visibleCount);
  const groups: Array<{ day: string; items: TimelineEntry[] }> = [];
  for (const entry of visible) {
    const day = fmtDayLong(entry.publishedAt);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(entry);
    else groups.push({ day, items: [entry] });
  }
  return (
    <>
      {groups.map((group) => (
        <Fragment key={group.day}>
          <div className="tl-day">{group.day}</div>
          {group.items.map((entry) => (
            <div key={entry.id} className={`tl-entry tl-entry--${entry.kind}`}>
              <div className="tl-entry__time">{fmtTime(entry.publishedAt)}</div>
              <div className="tl-entry__rail">
                <span className="tl-node" />
              </div>
              <div className="tl-card">
                <div className="tl-card__head">
                  <span className={`tl-kind tl-kind--${entry.kind}`}>{KIND_LABEL[entry.kind]}</span>
                  <span
                    className="chip"
                    style={{ height: 22, color: TYPE_COLORS[entry.sourceType], borderColor: 'var(--line)' }}
                  >
                    {entry.sourceShortName}
                  </span>
                  <span className={`tl-delay ${entry.isFirstEver ? 'is-zero' : ''}`}>
                    {entry.isFirstEver
                      ? 'Inicio de la cobertura'
                      : entry.delayMinutes === 0
                        ? 'Mismo minuto'
                        : `+${fmtDelay(entry.delayMinutes)}`}
                  </span>
                </div>
                <a className="tl-card__title" href={entry.url} target="_blank" rel="noopener noreferrer">
                  {entry.title}
                </a>
              </div>
            </div>
          ))}
        </Fragment>
      ))}
    </>
  );
});

export default function TimelinePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selected = searchParams.get('event') ?? '';
  const { data: list } = useApi<EventsResponse>('/api/events?window=7&limit=100');
  const timelinePath = selected ? `/api/timeline?event=${encodeURIComponent(selected)}` : '/api/timeline';
  const { data, loading, error, reload } = useApi<TimelineResponse>(timelinePath);
  useDocumentTitle('Cronología interactiva');

  const entries = useMemo(() => data?.entries ?? [], [data]);
  const event = data?.event ?? null;
  const eventKey = event?.id ?? '';
  const firstMs = data?.firstPublicationAt ? new Date(data.firstPublicationAt).getTime() : 0;
  const lastMs = data?.lastPublicationAt ? new Date(data.lastPublicationAt).getTime() : firstMs;
  const span = Math.max(0, lastMs - firstMs);

  const [head, setHead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const headRef = useRef(0);
  const streamRef = useRef<HTMLDivElement>(null);
  const autoFollowRef = useRef(true);

  const seek = useCallback(
    (ms: number) => {
      const clamped = Math.min(lastMs, Math.max(firstMs, ms));
      headRef.current = clamped;
      setHead(clamped);
    },
    [firstMs, lastMs],
  );

  // Reinicia la reproducción cuando cambia el acontecimiento seleccionado.
  useEffect(() => {
    headRef.current = firstMs;
    setHead(firstMs);
    setPlaying(false);
    autoFollowRef.current = true;
    if (streamRef.current) streamRef.current.scrollTop = 0;
  }, [eventKey, firstMs]);

  // Reloj de reproducción: avanza el cabezal en tiempo real según la velocidad elegida.
  useEffect(() => {
    if (!playing || !eventKey || span <= 0) return;
    const duration = BASE_DURATION_MS / speed;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(250, now - last);
      last = now;
      const next = Math.min(lastMs, headRef.current + (dt * span) / duration);
      headRef.current = next;
      setHead(next);
      if (next >= lastMs) {
        setPlaying(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, span, firstMs, lastMs, eventKey]);

  const visibleCount = useMemo(() => {
    let count = 0;
    for (const entry of entries) {
      if (new Date(entry.publishedAt).getTime() <= head) count += 1;
      else break;
    }
    return count;
  }, [entries, head]);

  const sourceJoins = useMemo(() => {
    const seen = new Set<string>();
    const joins: TimelineEntry[] = [];
    for (const entry of entries) {
      if (seen.has(entry.sourceId)) continue;
      seen.add(entry.sourceId);
      joins.push(entry);
    }
    return joins;
  }, [entries]);

  const joined = useMemo(
    () => sourceJoins.filter((join) => new Date(join.publishedAt).getTime() <= head),
    [sourceJoins, head],
  );
  const lastJoinedId = joined.length > 0 ? joined[joined.length - 1].sourceId : null;

  // Auto-desplazamiento del hilo solo si la persona está siguiendo el final.
  useEffect(() => {
    if (!playing) return;
    const el = streamRef.current;
    if (!el || !autoFollowRef.current) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [visibleCount, playing]);

  const handleStreamScroll = () => {
    const el = streamRef.current;
    if (!el) return;
    autoFollowRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const restart = () => {
    setPlaying(false);
    autoFollowRef.current = true;
    seek(firstMs);
    if (streamRef.current) streamRef.current.scrollTop = 0;
  };

  const togglePlay = () => {
    if (entries.length === 0) return;
    if (playing) {
      setPlaying(false);
      return;
    }
    if (span <= 0) {
      seek(lastMs);
      return;
    }
    if (headRef.current >= lastMs - 50) {
      seek(firstMs);
      if (streamRef.current) streamRef.current.scrollTop = 0;
    }
    autoFollowRef.current = true;
    setPlaying(true);
  };

  const handleSeek = (ms: number) => {
    setPlaying(false);
    autoFollowRef.current = true;
    seek(ms);
    const el = streamRef.current;
    if (!el) return;
    if (ms <= firstMs + 500) el.scrollTop = 0;
    else if (ms >= lastMs - 500) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  const progressPct = span > 0 ? Math.min(100, Math.max(0, ((head - firstMs) / span) * 100)) : visibleCount >= entries.length ? 100 : 0;
  const finished = entries.length > 0 && visibleCount >= entries.length;
  const lastVisible = visibleCount > 0 ? entries[visibleCount - 1] : null;

  const onSelectEvent = (value: string) => {
    const params = new URLSearchParams(searchParams);
    if (value) params.set('event', value);
    else params.delete('event');
    setSearchParams(params);
  };

  return (
    <main className="container container--wide page">
      <div className="page-head">
        <div>
          <span className="eyebrow">Cronología interactiva</span>
          <h1>Revive cómo se descubrió y cómo creció la cobertura</h1>
          <p className="lede">
            Desde la primera publicación detectada hasta la última nota. La reproducción muestra cuándo se sumó cada
            medio, cuánto tardó y cómo se acumuló la cobertura a lo largo del tiempo.
          </p>
        </div>
      </div>

      {loading && !data ? (
        <Loader label="Reconstruyendo la cronología" />
      ) : error && !data ? (
        <StateBox title="No se pudo cargar la cronología" message={error} onRetry={reload} />
      ) : !event ? (
        <StateBox
          tone="info"
          title="No hay acontecimientos para mostrar"
          message="Cuando el observatorio registre cobertura en los últimos 7 días, la cronología aparecerá aquí."
        />
      ) : (
        <div className="tl-layout">
          <aside className="tl-side">
            <div className="tl-event">
              <label className="eyebrow eyebrow--plain" htmlFor="tl-event-select">
                Acontecimiento
              </label>
              <select
                id="tl-event-select"
                className="select"
                style={{ width: '100%', marginTop: 10 }}
                value={selected || event.slug}
                onChange={(changeEvent) => onSelectEvent(changeEvent.target.value)}
              >
                {(list?.events ?? []).map((item) => (
                  <option key={item.id} value={item.slug}>
                    {Math.round(item.scores.score)} · {item.title.slice(0, 72)}
                  </option>
                ))}
                {!(list?.events ?? []).some((item) => item.slug === event.slug) ? (
                  <option value={event.slug}>
                    {Math.round(event.scores.score)} · {event.title.slice(0, 72)}
                  </option>
                ) : null}
              </select>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 14 }}>
                <CategoryChip category={event.category} />
                <span className="chip">
                  <MapPin size={11} /> {event.region}
                </span>
                {event.undercovered ? (
                  <span className="chip chip--danger">
                    <EyeOff size={11} /> Subcobertura
                  </span>
                ) : null}
              </div>
              <h3>
                <Link to={`/evento/${event.slug}`}>{event.title}</Link>
              </h3>
              <div className="tl-sources" aria-label="Medios que cubren el acontecimiento">
                {sourceJoins.map((join) => {
                  const isJoined = new Date(join.publishedAt).getTime() <= head;
                  const isNew = isJoined && join.sourceId === lastJoinedId && playing;
                  return (
                    <span
                      key={join.sourceId}
                      className={`tl-source ${isJoined ? 'is-joined' : ''} ${isNew ? 'is-new' : ''} ${
                        join.sourceType === 'oficial' ? 'is-oficial' : ''
                      }`}
                      title={`${join.sourceName} · primera nota ${
                        join.delayMinutes === 0 ? 'en el minuto inicial' : `${fmtDelay(join.delayMinutes)} después`
                      }`}
                    >
                      <i style={{ background: TYPE_COLORS[join.sourceType] }} />
                      {join.sourceShortName}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="tl-player">
              <div className="tl-clock">
                <small>Hora de Santiago</small>
                {fmtTime(head || firstMs)}
              </div>
              <div className="tl-date">{fmtDayLong(head || firstMs)}</div>

              <div className="tl-progress">
                <input
                  type="range"
                  min={firstMs}
                  max={Math.max(lastMs, firstMs + 1)}
                  step={1000}
                  value={Math.min(lastMs, Math.max(firstMs, head || firstMs))}
                  onChange={(changeEvent) => handleSeek(Number(changeEvent.target.value))}
                  disabled={span <= 0}
                  aria-label="Posición en la cronología"
                  style={{ '--p': `${progressPct}%` } as CSSProperties}
                />
                <div className="tl-progress__labels">
                  <span>{fmtDayShort(firstMs)}</span>
                  <span>{fmtDayShort(lastMs)}</span>
                </div>
              </div>

              <div className="tl-controls">
                <button
                  type="button"
                  className="tl-play"
                  onClick={togglePlay}
                  aria-label={playing ? 'Pausar reproducción' : finished ? 'Volver a reproducir' : 'Reproducir cronología'}
                  title={playing ? 'Pausar' : finished ? 'Volver a reproducir' : 'Reproducir'}
                >
                  {playing ? <Pause size={20} /> : <Play size={20} />}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={restart}
                  aria-label="Volver al inicio de la cronología"
                  title="Volver al inicio"
                >
                  <SkipBack size={16} />
                </button>
                <div className="tl-speed" role="group" aria-label="Velocidad de reproducción">
                  {SPEEDS.map((value) => (
                    <button
                      key={value}
                      type="button"
                      className={speed === value ? 'is-active' : ''}
                      onClick={() => setSpeed(value)}
                      aria-pressed={speed === value}
                    >
                      ×{value}
                    </button>
                  ))}
                </div>
              </div>

              <div className="tl-event__stats">
                <div className="tl-mini">
                  <b>{visibleCount}</b>
                  <span>Notas</span>
                </div>
                <div className="tl-mini">
                  <b>{joined.length}</b>
                  <span>Medios</span>
                </div>
                <div className="tl-mini">
                  <b>{lastVisible ? (lastVisible.isFirstEver ? '0 min' : `+${fmtDelayCompact(lastVisible.delayMinutes)}`) : '—'}</b>
                  <span>Última nota</span>
                </div>
              </div>
            </div>

            <div className="tl-event" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <span className="mono faint">
                <Radio size={12} style={{ verticalAlign: '-1px', marginRight: 6 }} />
                {entries.length} {plural(entries.length, 'nota', 'notas')} · {sourceJoins.length}{' '}
                {plural(sourceJoins.length, 'fuente', 'fuentes')}
              </span>
              <Link className="link-arrow" to={`/evento/${event.slug}`}>
                Ver ficha <ArrowUpRight size={14} />
              </Link>
            </div>
          </aside>

          <section aria-label="Hilo cronológico de publicaciones">
            <div
              className="tl-stream tl-stream--scroll"
              ref={streamRef}
              onScroll={handleStreamScroll}
            >
              <TimelineStream entries={entries} visibleCount={visibleCount} />
            </div>
            <div className="tl-end">
              {finished ? (
                <>
                  <CircleCheck size={16} /> Fin de la cronología · {entries.length}{' '}
                  {plural(entries.length, 'nota', 'notas')} de {sourceJoins.length}{' '}
                  {plural(sourceJoins.length, 'fuente', 'fuentes')}
                </>
              ) : (
                <>
                  <span
                    className="live-dot"
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      background: playing ? 'var(--accent-2)' : 'var(--faint)',
                      boxShadow: playing ? '0 0 10px rgba(99, 214, 177, 0.8)' : 'none',
                    }}
                  />
                  {playing ? 'Reproduciendo' : 'En pausa'} · {visibleCount} de {entries.length} notas · pulsa play para{' '}
                  {head <= firstMs ? 'comenzar' : 'continuar'}
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
