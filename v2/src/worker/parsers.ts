import robotsParser from 'robots-parser';
import { XMLParser } from 'fast-xml-parser';
import type { FeedKind, SourceDefinition } from '../shared/types';
import { articlePhotoUrl } from '../shared/story-photos.ts';
import {
  canonicalizeUrl,
  cleanText,
  cleanTitle,
  cleanUrl,
  dateFromUrl,
  parseDateValue,
} from './nlp.ts';

export interface RawItem {
  sourceId: string;
  title: string;
  summary: string;
  url: string;
  canonicalUrl: string;
  imageUrl: string | null;
  publishedAt: string;
  author: string | null;
  categories: string[];
}

export const USER_AGENT = 'RadarChile/2.0 (observatorio de cobertura; lector de noticias)';
const BOT='RadarChile';
type Policy = ReturnType<typeof robotsParser>;
type Rule = {policy:Policy;expires:number};
const robots = new Map<string, Rule>();
const lastFetch = new Map<string,number>();
const blockedUntil = new Map<string,number>();
async function boundedText(res:Response, limit:number):Promise<string>{
  if(!res.body) return '';
  const reader=res.body.getReader(), decoder=new TextDecoder();
  let text='',size=0;
  while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;
    if(size>limit){await reader.cancel();throw Error('respuesta_demasiado_grande');}
    text+=decoder.decode(part.value,{stream:true});}
  return text+decoder.decode();
}
// Restrict redirects to the publisher's exact host or its www/apex alias.
const MAX_REDIRECTS = 4;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const BLOCK_STATUSES = new Set([401, 403, 407, 429, 451]);
function validHost(url: URL) {
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
  const host = url.hostname;
  return /^[a-z0-9.-]+$/i.test(host) && host.includes('.') &&
    !host.endsWith('.') && !/^\d+(?:\.\d+)+$/.test(host) &&
    !/^(localhost|.*\.localhost|.*\.local)$/i.test(host);
}
function publisherHost(url: URL) {
  return url.hostname.toLowerCase().replace(/^www\./, '');
}
async function redirectTarget(response: Response, current: URL, initial: URL, count: number): Promise<URL> {
  const location = response.headers.get('location');
  await response.body?.cancel();
  if (count >= MAX_REDIRECTS) throw Error('demasiadas_redirecciones');
  if (!location) throw Error('redireccion_sin_destino');
  const next = new URL(location, current);
  if (!validHost(next) || publisherHost(next) !== publisherHost(initial)) {
    throw Error('redireccion_no_permitida');
  }
  return next;
}
function rememberBlock(origin: string, response: Response) {
  if (!BLOCK_STATUSES.has(response.status)) return;
  const raw = response.headers.get('retry-after');
  const retry = raw ? (Number.isFinite(Number(raw)) ? Number(raw) * 1000 : Date.parse(raw) - Date.now()) : 0;
  blockedUntil.set(publisherHost(new URL(origin)), Date.now() + Math.max(6 * 3600000, retry || 0));
}
function checkBlocked(url: URL) {
  if ((blockedUntil.get(publisherHost(url)) ?? 0) > Date.now()) throw Error('pausa_por_estado_HTTP');
}
async function checkRobots(url: URL, timeoutMs: number): Promise<void> {
  if (!validHost(url)) throw Error('URL_no_permitida');
  checkBlocked(url);
  let rule = robots.get(url.origin);
  if (!rule || rule.expires < Date.now()) {
    const robotUrl = url.origin + '/robots.txt';
    const initial = new URL(robotUrl);
    let target = initial;
    const signal = AbortSignal.timeout(timeoutMs);
    let res: Response;
    for (let count = 0; ; count++) {
      checkBlocked(target);
      res = await fetch(target.href, { headers: { 'user-agent': USER_AGENT }, redirect: 'manual', signal });
      rememberBlock(target.origin, res);
      if (!REDIRECT_STATUSES.has(res.status)) break;
      target = await redirectTarget(res, target, initial, count);
    }
    if (!res.ok && res.status !== 404) {
      rememberBlock(url.origin, res);
      await res.body?.cancel();
      throw Error('robots_HTTP_' + res.status);
    }
    const text = res.status === 404 ? '' : await boundedText(res, 512000);
    if (res.status === 404) await res.body?.cancel();
    if (/<html/i.test(text)) throw Error('robots_ilegible');
    // The redirected robots file governs the origin whose robots.txt was requested.
    rule = { policy: robotsParser(robotUrl, text), expires: Date.now() + 6 * 3600000 };
    robots.set(url.origin, rule);
  }
  if (rule.policy.isAllowed(url.href, BOT) === false) throw Error('ruta_excluida_por_robots');
  const delay = (rule.policy.getCrawlDelay(BOT) ?? 0) * 1000;
  if (delay > 0 && Date.now() - (lastFetch.get(url.origin) ?? 0) < delay) throw Error('pausa_por_robots');
}
export async function fetchText(
  url: string,
  timeoutMs = 12000,
): Promise<{ ok: boolean; status: number; text: string; error: string | null; latencyMs: number }> {
  const started = Date.now();
  try {
    const initial = new URL(url);
    let target = initial;
    let response: Response;
    const deadline = Date.now() + timeoutMs * 2;
    for (let count = 0; ; count++) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw Error('timeout_redirecciones');
      // Never fetch a redirect target without checking that exact URL's robots policy.
      await checkRobots(target, Math.min(remaining, timeoutMs, 15000));
      lastFetch.set(target.origin, Date.now());
      const fetchBudget = deadline - Date.now();
      if (fetchBudget <= 0) throw Error('timeout_redirecciones');
      response = await fetch(target.href, {
        headers: { 'user-agent': USER_AGENT, accept: 'application/rss+xml, application/xml, text/xml, text/html, */*;q=0.8' },
        redirect: 'manual', signal: AbortSignal.timeout(Math.min(timeoutMs, fetchBudget)),
      });
      rememberBlock(target.origin, response);
      if (!REDIRECT_STATUSES.has(response.status)) break;
      target = await redirectTarget(response, target, initial, count);
    }
    if (!response.ok) {
      rememberBlock(initial.origin, response);
      await response.body?.cancel();
      return { ok: false, status: response.status, text: '', error: 'HTTP ' + response.status, latencyMs: Date.now() - started };
    }
    const text = await boundedText(response, 1500000);
    if (/<!ENTITY/i.test(text)) throw Error('entidad_no_admitida');
    return { ok: true, status: response.status, text, error: null, latencyMs: Date.now() - started };
  } catch (error) {
    return { ok: false, status: 0, text: '', error: error instanceof Error ? error.message : 'fetch_error', latencyMs: Date.now() - started };
  }
}

