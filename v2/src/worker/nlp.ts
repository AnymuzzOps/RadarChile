/**
 * Utilidades de texto y similitud para el pipeline de agrupación.
 * Todo es determinista y no requiere modelos externos.
 */

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  laquo: '«',
  raquo: '»',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  iexcl: '¡',
  iquest: '¿',
  ordf: 'ª',
  ordm: 'º',
  deg: '°',
  middot: '·',
  bull: '•',
  copy: '©',
  reg: '®',
  trade: '™',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  ntilde: 'ñ',
  Ntilde: 'Ñ',
  uuml: 'ü',
  Uuml: 'Ü',
  agrave: 'à',
  egrave: 'è',
  igrave: 'ì',
  ograve: 'ò',
  ugrave: 'ù',
  acirc: 'â',
  ecirc: 'ê',
  icirc: 'î',
  ocirc: 'ô',
  ucirc: 'û',
  ccedil: 'ç',
};

export function decodeEntities(input: string): string {
  if (!input) return '';
  return input.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);/g, (match, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      const code = Number.parseInt(body.slice(2), 16);
      return Number.isFinite(code) ? safeFromCodePoint(code) : match;
    }
    if (body.startsWith('#')) {
      const code = Number.parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? safeFromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[body] ?? NAMED_ENTITIES[body.toLowerCase()] ?? match;
  });
}

function safeFromCodePoint(code: number): string {
  try {
    return String.fromCodePoint(code);
  } catch {
    return '';
  }
}

/** Decodifica entidades y limpia HTML. Repite la decodificación para feeds que escapan dos veces. */
export function cleanText(input: unknown, maxLength = 4000): string {
  if (input == null) return '';
  let text = String(input);
  for (let i = 0; i < 3; i++) {
    const decoded = decodeEntities(text);
    if (decoded === text) break;
    text = decoded;
  }
  text = text
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6])>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  text = decodeEntities(text)
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Varios feeds (p. ej. Radio UChile, Mineduc) agregan una nota de sindicación al final.
  text = text
    .replace(
      /\s*(?:La entrada|The post)\b[\s\S]{3,260}?\b(?:se publicó primero|aparece primero|appeared first)\b[\s\S]{2,120}?\.?\s*$/i,
      '',
    )
    .trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text;
}

export function cleanTitle(input: unknown): string {
  let text = cleanText(input, 500);
  // Títulos que en realidad contienen un enlace HTML escapado.
  if (/<a\s/i.test(text)) {
    const anchor = text.match(/<a[^>]*>([\s\S]*?)<\/a>/i);
    if (anchor) text = cleanText(anchor[1], 500);
  }
  // Prefijos de formato que agregan algunos medios ("VIDEO | ...", "EXCLUSIVO | ...").
  text = text
    .replace(/^(?:VIDEO|EN VIVO|EXCLUSIVO|AUDIO|FOTOS|GALER[IÍ]A|ESPECIAL|REPORTAJE|OPINI[OÓ]N|COLUMNA|AN[AÁ]LISIS)\s*[|｜·]\s*/i, '')
    .trim();
  // Sufijos de marca al final del titular.
  text = text.replace(/\s+[-–—|·]\s+(Meganoticias(\.cl)?|BioBioChile(\.cl)?|Cooperativa\.cl|CNN Chile|Chilevisión( Noticias)?|TVN( Noticias)?|T13|Teletrece|Emol(\.com)?|La Tercera|El Mostrador|Diario Financiero|ADN Radio|Radio Universidad de Chile|El Ciudadano|Ex-Ante|Publimetro|CIPER Chile|The Clinic|Interferencia)\s*$/i, '').trim();
  return text;
}

