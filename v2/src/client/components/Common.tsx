import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Clock, EyeOff, Inbox, MapPin, Newspaper, Radar, RefreshCw, TriangleAlert } from 'lucide-react';
import type { Category, EventSummary, ScoreBreakdown, SourceType } from '../../shared/types';
import { CATEGORY_COLORS, CATEGORY_LABELS, TYPE_COLORS, TYPE_LABELS } from '../../shared/sources';
import { fmtInt, fmtPct, fmtScore, imageSrc, plural, relativeTime } from '../format';

// ───────────────────────────── Estados ─────────────────────────────

export function Loader({ label = 'Cargando' }: { label?: string }) {
  return (
    <div className="loader" role="status" aria-live="polite">
      <div className="loader__radar" />
      <span>{label}</span>
    </div>
  );
}

export function StateBox({
  title,
  message,
  onRetry,
  children,
  tone = 'error',
}: {
  title: string;
  message?: string | null;
  onRetry?: () => void;
  children?: ReactNode;
  tone?: 'error' | 'info';
}) {
  return (
    <div className={`state-box ${tone === 'error' ? 'state-box--error' : ''}`} role={tone === 'error' ? 'alert' : 'status'}>
      {tone === 'error' ? <TriangleAlert size={22} /> : <Inbox size={22} />}
      <strong>{title}</strong>
      {message ? <span>{message}</span> : null}
      {onRetry ? (
        <button type="button" className="btn btn--ghost btn--sm" onClick={onRetry}>
          <RefreshCw size={14} /> Reintentar
        </button>
      ) : null}
      {children}
    </div>
  );
}

// ───────────────────────────── Animación de entrada ─────────────────────────────

export function Reveal({
  children,
  delay = 0,
  className = '',
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -40px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`reveal ${visible ? 'is-visible' : ''} ${className}`.trim()}
      style={delay ? ({ transitionDelay: `${delay}ms` } as CSSProperties) : undefined}
    >
      {children}
    </div>
  );
}

// ───────────────────────────── Indicadores ─────────────────────────────

function scoreColor(value: number): string {
  if (value >= 65) return '#ffb454';
  if (value >= 45) return '#63d6b1';
  return '#8aa4ff';
}