// ───────────────────────────── Helpers XML ─────────────────────────────

const rssParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  processEntities: false,
  htmlEntities: true,
  cdataPropName: '__cdata',
});

const sitemapParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  processEntities: false,
  htmlEntities: true,
  removeNSPrefix: true,
  cdataPropName: '__cdata',
});

function toArray<T>(value: T | T[] | undefined | null): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function asText(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    for (const entry of value) {
      const text = asText(entry);
      if (text) return text;
    }
    return '';
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (obj.__cdata != null) return asText(obj.__cdata);
    if (obj['#text'] != null) return asText(obj['#text']);
  }
  return '';
}

function attr(value: unknown, name: string): string {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const v = (value as Record<string, unknown>)[`@_${name}`];
    return typeof v === 'string' ? v : '';
  }
  return '';
}

function pickDate(value: unknown): string | null {
  for (const entry of toArray(value)) {
    const parsed = parseDateValue(asText(entry));
    if (parsed) return parsed;
  }
  return null;
}

function isImageUrl(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  if (/\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(url)) return true;
  return /image|foto|photo|media|cloudfront|cdn|img|upload/i.test(url) && !/\.(mp3|mp4|pdf|js|css)(\?|$)/i.test(url);
}

// ───────────────────────────── RSS / Atom ─────────────────────────────

