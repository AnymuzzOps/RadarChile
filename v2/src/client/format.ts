const TZ = 'America/Santiago';

const compact = (text: string) =>
  text
    .replace(/\./g, '')
    .replace(/,/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const dateTimeFmt = new Intl.DateTimeFormat('es-CL', {
  timeZone: TZ,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const shortDateTimeFmt = new Intl.DateTimeFormat('es-CL', {
  timeZone: TZ,
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const timeFmt = new Intl.DateTimeFormat('es-CL', {
  timeZone: TZ,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const dayLongFmt = new Intl.DateTimeFormat('es-CL', {
  timeZone: TZ,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

const dayShortFmt = new Intl.DateTimeFormat('es-CL', {
  timeZone: TZ,
  day: 'numeric',
  month: 'short',
});

const intFmt = new Intl.NumberFormat('es-CL');

function toDate(value: string | number | Date | null | undefined): Date | null {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function fmtDate(value: string | number | Date | null | undefined): string {
  const date = toDate(value);
  return date ? compact(dateTimeFmt.format(date)) : '—';
}

export function fmtShortDate(value: string | number | Date | null | undefined): string {
  const date = toDate(value);
  return date ? compact(shortDateTimeFmt.format(date)) : '—';
}

export function fmtTime(value: string | number | Date | null | undefined): string {
  const date = toDate(value);
  return date ? timeFmt.format(date) : '—';
}

export function fmtDayLong(value: string | number | Date | null | undefined): string {
  const date = toDate(value);
  if (!date) return '—';
  const label = dayLongFmt.format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function fmtDayShort(value: string | number | Date | null | undefined): string {
  const date = toDate(value);
  return date ? compact(dayShortFmt.format(date)) : '—';
}

export function relativeTime(
  value: string | number | Date | null | undefined,
  nowMs: number = Date.now(),
): string {
  const date = toDate(value);
  if (!date) return '—';
  const diff = nowMs - date.getTime();
  if (diff < 0) {
    const ahead = Math.abs(diff);
    if (ahead < 60_000) return 'en instantes';
    if (ahead < 3_600_000) return `en ${Math.round(ahead / 60_000)} min`;
    if (ahead < 86_400_000) return `en ${Math.round(ahead / 3_600_000)} h`;
    return `en ${Math.round(ahead / 86_400_000)} d`;
  }
  if (diff < 60_000) return 'recién';
  if (diff < 3_600_000) return `hace ${Math.floor(diff / 60_000)} min`;
  if (diff < 86_400_000) return `hace ${Math.floor(diff / 3_600_000)} h`;
  if (diff < 7 * 86_400_000) return `hace ${Math.floor(diff / 86_400_000)} d`;
  return fmtDayShort(date);
}

/** Formatea una demora en minutos: "0 min", "45 min", "2 h 10 min", "1 d 4 h". */
export function fmtDelay(minutes: number | null | undefined): string {
  if (minutes == null || Number.isNaN(minutes)) return '—';
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  if (m < 1440) {
    const h = Math.floor(m / 60);
    const rest = m % 60;
    return rest === 0 ? `${h} h` : `${h} h ${String(rest).padStart(2, '0')} min`;
  }
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  return h === 0 ? `${d} d` : `${d} d ${h} h`;
}

/** Versión corta para celdas de la matriz: "0m", "45m", "3h", "2d". */
export function fmtDelayCompact(minutes: number | null | undefined): string {
  if (minutes == null || Number.isNaN(minutes)) return '';
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.floor(m / 60)}h`;
  return `${Math.floor(m / 1440)}d`;
}

export function fmtPct(rate: number | null | undefined, digits = 0): string {
  if (rate == null || Number.isNaN(rate)) return '—';
  return `${(rate * 100).toFixed(digits)}%`;
}

export function fmtInt(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return intFmt.format(Math.round(value));
}

export function fmtScore(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return String(Math.round(value));
}

export function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? singular : pluralForm;
}

/** Las imágenes pasan por el proxy del Worker para evitar hotlinking y saltar bloqueos de referer. */
export function imageSrc(url: string | null | undefined): string | null {
  if (!url) return null;
  return null; // No redistribuir imágenes de medios sin licencia.
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
