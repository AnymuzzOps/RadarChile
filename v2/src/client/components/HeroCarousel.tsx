import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  EyeOff,
  MapPin,
  Newspaper,
  Pause,
  Play,
} from 'lucide-react';
import type { EventSummary } from '../../shared/types';
import { fmtInt, fmtPct, imageSrc, plural, relativeTime } from '../format';
import { CategoryChip } from './Common';

const SLIDE_MS = 9000;

function HeroMedia({ src, eager }: { src: string | null; eager: boolean }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const proxied = imageSrc(src);
  if (!proxied || failed) return <div className="hero__fallback" aria-hidden="true" />;
  return (
    <img
      src={proxied}
      alt=""
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

export default function HeroCarousel({ slides }: { slides: EventSummary[] }) {
  const count = slides.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [cycle, setCycle] = useState(0);
  const elapsedRef = useRef(0);
  const startRef = useRef(0);
  const touchX = useRef<number | null>(null);

  const safeIndex = count > 0 ? ((index % count) + count) % count : 0;

  const goTo = useCallback(
    (next: number) => {
      if (count === 0) return;
      elapsedRef.current = 0;
      startRef.current = performance.now();
      setIndex(((next % count) + count) % count);
      setCycle((c) => c + 1);
    },
    [count],
  );

  const next = useCallback(() => goTo(safeIndex + 1), [goTo, safeIndex]);
  const prev = useCallback(() => goTo(safeIndex - 1), [goTo, safeIndex]);

  // Avance automático: el reloj se basa en performance.now() para pausar y reanudar sin saltos.
  useEffect(() => {
    if (paused || count <= 1) return;
    startRef.current = performance.now() - elapsedRef.current;
    const id = window.setInterval(() => {
      const now = performance.now();
      elapsedRef.current = now - startRef.current;
      if (elapsedRef.current >= SLIDE_MS) {
        elapsedRef.current = 0;
        startRef.current = now;
        setIndex((i) => (i + 1) % count);
        setCycle((c) => c + 1);
      }
    }, 80);
    return () => window.clearInterval(id);
  }, [paused, count]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (event.key === 'ArrowLeft') prev();
      else if (event.key === 'ArrowRight') next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev]);

  if (count === 0) return null;

  return (
    <section
      className={`hero ${paused ? 'is-paused' : ''}`}
      style={{ '--hero-ms': `${SLIDE_MS}ms` } as CSSProperties}
      aria-roledescription="carrusel"
      aria-label="Las noticias más relevantes de Chile"
      onTouchStart={(event) => {
        touchX.current = event.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(event) => {
        if (touchX.current == null) return;
        const dx = (event.changedTouches[0]?.clientX ?? touchX.current) - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 48) {
          if (dx < 0) next();
          else prev();
        }
      }}
    >
      {slides.map((event, i) => {
        const active = i === safeIndex;
        return (
          <article
            key={event.id}
            className={`hero__slide ${active ? 'is-active' : ''}`}
            aria-hidden={!active}
            aria-label={`${i + 1} de ${count}`}
          >
            <div className="hero__media">
              <HeroMedia src={event.imageUrl} eager={i === 0} />
            </div>
            <div className="hero__scrim" />
            <div className="hero__grid-lines" />
            <div className="container container--wide hero__content">
              <div className="hero__copy">
                <div className="hero__chips">
                  <CategoryChip category={event.category} />
                  <span className="chip">
                    <MapPin size={11} /> {event.region}
                  </span>
                  {event.undercovered ? (
                    <span className="chip chip--danger">
                      <EyeOff size={11} /> Subcobertura
                    </span>
                  ) : (
                    <span className="chip chip--ok chip--dot">Score {Math.round(event.scores.score)}</span>
                  )}
                </div>
                <h2 className="hero__title">
                  <Link to={`/evento/${event.slug}`}>{event.title}</Link>
                </h2>
                <p className="hero__summary">{event.summary}</p>
                <div className="hero__meta">
                  <span className="hero__meta-item hero__coverage">
                    <span className="hero__coverage-bar">
                      <i style={{ width: `${Math.round(Math.max(0, Math.min(1, event.coverageRate)) * 100)}%` }} />
                    </span>
                    <span>
                      <b>{fmtPct(event.coverageRate)}</b> de cobertura · {event.mediaCount}/{event.auditedMedia} evaluados · {event.unknownMedia} pendientes de comprobar
                    </span>
                  </span>
                  <span className="hero__meta-item">
                    <Newspaper size={15} /> {fmtInt(event.articleCount)} {plural(event.articleCount, 'nota', 'notas')}
                  </span>
                  <span className="hero__meta-item">
                    <Clock size={15} /> Actualizado {relativeTime(event.lastArticleAt)}
                  </span>
                  {event.topSourceName && event.topArticleUrl ? (
                    <span className="hero__meta-item">
                      <span>
                        Fuente verificable:{' '}
                        <a
                          href={event.topArticleUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: 'var(--accent)', textDecoration: 'underline', textUnderlineOffset: 3 }}
                        >
                          {event.topSourceName}
                        </a>
                      </span>
                    </span>
                  ) : null}
                </div>
                <div className="hero__actions">
                  <Link className="btn btn--primary" to={`/evento/${event.slug}`}>
                    Ver cobertura completa <ArrowRight size={16} />
                  </Link>
                  <Link className="btn btn--ghost" to={`/cronologia?event=${encodeURIComponent(event.slug)}`}>
                    <Play size={15} /> Revivir la cronología
                  </Link>
                </div>
              </div>
            </div>
          </article>
        );
      })}

      <div className="hero__controls">
        <span className="hero__counter" aria-live="off">
          <b>{String(safeIndex + 1).padStart(2, '0')}</b> / {String(count).padStart(2, '0')}
        </span>
        <button
          type="button"
          className="icon-btn"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? 'Reanudar carrusel' : 'Pausar carrusel'}
          title={paused ? 'Reanudar' : 'Pausar'}
        >
          {paused ? <Play size={16} /> : <Pause size={16} />}
        </button>
        <button type="button" className="icon-btn" onClick={prev} aria-label="Noticia anterior" title="Anterior">
          <ChevronLeft size={18} />
        </button>
        <button type="button" className="icon-btn" onClick={next} aria-label="Siguiente noticia" title="Siguiente">
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="hero__side-wrap">
        <div className="container container--wide">
          <div className="hero__side" aria-label="Seleccionar noticia destacada">
            {slides.map((event, i) => {
              const active = i === safeIndex;
              return (
                <button
                  key={event.id}
                  type="button"
                  className={`hero__side-item ${active ? 'is-active' : ''}`}
                  onClick={() => goTo(i)}
                  aria-current={active ? 'true' : undefined}
                >
                  <span className="num">{String(i + 1).padStart(2, '0')}</span>
                  <span className="txt">{event.title}</span>
                  {active ? <span className="progress" key={`${safeIndex}-${cycle}`} /> : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="hero__scroll" aria-hidden="true">
        Desliza
      </div>
    </section>
  );
}