function extractRssLink(item: Record<string, unknown>, base: string): string | null {
  const link = item.link;
  if (Array.isArray(link)) {
    const preferred =
      link.find((l) => attr(l, 'rel') === 'alternate' && attr(l, 'href')) ??
      link.find((l) => typeof l === 'string' && l.trim()) ??
      link.find((l) => attr(l, 'href'));
    if (preferred != null) {
      const candidate = typeof preferred === 'string' ? preferred : attr(preferred, 'href') || asText(preferred);
      const cleaned = cleanUrl(candidate, base);
      if (cleaned) return cleaned;
    }
  }
  if (typeof link === 'string' && link.trim()) {
    const cleaned = cleanUrl(link, base);
    if (cleaned) return cleaned;
  }
  if (link && typeof link === 'object') {
    const href = attr(link, 'href') || asText(link);
    const cleaned = cleanUrl(href, base);
    if (cleaned) return cleaned;
  }
  for (const key of ['guid', 'id', 'origLink', 'feedburner:origLink']) {
    const value = asText(item[key]);
    if (/^https?:\/\//i.test(value)) {
      const cleaned = cleanUrl(value, base);
      if (cleaned) return cleaned;
    }
  }
  return null;
}

function extractRssImage(item: Record<string, unknown>, base: string): string | null {
  const candidates: Array<{url:string;caption?:string}> = [];
  for(const enclosure of toArray(item.enclosure)){
    const url=attr(enclosure,'url'),type=attr(enclosure,'type');
    if(url&&(type.startsWith('image/')||isImageUrl(url)))candidates.push({url});
  }
  const mediaEntries=[...toArray(item['media:content']),...toArray(item['media:thumbnail'])];
  for(const group of toArray(item['media:group'])){
    if(group&&typeof group==='object'){
      const g=group as Record<string,unknown>;
      mediaEntries.push(...toArray(g['media:content']),...toArray(g['media:thumbnail']));
    }
  }
  for(const media of mediaEntries){
    const url=attr(media,'url');
    const caption=media&&typeof media==='object'?asText((media as Record<string,unknown>)['media:description'])||asText((media as Record<string,unknown>)['media:title']):'';
    if(url)candidates.push({url,caption});
  }
  for(const entry of toArray(item.image)){
    const url=attr(entry,'href')||attr(entry,'url')||asText(entry);
    if(url)candidates.push({url});
  }
  for(const candidate of candidates){
    const cleaned=articlePhotoUrl(cleanUrl(candidate.url,base),undefined,candidate.caption);
    if(cleaned&&isImageUrl(cleaned))return cleaned;
  }
  return null;
}

export function parseFeed(xml: string, source: SourceDefinition): RawItem[] {
  if (!xml || xml.length < 40) return [];
  let parsed: Record<string, unknown>;
  try {
    parsed = rssParser.parse(xml) as Record<string, unknown>;
  } catch {
    return [];
  }
  const rss = parsed.rss as Record<string, unknown> | undefined;
  const channel = rss?.channel as Record<string, unknown> | undefined;
  const feed = parsed.feed as Record<string, unknown> | undefined;
  const rdf = parsed['rdf:RDF'] as Record<string, unknown> | undefined;
  const rdfChannel = rdf?.channel as Record<string, unknown> | undefined;
  const rawItems = [
    ...toArray(channel?.item),
    ...toArray(feed?.entry),
    ...toArray(rdf?.item),
    ...toArray(rdfChannel?.item),
  ] as Array<Record<string, unknown>>;

  const base = source.homepage;
  const items: RawItem[] = [];
  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    const title = cleanTitle(asText(item.title));
    const url = extractRssLink(item, base);
    if (!title || title.length < 8 || !url) continue;

    const rawDescription = asText(item.description) || asText(item.summary);
    const rawContent = asText(item['content:encoded']) || asText(item.content);
    let summary = cleanText(rawDescription, 700);
    if (summary.length < 40) summary = cleanText(rawContent, 700);

    const publishedAt =
      pickDate(item.pubDate) ??
      pickDate(item.published) ??
      pickDate(item.updated) ??
      pickDate(item['dc:date']) ??
      pickDate(item.date) ??
      pickDate(item.created) ??
      dateFromUrl(url);
    if (!publishedAt) continue;

    const categories = [...toArray(item.category), ...toArray(item.subject)]
      .map((c) => cleanText(asText(c), 60))
      .filter(Boolean);
    const authorRaw = cleanText(
      asText(item.author) || asText(item['dc:creator']) || asText(item.creator) || asText(item['itunes:author']),
      80,
    );

    items.push({
      sourceId: source.id,
      title,
      summary,
      url,
      canonicalUrl: canonicalizeUrl(url),
      imageUrl: extractRssImage(item, url),
      publishedAt,
      author: authorRaw || null,
      categories,
    });
  }
  return items;
}