/** Limpia URLs que algunos feeds entregan con HTML escapado o codificado. */
export function cleanUrl(input: unknown, base?: string): string | null {
  if (input == null) return null;
  let raw = String(input).trim();
  if (!raw) return null;
  if (/%3C|&lt;|%253C/i.test(raw)) {
    try {
      const decoded = decodeURIComponent(raw);
      const href = decoded.match(/href=["']([^"']+)["']/i)?.[1];
      if (href) raw = href;
    } catch {
      const decoded = decodeEntities(raw);
      const href = decoded.match(/href=["']([^"']+)["']/i)?.[1];
      if (href) raw = href;
    }
  }
  raw = decodeEntities(raw).trim();
  if (!raw || raw.startsWith('data:') || raw.startsWith('javascript:')) return null;
  try {
    const url = new URL(raw, base);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    url.hash = '';
    return url.toString();
  } catch {
    return null;
  }
}

export function canonicalizeUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hash = '';
    // Parámetros de campaña / seguimiento habituales.
    for (const key of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|mc_|ref|referrer|cmp|output|itok|c)$/i.test(key)) u.searchParams.delete(key);
    }
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
    if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, '');
    return u.toString();
  } catch {
    return url;
  }
}

export function extractImageFromHtml(input: unknown, base?: string): string | null {
  if (input == null) return null;
  let html = String(input);
  for (let i = 0; i < 2; i++) {
    const decoded = decodeEntities(html);
    if (decoded === html) break;
    html = decoded;
  }
  const tags = html.match(/<img\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const src =
      tag.match(/\bdata-src=["']([^"']+)["']/i)?.[1] ??
      tag.match(/\bsrc=["']([^"']+)["']/i)?.[1] ??
      tag.match(/\bdata-lazy-src=["']([^"']+)["']/i)?.[1];
    if (!src) continue;
    if (/^data:|sprite|logo|icon|avatar|pixel|1x1|blank\./i.test(src)) continue;
    const cleaned = cleanUrl(src, base);
    if (cleaned) return cleaned;
  }
  return null;
}

export function stripDiacritics(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function slugify(input: string, maxLength = 72): string {
  const base = stripDiacritics(input)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
  return base || 'evento';
}

/** Hash determinista de 64 bits (dos FNV-1a con semillas distintas), suficiente para IDs. */
export function hashId(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > max * 0.6 ? lastSpace : max).trimEnd()}…`;
}

export function formatNumberEs(n: number): string {
  return new Intl.NumberFormat('es-CL').format(n);
}

/** Fecha ISO en formato legible para resúmenes/titulares internos. */
export function isoNow(): string {
  return new Date().toISOString();
}

export function parseDateValue(value: unknown, assumeChile = true): string | null {
  if (value == null) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (typeof value === 'number') {
    const ms = value < 1e12 ? value * 1000 : value;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  let raw = String(value).trim();
  if (!raw) return null;
  raw = raw.replace(/\s+/g, ' ');
  // "2026-12-21T11:41:40" sin zona horaria: asumimos hora de Chile continental.
  const noTz = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(raw);
  if (noTz && assumeChile) {
    const month = Number(noTz[2]);
    const offset = month >= 4 && month <= 8 ? '-04:00' : '-03:00';
    raw = `${noTz[1]}-${noTz[2]}-${noTz[3]}T${noTz[4]}:${noTz[5]}:${noTz[6] ?? '00'}${offset}`;
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    raw = `${raw}T12:00:00-03:00`;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  // Descarta fechas absurdas (antes de 2000 o más de 2 días en el futuro).
  const year = parsed.getUTCFullYear();
  if (year < 2000 || parsed.getTime() > Date.now() + 2 * 24 * 3600 * 1000) return null;
  return parsed.toISOString();
}

export function dateFromUrl(url: string): string | null {
  // T13: ...-21-12-2026
  const t13 = /-(\d{2})-(\d{2})-(\d{4})(?:[/?#]|$)/.exec(url);
  if (t13) {
    const iso = `${t13[3]}-${t13[2]}-${t13[1]}T12:00:00-03:00`;
    const d = new Date(iso);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  // Emol / La Tercera / El Mostrador: /2026/12/21/
  const path = /\/(20\d{2})\/(\d{2})\/(\d{2})\//.exec(url);
  if (path) {
    const d = new Date(`${path[1]}-${path[2]}-${path[3]}T12:00:00-03:00`);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return null;
}