export function ScoreRing({
  value,
  size = 62,
  stroke = 5,
  label,
}: {
  value: number;
  size?: number;
  stroke?: number;
  label?: string;
}) {
  const safe = Math.max(0, Math.min(100, value));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - safe / 100);
  const color = scoreColor(safe);
  const fontSize = Math.max(13, Math.round(size * 0.28));
  return (
    <div
      className="ring"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Puntaje de relevancia ${Math.round(safe)} de 100`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.2, 0.7, 0.2, 1)' }}
        />
      </svg>
      <div className="ring__value">
        <b style={{ color, fontSize }}>{fmtScore(safe)}</b>
        {label ? <span>{label}</span> : null}
      </div>
    </div>
  );
}

export function CoverageBar({
  rate,
  covering,
  expected,
  compact = false,
}: {
  rate: number;
  covering: number;
  expected: number;
  compact?: boolean;
}) {
  const pct = Math.round(Math.max(0, Math.min(1, rate)) * 100);
  const level = rate < 0.25 ? 'is-low' : rate < 0.5 ? 'is-mid' : '';
  return (
    <div className={`cov ${level}`}>
      {!compact ? (
        <div className="cov__head">
          <span>Cobertura comprobada</span>
          <span>
            <b>{fmtPct(rate)}</b> · {covering}/{expected} medios
          </span>
        </div>
      ) : null}
      <div
        className="cov__track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={`Cobertura ${pct}%`}
      >
        <div className="cov__fill" style={{ width: `${pct}%` }} />
      </div>
      {compact ? (
        <div className="cov__head">
          <span>{covering}/{expected} medios</span>
          <b>{fmtPct(rate)}</b>
        </div>
      ) : null}
    </div>
  );
}

export function CategoryChip({ category }: { category: Category }) {
  const color = CATEGORY_COLORS[category] ?? CATEGORY_COLORS.otros;
  return (
    <span className="chip chip--cat" style={{ '--cat': color } as CSSProperties}>
      {CATEGORY_LABELS[category] ?? category}
    </span>
  );
}

export function TypeChip({ type }: { type: SourceType }) {
  const color = TYPE_COLORS[type];
  return (
    <span
      className="chip"
      style={{ color, borderColor: `color-mix(in srgb, ${color} 35%, transparent)` }}
    >
      {TYPE_LABELS[type]}
    </span>
  );
}

const SCORE_DIMS: Array<{ key: keyof Omit<ScoreBreakdown, 'score'>; label: string; color: string }> = [
  { key: 'severity', label: 'Gravedad', color: '#ff6b4a' },
  { key: 'urgency', label: 'Urgencia', color: '#ffb454' },
  { key: 'social', label: 'Social', color: '#8aa4ff' },
  { key: 'environmental', label: 'Ambiental', color: '#63d6b1' },
  { key: 'economic', label: 'Económico', color: '#f5b955' },
];

export function ScoreDims({ scores }: { scores: ScoreBreakdown }) {
  return (
    <div className="dims">
      {SCORE_DIMS.map((dim) => {
        const value = Math.max(0, Math.min(100, Math.round(scores[dim.key])));
        return (
          <div className="dims__row" key={dim.key} title={`${dim.label}: ${value}/100`}>
            <span>{dim.label}</span>
            <div className="dims__bar">
              <i style={{ width: `${value}%`, '--dim-color': dim.color } as CSSProperties} />
            </div>
            <span>{value}</span>
          </div>
        );
      })}
    </div>
  );
}

// ───────────────────────────── Imágenes ─────────────────────────────

export function SafeImage({
  src,
  alt,
  className,
  eager = false,
  fallbackClassName = 'img-fallback',
}: {
  src: string | null | undefined;
  alt: string;
  className?: string;
  eager?: boolean;
  fallbackClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const proxied = imageSrc(src);
  if (!proxied || failed) {
    return (
      <div className={fallbackClassName} role="img" aria-label={alt}>
        <Radar size={30} aria-hidden="true" />
      </div>
    );
  }
  return (
    <img
      src={proxied}
      alt={alt}
      className={className}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

// ───────────────────────────── Tarjetas de acontecimiento ─────────────────────────────

export function EventCard({ event, rank }: { event: EventSummary; rank?: number }) {
  return (
    <article className="event-card">
      <div className="event-card__media">
        <SafeImage src={event.imageUrl} alt={event.title} />
        <div className="event-card__top">
          <CategoryChip category={event.category} />
          {event.undercovered ? (
            <span className="chip chip--danger">
              <EyeOff size={11} /> Subcobertura
            </span>
          ) : null}
        </div>
        {rank ? <span className="event-card__rank">{String(rank).padStart(2, '0')}</span> : null}
        <div className="event-card__ring">
          <ScoreRing value={event.scores.score} size={58} stroke={5} label="score" />
        </div>
      </div>
      <div className="event-card__body">
        <h3 className="event-card__title">
          <Link to={`/evento/${event.slug}`}>{event.title}</Link>
        </h3>
        <p className="event-card__summary">{event.summary}</p>
        <div className="event-card__meta">
          <span className="chip">
            <MapPin size={11} /> {event.region}
          </span>
          <span className="chip">
            <Newspaper size={11} /> {event.articleCount} {plural(event.articleCount, 'nota', 'notas')}
          </span>
        </div>
        <div className="event-card__foot">
          <CoverageBar compact rate={event.coverageRate} covering={event.mediaCount} expected={event.auditedMedia} />
        </div>
      </div>
    </article>
  );
}

export function UndercoveredCard({ event }: { event: EventSummary }) {
  const silent = Math.max(0, event.undetectedMedia);
  return (
    <article className="uc-card">
      <div className="uc-card__head">
        <CategoryChip category={event.category} />
        <span className="chip">
          <MapPin size={11} /> {event.region}
        </span>
      </div>
      <h3 className="uc-card__title">
        <Link to={`/evento/${event.slug}`}>{event.title}</Link>
      </h3>
      <p className="uc-card__summary">{event.summary}</p>
      <div className="uc-card__stats">
        <div className="uc-stat">
          <b>{fmtScore(event.scores.score)}/100</b>
          <span>Relevancia</span>
        </div>
        <div className="uc-stat">
          <b>
            {event.mediaCount}/{event.auditedMedia}
          </b>
          <span>Medios con cobertura / evaluados</span>
        </div>
        <div className="uc-stat">
          <b>{fmtPct(event.coverageRate)}</b>
          <span>Cobertura comprobada</span>
        </div>
        <div className="uc-stat">
          <b>{silent}</b>
          <span>Medios sin detección</span>
        </div>
      </div>
      {event.keywords.length > 0 ? (
        <div className="uc-card__silent" aria-label="Palabras clave">
          {event.keywords.slice(0, 5).map((keyword) => (
            <span className="silent-tag" key={keyword}>
              {keyword}
            </span>
          ))}
        </div>
      ) : null}
      <div className="uc-card__foot">
        <span className="mono faint">
          <Clock size={11} style={{ verticalAlign: '-1px', marginRight: 5 }} />
          {relativeTime(event.lastArticleAt)}
        </span>
        <Link className="link-arrow" to={`/evento/${event.slug}`}>
          Ver quién cubrió <ArrowUpRight size={14} />
        </Link>
      </div>
    </article>
  );
}

export function RankRow({ event, rank }: { event: EventSummary; rank: number }) {
  return (
    <article className={`rank-row ${event.undercovered ? 'is-undercovered' : ''}`}>
      <div className="rank-row__pos">{String(rank).padStart(2, '0')}</div>
      <div>
        <ScoreRing value={event.scores.score} size={62} stroke={5} label="score" />
      </div>
      <div className="rank-row__main">
        <div className="rank-row__chips">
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
        <h3 className="rank-row__title">
          <Link to={`/evento/${event.slug}`}>{event.title}</Link>
        </h3>
        <p className="rank-row__summary">{event.summary}</p>
        <div className="rank-row__meta">
          <span>
            <Newspaper size={13} /> {fmtInt(event.articleCount)} {plural(event.articleCount, 'nota', 'notas')}
          </span>
          <span>
            <Clock size={13} /> {relativeTime(event.lastArticleAt)}
          </span>
          {event.officialCount > 0 ? <span>{event.officialCount} {plural(event.officialCount, 'organismo oficial', 'organismos oficiales')}</span> : null}
        </div>
      </div>
      <div className="rank-row__side">
        <CoverageBar rate={event.coverageRate} covering={event.mediaCount} expected={event.auditedMedia} />
        <div className="rank-row__meta">
          <span>
            {event.topSourceName ? `Primera nota detectada: ${event.topSourceName}` : 'Sin fuente principal identificada'}
          </span>
        </div>
      </div>
      <div className="rank-row__side rank-row__side--dims">
        <ScoreDims scores={event.scores} />
      </div>
    </article>
  );
}