// ───────────────────────────── Sitemaps de noticias ─────────────────────────────

export function parseNewsSitemap(xml: string, source: SourceDefinition): RawItem[] {
  if (!xml || xml.length < 40) return [];
  let parsed: Record<string, unknown>;
  try {
    parsed = sitemapParser.parse(xml) as Record<string, unknown>;
  } catch {
    return [];
  }
  const urlset = (parsed.urlset ?? parsed) as Record<string, unknown>;
  const urls = toArray(urlset.url) as Array<Record<string, unknown>>;
  const items: RawItem[] = [];
  for (const entry of urls) {
    if (!entry || typeof entry !== 'object') continue;
    const loc = cleanUrl(asText(entry.loc), source.homepage);
    if (!loc) continue;
    const news = (entry.news ?? {}) as Record<string, unknown>;
    const image = entry.image as Record<string, unknown> | Array<Record<string, unknown>> | undefined;
    const imageEntries = toArray(image);
    const imageLoc =
      imageEntries.map((img) => articlePhotoUrl(cleanUrl(asText(img?.loc), loc), undefined, asText(img?.caption) || asText(img?.title))).find((u): u is string => Boolean(u)) ?? null;
    const title = cleanTitle(asText(news.title) || asText(entry.title) || asText(imageEntries[0]?.title));
    if (!title || title.length < 8) continue;
    const publishedAt =
      parseDateValue(asText(news.publication_date)) ??
      parseDateValue(asText(news.publicationDate)) ??
      parseDateValue(asText(entry.lastmod)) ??
      dateFromUrl(loc);
    if (!publishedAt) continue;
    const keywords = asText(news.keywords);
    items.push({
      sourceId: source.id,
      title,
      summary: '',
      url: loc,
      canonicalUrl: canonicalizeUrl(loc),
      imageUrl: imageLoc,
      publishedAt,
      author: null,
      categories: keywords ? keywords.split(',').map((k) => k.trim()).filter(Boolean).slice(0, 5) : [],
    });
  }
  return items;
}

// ───────────────────────────── HTML: descubrimiento e hidratación ─────────────────────────────

export function discoverArticleUrls(html: string, source: SourceDefinition): string[] {
  if (!html) return [];
  const include = source.includePattern ? new RegExp(source.includePattern) : null;
  const exclude = source.excludePattern ? new RegExp(source.excludePattern) : null;
  if (!include) return [];
  const found: string[] = [];
  const seen = new Set<string>();
  const anchorRegex = /<a\b[^>]*?\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorRegex.exec(html))) {
    const rawHref = match[1].replace(/&amp;/g, '&').trim();
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:') || rawHref.startsWith('mailto:')) continue;
    let absolute: string;
    try {
      absolute = new URL(rawHref, source.homepage).toString();
    } catch {
      continue;
    }
    absolute = absolute.split('#')[0];
    if (!include.test(absolute)) continue;
    if (exclude && exclude.test(absolute)) continue;
    const key = canonicalizeUrl(absolute);
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(absolute);
    if (found.length >= (source.maxItems ?? 15)) break;
  }
  return found;
}

interface HydratedMeta {
  title: string;
  summary: string;
  imageUrl: string | null;
  publishedAt: string | null;
  author: string | null;
  categories: string[];
  canonicalUrl: string | null;
}

function decodeHtmlAttr(value: string): string {
  return cleanText(value, 1000);
}

function parseMetaTags(html: string): Map<string, string> {
  const map = new Map<string, string>();
  const tagRegex = /<meta\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(html))) {
    const tag = match[0];
    const key =
      tag.match(/\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i)?.[1] ??
      tag.match(/\b(?:property|name|itemprop)\s*=\s*([^\s>]+)/i)?.[1];
    const content =
      tag.match(/\bcontent\s*=\s*"([^"]*)"/i)?.[1] ??
      tag.match(/\bcontent\s*=\s*'([^']*)'/i)?.[1] ??
      tag.match(/\bcontent\s*=\s*([^\s>]+)/i)?.[1];
    if (!key || content == null) continue;
    const normalizedKey = key.trim().toLowerCase();
    if (!map.has(normalizedKey)) map.set(normalizedKey, decodeHtmlAttr(content));
  }
  return map;
}

function flattenJsonLd(node: unknown, out: Array<Record<string, unknown>>, depth = 0): void {
  if (depth > 6 || node == null) return;
  if (Array.isArray(node)) {
    for (const entry of node) flattenJsonLd(entry, out, depth + 1);
    return;
  }
  if (typeof node !== 'object') return;
  const obj = node as Record<string, unknown>;
  if (obj['@graph']) flattenJsonLd(obj['@graph'], out, depth + 1);
  if (obj.mainEntity) flattenJsonLd(obj.mainEntity, out, depth + 1);
  if (obj['@type']) out.push(obj);
}

function typeMatches(value: unknown): boolean {
  const types = Array.isArray(value) ? value : [value];
  return types.some((t) => typeof t === 'string' && /(newsarticle|article|blogposting|liveblogposting|reportagenewsarticle|webpage)/i.test(t));
}

function jsonLdImage(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = jsonLdImage(entry);
      if (found) return found;
    }
    return null;
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return jsonLdImage(obj.url) ?? jsonLdImage(obj['@id']) ?? jsonLdImage(obj.contentUrl);
  }
  return null;
}

function jsonLdName(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value.map((v) => jsonLdName(v)).filter(Boolean).join(', ');
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return jsonLdName(obj.name) || jsonLdName(obj['@id']);
  }
  return '';
}

function extractJsonLd(html: string): Record<string, unknown> | null {
  const scriptRegex = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  const nodes: Array<Record<string, unknown>> = [];
  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(html))) {
    const raw = match[1].replace(/^\s*<!--/, '').replace(/-->\s*$/, '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
    if (!raw) continue;
    try {
      flattenJsonLd(JSON.parse(raw), nodes);
    } catch {
      // JSON-LD malformado: se ignora y se usan las metaetiquetas.
    }
  }
  if (nodes.length === 0) return null;
  const priority = ['newsarticle', 'reportagenewsarticle', 'liveblogposting', 'article', 'blogposting', 'webpage'];
  for (const preferred of priority) {
    const found = nodes.find((node) => {
      const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
      return types.some((t) => typeof t === 'string' && t.toLowerCase() === preferred);
    });
    if (found) return found;
  }
  return nodes.find((node) => typeMatches(node['@type'])) ?? nodes[0] ?? null;
}

export function parseArticleHtml(html: string, url: string, source: SourceDefinition): HydratedMeta {
  const meta = parseMetaTags(html);
  const jsonLd = extractJsonLd(html);

  const rawTitleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '';
  const rawH1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? '';
  const rawCanonical = html.match(/<link\b[^>]*rel\s*=\s*["']canonical["'][^>]*href\s*=\s*["']([^"']+)["']/i)?.[1];

  const titleCandidates = [
    meta.get('og:title'),
    meta.get('twitter:title'),
    jsonLd ? asText(jsonLd.headline) || asText(jsonLd.name) : '',
    rawTitleTag,
    rawH1,
  ];
  let title = '';
  for (const candidate of titleCandidates) {
    const cleaned = cleanTitle(candidate);
    if (cleaned.length >= 10) {
      title = cleaned;
      break;
    }
  }
  // Si el título de la fuente trae sufijos de marca, recortarlos.
  title = title
    .replace(/\s+[|·–—-]\s+(Emol(\.com)?|T13|Teletrece|CNN Chile|Chilevisión|Meganoticias|TVN|BioBioChile|La Tercera|Cooperativa\.cl|ADN Radio|El Mostrador|Diario Financiero)\s*$/i, '')
    .trim();

  const descriptionCandidates = [
    meta.get('og:description'),
    meta.get('twitter:description'),
    jsonLd ? asText(jsonLd.description) : '',
    meta.get('description'),
  ];
  let summary = '';
  for (const candidate of descriptionCandidates) {
    const cleaned = cleanText(candidate, 700);
    if (cleaned.length > summary.length) summary = cleaned;
  }

  const publishedRaw =
    meta.get('article:published_time') ||
    meta.get('og:published_time') ||
    meta.get('datepublished') ||
    meta.get('pubdate') ||
    meta.get('publish-date') ||
    meta.get('date') ||
    (jsonLd ? asText(jsonLd.datePublished) : '') ||
    html.match(/<time\b[^>]*datetime\s*=\s*["']([^"']+)["']/i)?.[1] ||
    '';
  const publishedAt = parseDateValue(publishedRaw) ?? dateFromUrl(url);

  const imageCandidates = [
    meta.get('og:image:secure_url'),
    meta.get('og:image'),
    meta.get('og:image:url'),
    meta.get('twitter:image'),
    meta.get('twitter:image:src'),
    jsonLd && /article|blogposting/i.test(asText(jsonLd['@type'])) ? jsonLdImage(jsonLd.image) : null,
  ];
  let imageUrl: string | null = null;
  for (const candidate of imageCandidates) {
    const cleaned = articlePhotoUrl(cleanUrl(candidate, url), undefined, meta.get('og:image:alt') || meta.get('twitter:image:alt'));
    if (cleaned && isImageUrl(cleaned)) {
      imageUrl = cleaned;
      break;
    }
  }

  const authorRaw = [
    jsonLd ? jsonLdName(jsonLd.author) : '',
    meta.get('author'),
    meta.get('article:author'),
    meta.get('parsely-author'),
  ]
    .map((a) => cleanText(a, 80))
    .find((a) => a && !/^https?:\/\//i.test(a));

  const categories = [
    meta.get('article:section') ?? '',
    jsonLd ? asText(jsonLd.articleSection) : '',
    ...(jsonLd && Array.isArray(jsonLd.keywords) ? (jsonLd.keywords as unknown[]).map(asText) : []),
  ]
    .map((c) => cleanText(c, 60))
    .filter(Boolean);

  return {
    title,
    summary,
    imageUrl,
    publishedAt,
    author: authorRaw ?? null,
    categories: [...new Set(categories)],
    canonicalUrl: rawCanonical ? cleanUrl(rawCanonical, url) : null,
  };
}

/** Aplica metadatos hidratados sobre un ítem base (de RSS/sitemap) o crea uno nuevo (descubrimiento HTML). */
export function mergeHydrated(base: RawItem | null, meta: HydratedMeta, url: string, source: SourceDefinition): RawItem | null {
  const resolvedUrl = meta.canonicalUrl && sameSite(meta.canonicalUrl, url) ? meta.canonicalUrl : url;
  const finalUrl = base?.url ?? resolvedUrl;
  const title = base?.title && base.title.length >= 8 ? base.title : meta.title;
  if (!title || title.length < 8) return null;
  const publishedAt = base?.publishedAt ?? meta.publishedAt ?? dateFromUrl(finalUrl);
  if (!publishedAt) return null;
  return {
    sourceId: source.id,
    title,
    summary: base?.summary && base.summary.length >= 40 ? base.summary : meta.summary || base?.summary || '',
    url: finalUrl,
    canonicalUrl: canonicalizeUrl(finalUrl),
    imageUrl: articlePhotoUrl(base?.imageUrl) ?? articlePhotoUrl(meta.imageUrl),
    publishedAt,
    author: base?.author ?? meta.author,
    categories: [...new Set([...(base?.categories ?? []), ...meta.categories])],
  };
}

function sameSite(a: string, b: string): boolean {
  try {
    const ha = new URL(a).hostname.replace(/^www\./, '');
    const hb = new URL(b).hostname.replace(/^www\./, '');
    return ha === hb || ha.endsWith(`.${hb}`) || hb.endsWith(`.${ha}`);
  } catch {
    return false;
  }
}

// ───────────────────────────── Orquestación por fuente ─────────────────────────────

export interface FetchSourceResult {
  items: RawItem[];
  fetched: number;
  excluded: number;
  hydrationFetches: number;
  status: number;
  error: string | null;
  latencyMs: number;
}

export interface FetchSourceOptions {
  now: Date;
  maxAgeDays: number;
  /** Presupuesto de fetches de hidratación restante para esta invocación (se muta). */
  hydrationBudget: { remaining: number };
  /** Límite de hidrataciones para sitemaps y RSS sin imagen. */
  sitemapHydrationLimit?: number;
  rssHydrationLimit?: number;
  fetchImpl?: typeof fetch;
}

function withinAge(iso: string, now: Date, maxAgeDays: number): boolean {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return false;
  const minTime = now.getTime() - maxAgeDays * 24 * 3600 * 1000;
  const maxTime = now.getTime() + 5 * 60 * 1000;
  return t >= minTime && t <= maxTime;
}

function matchesFilters(url: string, source: SourceDefinition): boolean {
  try{const target=new URL(url);const hosts=[source.homepage,source.feedUrl].map(v=>new URL(v).hostname.replace(/^www\./,''));
    if(!validHost(target) || !hosts.some(host=>target.hostname===host || target.hostname.endsWith('.'+host)))return false;
  }catch{return false;}
  if (source.excludePattern && new RegExp(source.excludePattern, 'i').test(url)) return false;
  return true;
}

async function hydrateOne(
  url: string,
  source: SourceDefinition,
  base: RawItem | null,
  budget: { remaining: number },
): Promise<{ item: RawItem | null; fetched: boolean }> {
  if (budget.remaining <= 0) return { item: base, fetched: false };
  budget.remaining -= 1;
  const target=new URL(url);
  const allowed=[source.homepage,source.feedUrl].map(v=>new URL(v).hostname.replace(/^www\./,''));
  if(!allowed.some(host=>target.hostname===host || target.hostname.endsWith('.'+host))) return {item:base,fetched:false};
  const res = await fetchText(url, 10000);
  if (!res.ok || !res.text) return { item: base, fetched: true };
  const meta = parseArticleHtml(res.text, url, source);
  return { item: mergeHydrated(base, meta, url, source), fetched: true };
}

export async function fetchSourceItems(source: SourceDefinition, options: FetchSourceOptions): Promise<FetchSourceResult> {
  const now = options.now;
  const maxItems = source.maxItems ?? 20;
  const sitemapLimit = options.sitemapHydrationLimit ?? 6;
  const rssLimit = options.rssHydrationLimit ?? 3;
  const budget = options.hydrationBudget;

  if (source.feedKind === 'html') {
    const page = await fetchText(source.feedUrl, source.id === 'mineduc' || source.id === 'elreportero' ? 20000 : 12000);
    if (!page.ok) {
      return { items: [], fetched: 0, excluded: 0, hydrationFetches: 0, status: page.status, error: page.error, latencyMs: page.latencyMs };
    }
    const urls = discoverArticleUrls(page.text, source).slice(0, maxItems);
    const items: RawItem[] = [];
    let hydrationFetches = 0;
    let excluded = 0;
    // Hidratación en serie con presupuesto: el límite de subrequests del plan gratuito es 50.
    for (const url of urls) {
      if (budget.remaining <= 0) break;
      const hydrated = await hydrateOne(url, source, null, budget);
      hydrationFetches += hydrated.fetched ? 1 : 0;
      if (!hydrated.item) {
        excluded += 1;
        continue;
      }
      if (!withinAge(hydrated.item.publishedAt, now, options.maxAgeDays)) {
        excluded += 1;
        continue;
      }
      items.push(hydrated.item);
    }
    return {
      items,
      fetched: items.length,
      excluded,
      hydrationFetches,
      status: page.status,
      error:
        items.length > 0
          ? null
          : urls.length === 0
            ? 'sin_enlaces_detectados'
            : budget.remaining <= 0
              ? 'presupuesto_agotado'
              : 'hidratacion_sin_resultados',
      latencyMs: page.latencyMs,
    };
  }

  const page = await fetchText(source.feedUrl, source.id === 'mineduc' || source.id === 'elreportero' ? 20000 : 12000);
  if (!page.ok) {
    return { items: [], fetched: 0, excluded: 0, hydrationFetches: 0, status: page.status, error: page.error, latencyMs: page.latencyMs };
  }

  const parsed: RawItem[] =
    source.feedKind === 'rss' ? parseFeed(page.text, source) : parseNewsSitemap(page.text, source);

  let excluded = 0;
  const filtered = parsed.filter((item) => {
    if (!matchesFilters(item.url, source)) {
      excluded += 1;
      return false;
    }
    if (!withinAge(item.publishedAt, now, options.maxAgeDays)) {
      excluded += 1;
      return false;
    }
    return true;
  });

  // Ordena por fecha descendente y deduplica por URL canónica antes de hidratar.
  filtered.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
  const seen = new Set<string>();
  const unique = filtered.filter((item) => {
    if (seen.has(item.canonicalUrl)) return false;
    seen.add(item.canonicalUrl);
    return true;
  });

  const items: RawItem[] = [];
  let hydrationFetches = 0;
  const hydrationLimit = source.feedKind === 'sitemap_news' ? sitemapLimit : rssLimit;
  let hydratedCount = 0;
  const dateFiltered: RawItem[] = [];
  for (const item of unique) {
    const needsHydration = source.feedKind === 'sitemap_news' ? true : !item.imageUrl;
    if (needsHydration && hydratedCount < hydrationLimit && budget.remaining > 0) {
      hydratedCount += 1;
      const hydrated = await hydrateOne(item.url, source, item, budget);
      if (hydrated.fetched) hydrationFetches += 1;
      if (hydrated.item) dateFiltered.push(hydrated.item);
      continue;
    }
    dateFiltered.push(item);
  }
  dateFiltered.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
  items.push(...dateFiltered.slice(0, maxItems));

  const looksLikeHtml = /<html[\s>]/i.test(page.text.slice(0, 500)) && !/<rss|<feed|<urlset|<sitemapindex/i.test(page.text.slice(0, 1500));
  let error: string | null = null;
  if (items.length === 0) {
    if (looksLikeHtml) error = 'respuesta_html_no_feed';
    else if (parsed.length === 0) error = 'feed_vacio_o_invalido';
    // Un feed válido sin ítems recientes no es una falla técnica: error = null.
  }

  return {
    items,
    fetched: items.length,
    excluded,
    hydrationFetches,
    status: page.status,
    error,
    latencyMs: page.latencyMs,
  };
}

export function isSupportedKind(kind: FeedKind): boolean {
  return kind === 'rss' || kind === 'sitemap_news' || kind === 'html';
}
