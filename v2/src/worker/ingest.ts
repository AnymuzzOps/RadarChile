import type { Category, EventScope, IngestionRun, SourceDefinition, SourceType } from '../shared/types';
import {
  ANALYSIS_WINDOW_DAYS,
  CLUSTER_WINDOW_DAYS,
  HISTORY_DAYS,
  SOURCES,
  SOURCE_BY_ID,
} from '../shared/sources';
import { type SqlDb, parseJsonArray } from './db';
import { cleanTitle, hashId, isoNow, slugify, stripDiacritics, truncate } from './nlp';
import { fetchSourceItems, type RawItem } from './parsers';
import { articlePhotoUrl } from '../shared/story-photos';
import {
  buildArticleVector,
  buildProfile,
  buildTitleVector,
  cosine,
  extractEntities,
  findBestMatch,
  mergeProfile,
  mergeProfiles,
  topTerms,
  type ClusterProfile,
  type SparseVector,
  type SubProfile,
} from './similarity';
import {
  CATEGORY_PRIORITY,
  classifyArticle,
  computeEventScores,
  isUndercovered,
} from './taxonomy';
import { generateAiSummary, type AiBinding, type AiSummarySource } from './ai';

// ───────────────────────────── Tipos ─────────────────────────────

export interface IngestOptions {
  db: SqlDb;
  trigger: 'cron' | 'manual' | 'local';
  shardIndex?: number | null;
  full?: boolean;
  now?: Date;
  shardSize?: number;
  maxAgeDays?: number;
  hydrationBudget?: number;
  sitemapHydrationLimit?: number;
  rssHydrationLimit?: number;
  fetchConcurrency?: number;
  ai?: { binding: AiBinding; model: string; maxPerRun: number } | null;
  onProgress?: (message: string) => void;
}

export interface IngestOutcome {
  run: IngestionRun;
  shardIndex: number | null;
  shardCount: number | null;
  sourcesProcessed: string[];
  failedSources: Array<{ id: string; error: string | null; status: number }>;
}

interface EventRow {
  id: string;
  slug: string;
  title: string;
  summary: string;
  summary_method: string;
  summary_article_ids: string;
  summary_article_count: number;
  category: string;
  region: string;
  scope: string;
  first_seen_at: string;
  last_seen_at: string;
  last_article_at: string;
  profile: string;
  entities: string;
  image_url: string | null;
  top_article_id: string | null;
  score: number;
  severity: number;
  urgency: number;
  urgency_base: number;
  social: number;
  environmental: number;
  economic: number;
}

interface ArticleRow {
  id: string;
  source_id: string;
  event_id: string;
  url: string;
  canonical_url: string;
  title: string;
  summary: string;
  image_url: string | null;
  author: string | null;
  category: string;
  region: string;
  scope: string;
  published_at: string;
}

const NATIONAL_MEDIA = SOURCES.filter((s) => s.type === 'nacional');
const OFFICIAL_SOURCES = SOURCES.filter((s) => s.type === 'oficial');
const REGIONAL_BY_REGION = new Map<string, SourceDefinition[]>();
for (const source of SOURCES) {
  if (source.type !== 'regional' || !source.region) continue;
  const list = REGIONAL_BY_REGION.get(source.region) ?? [];
  list.push(source);
  REGIONAL_BY_REGION.set(source.region, list);
}

// ───────────────────────────── Utilidades ─────────────────────────────

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(Math.max(1, limit), items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

function chileDayKey(iso: string): string {
  const date = new Date(iso);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function chileDayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12));
  const label = new Intl.DateTimeFormat('es-CL', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(date);
  return label.replace(/\./g, '').replace(/\s+/g, ' ');
}

function titleHash(title: string): string {
  const normalized = stripDiacritics(title.toLowerCase())
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return hashId(normalized);
}

function normalizeSentence(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

const BOILERPLATE_SENTENCE =
  /^(lee también|lea también|te puede interesar|sigue leyendo|infórmate|más información|publicidad|compartir|escucha|mira también|noticia en desarrollo|actualización|síguenos|suscríbete|revisa también|otras noticias)/i;

function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?…])\s+/)
    .map(normalizeSentence)
    .filter((s) => s.length >= 18 && !BOILERPLATE_SENTENCE.test(s));
}

function takeSentences(text: string, maxChars: number, maxSentences: number): string {
  const sentences = sentencesOf(text);
  if (sentences.length === 0) return '';
  const picked: string[] = [];
  let length = 0;
  for (const sentence of sentences) {
    if (picked.length >= maxSentences) break;
    if (picked.length > 0 && length + sentence.length + 1 > maxChars) break;
    picked.push(picked.length === 0 && sentence.length > maxChars ? truncate(sentence, maxChars) : sentence);
    length += sentence.length + 1;
  }
  return picked.join(' ').trim();
}

function buildExtractiveSummary(
  articles: ArticleRow[],
  vectors: Map<string, SparseVector>,
  profileTerms: SparseVector,
): { text: string; ids: string[] } {
  const candidates = articles
    .filter((a) => a.summary && a.summary.length >= 50)
    .map((a) => {
      const similarity = cosine(vectors.get(a.id) ?? {}, profileTerms);
      const source = SOURCE_BY_ID[a.source_id];
      let score = similarity;
      if (a.summary.length >= 90) score += 0.04;
      if (a.summary.length >= 180) score += 0.02;
      if (source?.type === 'oficial') score += 0.015;
      if (source?.type === 'nacional') score += 0.01;
      if (a.image_url) score += 0.005;
      return { article: a, score };
    })
    .sort((x, y) => y.score - x.score);

  if (candidates.length === 0) return { text: '', ids: [] };

  const lead = candidates[0].article;
  let text = takeSentences(lead.summary, 300, 2);
  const ids: string[] = [lead.id];

  if (text.length < 190) {
    const second = candidates.find(
      (c) => c.article.id !== lead.id && c.article.source_id !== lead.source_id && c.score >= 0.1,
    )?.article ?? candidates.find((c) => c.article.id !== lead.id)?.article;
    if (second) {
      const extra = takeSentences(second.summary, Math.max(120, 430 - text.length), 1);
      if (extra && !text.toLowerCase().includes(extra.slice(0, 40).toLowerCase())) {
        text = `${text} ${extra}`.trim();
        ids.push(second.id);
      }
    }
  }
  return { text: normalizeSentence(text), ids };
}

function buildSurfaceForms(articles: ArticleRow[]): Map<string, string> {
  const counts = new Map<string, Map<string, number>>();
  for (const article of articles) {
    const fields: Array<[string, number]> = [
      [article.title, 3],
      [article.summary, 1],
    ];
    for (const [text, weight] of fields) {
      if (!text) continue;
      const tokens = text.match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{3,}/g) ?? [];
      for (const token of tokens) {
        const lower = token.toLowerCase();
        if (lower.length < 4) continue;
        const folded = stripDiacritics(lower);
        let forms = counts.get(folded);
        if (!forms) {
          forms = new Map();
          counts.set(folded, forms);
        }
        forms.set(lower, (forms.get(lower) ?? 0) + weight);
      }
    }
  }
  const result = new Map<string, string>();
  for (const [folded, forms] of counts) {
    const best = [...forms.entries()].sort((a, b) => b[1] - a[1])[0];
    if (best) result.set(folded, best[0]);
  }
  return result;
}

// ───────────────────────────── Recomputación de un evento ─────────────────────────────

interface RecomputeContext {
  db: SqlDb;
  now: Date;
  ai?: { binding: AiBinding; model: string; remaining: { value: number } } | null;
  aiSummaries?: { value: number };
}

export async function recomputeEvent(ctx: RecomputeContext, eventId: string): Promise<boolean> {
  const { db, now } = ctx;
  const event = await db.first<EventRow>(`SELECT * FROM events WHERE id = ?`, [eventId]);
  if (!event) return false;

  const articles = await db.all<ArticleRow>(
    `SELECT * FROM articles WHERE event_id = ? ORDER BY published_at ASC, created_at ASC`,
    [eventId],
  );
  if (articles.length === 0) return false;

  const sourceById = SOURCE_BY_ID;
  const vectors = new Map<string, SparseVector>();
  let profile: ClusterProfile = { terms: {}, title: {}, entities: [], count: 0, top: [] };
  for (const article of articles) {
    const vector = buildArticleVector(article.title, article.summary);
    const titleVector = buildTitleVector(article.title);
    vectors.set(article.id, vector);
    const entities = extractEntities(article.title, article.summary);
    if (profile.count === 0) profile = buildProfile(vector, entities, titleVector);
    else profile = mergeProfile(profile, vector, entities, titleVector);
  }
  profile.count = articles.length;

  const sourceGroups = new Map<string, ArticleRow[]>();
  for (const article of articles) {
    const group = sourceGroups.get(article.source_id) ?? [];
    group.push(article);
    sourceGroups.set(article.source_id, group);
  }

  // Región: voto mayoritario entre artículos; si no hay señales específicas, Nacional.
  const regionVotes = new Map<string, number>();
  for (const article of articles) {
    if (article.region && article.region !== 'Nacional') {
      regionVotes.set(article.region, (regionVotes.get(article.region) ?? 0) + 1);
    }
  }
  const region =
    [...regionVotes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] ?? null;
  const mediaSourceIds = [...sourceGroups.keys()].filter((id) => sourceById[id]?.type !== 'oficial');
  const officialSourceIds = [...sourceGroups.keys()].filter((id) => sourceById[id]?.type === 'oficial');
  const nationalSourceIds = mediaSourceIds.filter((id) => sourceById[id]?.type === 'nacional');

  // Un evento es regional solo si una parte significativa de sus notas apunta a la misma región;
  // una sola nota regional dentro de un evento nacional no debe "arrastrar" la región.
  let eventRegion = 'Nacional';
  if (region) {
    const share = region[1] / articles.length;
    if (articles.length === 1) eventRegion = region[0];
    else if (region[1] >= 2 && share >= 0.3) eventRegion = region[0];
    else if (nationalSourceIds.length < 2 && share >= 0.2) eventRegion = region[0];
  }
  const regionName = eventRegion;

  const scope: EventScope = regionName === 'Nacional' || nationalSourceIds.length >= 2 ? 'nacional' : 'regional';

  // Categoría: voto ponderado por tipo de fuente.
  const categoryVotes = new Map<Category, number>();
  for (const article of articles) {
    const category = article.category as Category;
    if (!category || category === 'otros') continue;
    const sourceType = sourceById[article.source_id]?.type;
    const weight = sourceType === 'oficial' ? 1.5 : 1;
    categoryVotes.set(category, (categoryVotes.get(category) ?? 0) + weight);
  }
  let category: Category = 'otros';
  let bestVote = 0;
  for (const candidate of CATEGORY_PRIORITY) {
    const vote = categoryVotes.get(candidate) ?? 0;
    if (vote > bestVote + 1e-9) {
      bestVote = vote;
      category = candidate;
    }
  }

  // Artículo representativo: centralidad en el clúster + calidad editorial básica.
  let representative = articles[0];
  let repScore = -Infinity;
  for (const article of articles) {
    const similarity = cosine(vectors.get(article.id) ?? {}, profile.terms);
    const sourceType = sourceById[article.source_id]?.type;
    let bonus = 0;
    if (sourceType === 'nacional') bonus += 0.02;
    else if (sourceType === 'oficial') bonus += 0.012;
    else bonus += 0.006;
    if (article.summary.length >= 80) bonus += 0.03;
    if (article.image_url) bonus += 0.008;
    if (article.title.length >= 40 && article.title.length <= 135) bonus += 0.014;
    const score = similarity + bonus;
    if (score > repScore) {
      repScore = score;
      representative = article;
    }
  }

  const firstSeenAt = articles[0].published_at;
  const lastArticleAt = articles[articles.length - 1].published_at;

  // Universo esperado: medios nacionales + regionales de la región del evento.
  const regionalExpected = regionName !== 'Nacional' ? REGIONAL_BY_REGION.get(regionName) ?? [] : [];
  const expectedIds = new Set<string>([...NATIONAL_MEDIA.map((s) => s.id), ...regionalExpected.map((s) => s.id)]);
  const expectedMedia = expectedIds.size;
  const expectedCovered = mediaSourceIds.filter((id) => expectedIds.has(id)).length;
  const coverageRate = expectedMedia > 0 ? Math.min(1, expectedCovered / expectedMedia) : 0;

  // Resumen: extractivo por defecto; IA opcional con validación y fallback.
  const extractive = buildExtractiveSummary(articles, vectors, profile.terms);
  let summary = extractive.text;
  let summaryMethod: 'extractivo' | 'ia' = 'extractivo';
  let summaryIds = extractive.ids;

  // Puntaje (se calcula antes del resumen IA para priorizar eventos de mayor relevancia).
  const summarySources = articles
    .filter((a) => a.summary && a.summary.length >= 40)
    .map((a) => ({
      id: a.id,
      sourceName: sourceById[a.source_id]?.name ?? a.source_id,
      publishedAt: a.published_at,
      title: a.title,
      summary: a.summary,
    }))
    .sort((a, b) => b.summary.length - a.summary.length)
    .slice(0, 6);

  const recentForScoring = [...articles]
    .sort((a, b) => new Date(b.published_at).getTime() - new Date(a.published_at).getTime())
    .slice(0, 8);
  const scores = computeEventScores({
    title: representative.title,
    summaries: recentForScoring.map((a) => `${a.title}. ${a.summary}`.slice(0, 700)),
    category,
    scope,
    officialSourceIds,
    mediaSourceIds,
    lastArticleAt,
    now,
  });

  if (ctx.ai && ctx.ai.remaining.value > 0 && scores.score >= 50 && summarySources.length >= 2) {
    ctx.ai.remaining.value -= 1;
    const aiSources = summarySources as Array<AiSummarySource & { id: string }>;
    const aiResult = await generateAiSummary(ctx.ai.binding, ctx.ai.model, aiSources);
    if (aiResult && aiResult.text) {
      summary = aiResult.text;
      summaryMethod = 'ia';
      summaryIds = aiResult.articleIds.length > 0 ? aiResult.articleIds : summarySources.map((s) => s.id);
      if (ctx.aiSummaries) ctx.aiSummaries.value += 1;
    }
  }

  const undercovered = isUndercovered(scores.score, coverageRate, expectedMedia);

  // Imagen: la del artículo representativo o la primera disponible de un medio.
  let imageArticle: ArticleRow | null = representative.image_url ? representative : null;
  if (!imageArticle) {
    imageArticle =
      articles.find((a) => a.image_url && sourceById[a.source_id]?.type === 'nacional') ??
      articles.find((a) => a.image_url && sourceById[a.source_id]?.type !== 'oficial') ??
      articles.find((a) => Boolean(a.image_url)) ??
      null;
  }

  // Palabras clave legibles (con tildes y forma original más frecuente).
  const surface = buildSurfaceForms(articles);
  const foldedTerms = topTerms(profile.terms, 14);
  const keywords: string[] = [];
  for (const term of foldedTerms) {
    if (keywords.length >= 8) break;
    if (/^\d+$/.test(term) || term.length < 3) continue;
    const display = surface.get(term) ?? term;
    if (!keywords.includes(display)) keywords.push(display);
  }
  const topFolded = topTerms(profile.terms, 10);

  const nowIso = isoNow();
  const title = truncate(cleanTitle(representative.title), 170);

  await db.run(
    `UPDATE events SET
      title = ?, summary = ?, summary_method = ?, summary_article_ids = ?, summary_article_count = ?,
      summary_updated_at = ?, category = ?, region = ?, scope = ?,
      first_seen_at = ?, last_seen_at = ?, last_article_at = ?,
      article_count = ?, media_count = ?, official_count = ?, expected_media = ?, coverage_rate = ?, undercovered = ?,
      score = ?, severity = ?, urgency = ?, urgency_base = ?, social = ?, environmental = ?, economic = ?,
      keywords = ?, top_terms = ?, profile = ?, entities = ?,
      image_url = ?, image_credit = ?, top_article_id = ?, updated_at = ?
     WHERE id = ?`,
    [
      title,
      summary,
      summaryMethod,
      JSON.stringify(summaryIds),
      summaryIds.length,
      nowIso,
      category,
      regionName,
      scope,
      firstSeenAt,
      nowIso,
      lastArticleAt,
      articles.length,
      expectedCovered,
      officialSourceIds.length,
      expectedMedia,
      coverageRate,
      undercovered ? 1 : 0,
      scores.score,
      scores.severity,
      scores.urgency,
      scores.urgencyBase,
      scores.social,
      scores.environmental,
      scores.economic,
      JSON.stringify(keywords),
      JSON.stringify(topFolded),
      JSON.stringify(profile),
      JSON.stringify(profile.entities),
      imageArticle?.image_url ?? null,
      imageArticle ? sourceById[imageArticle.source_id]?.name ?? null : null,
      representative.id,
      nowIso,
      eventId,
    ],
  );

  await db.run(`DELETE FROM event_sources WHERE event_id = ?`, [eventId]);
  for (const [sourceId, group] of sourceGroups) {
    const first = group[0];
    const last = group[group.length - 1];
    const topArticle = group.find((a) => a.image_url) ?? first;
    const delayMinutes = Math.max(
      0,
      Math.round((new Date(first.published_at).getTime() - new Date(firstSeenAt).getTime()) / 60000),
    );
    await db.run(
      `INSERT OR REPLACE INTO event_sources
        (event_id, source_id, first_article_at, last_article_at, article_count, delay_minutes, first_article_id, top_article_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [eventId, sourceId, first.published_at, last.published_at, group.length, delayMinutes, first.id, topArticle.id],
    );
  }
  return true;
}

// ───────────────────────────── Estadísticas diarias ─────────────────────────────

export async function recomputeDailyStats(db: SqlDb, now: Date): Promise<void> {
  const since = new Date(now.getTime() - (HISTORY_DAYS + 1) * 24 * 3600 * 1000).toISOString();
  const events = await db.all<{ id: string; coverage_rate: number }>(
    `SELECT id, coverage_rate FROM events WHERE last_article_at >= ?`,
    [since],
  );
  const coverageByEvent = new Map(events.map((e) => [e.id, e.coverage_rate]));
  const articles = await db.all<{ event_id: string; source_id: string; published_at: string; type: SourceType }>(
    `SELECT a.event_id, a.source_id, a.published_at, s.type
       FROM articles a JOIN sources s ON s.id = a.source_id
      WHERE a.published_at >= ?`,
    [since],
  );

  const byDay = new Map<
    string,
    { articles: number; events: Set<string>; media: Set<string> }
  >();
  for (const article of articles) {
    const day = chileDayKey(article.published_at);
    let bucket = byDay.get(day);
    if (!bucket) {
      bucket = { articles: 0, events: new Set(), media: new Set() };
      byDay.set(day, bucket);
    }
    bucket.articles += 1;
    bucket.events.add(article.event_id);
    if (article.type !== 'oficial') bucket.media.add(article.source_id);
  }

  const days: string[] = [];
  for (let i = HISTORY_DAYS - 1; i >= 0; i--) {
    days.push(chileDayKey(new Date(now.getTime() - i * 24 * 3600 * 1000).toISOString()));
  }
  const uniqueDays = [...new Set(days)];
  const nowIso = now.toISOString();
  for (const day of uniqueDays) {
    const bucket = byDay.get(day);
    const eventIds = bucket ? [...bucket.events] : [];
    const avgCoverage =
      eventIds.length > 0
        ? eventIds.reduce((sum, id) => sum + (coverageByEvent.get(id) ?? 0), 0) / eventIds.length
        : 0;
    await db.run(
      `INSERT INTO daily_stats (day, events, articles, avg_coverage, media_covering, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(day) DO UPDATE SET
         events = excluded.events, articles = excluded.articles, avg_coverage = excluded.avg_coverage,
         media_covering = excluded.media_covering, updated_at = excluded.updated_at`,
      [day, eventIds.length, bucket?.articles ?? 0, Math.round(avgCoverage * 10000) / 10000, bucket?.media.size ?? 0, nowIso],
    );
  }
}

// ───────────────────────────── Perfiles de clúster ─────────────────────────────

function parseSubs(value: unknown): SubProfile[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: SubProfile[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Partial<SubProfile>;
    if (!item.terms || typeof item.terms !== 'object') continue;
    out.push({
      terms: item.terms as SparseVector,
      title: item.title && typeof item.title === 'object' ? (item.title as SparseVector) : {},
      entities: Array.isArray(item.entities) ? item.entities.map(String) : [],
      count: typeof item.count === 'number' && item.count > 0 ? item.count : 1,
    });
  }
  return out.length > 0 ? out : undefined;
}

function parseProfile(parsed: Partial<ClusterProfile> | null | undefined, fallbackEntities: string[], fallbackCount = 1): ClusterProfile | null {
  if (!parsed || typeof parsed.terms !== 'object' || parsed.terms == null) return null;
  const profile: ClusterProfile = {
    terms: parsed.terms as SparseVector,
    title: parsed.title && typeof parsed.title === 'object' ? (parsed.title as SparseVector) : {},
    entities: Array.isArray(parsed.entities) ? parsed.entities.map(String) : fallbackEntities,
    count: typeof parsed.count === 'number' && parsed.count > 0 ? parsed.count : fallbackCount,
    top: Array.isArray(parsed.top) ? parsed.top.map(String) : [],
  };
  const subs = parseSubs(parsed.subs);
  if (subs) profile.subs = subs;
  return profile;
}

// ───────────────────────────── Consolidación de clústeres ─────────────────────────────

interface ConsolidateRow {
  id: string;
  slug: string;
  profile: string;
  entities: string;
  first_seen_at: string;
  article_count: number;
  top_article_id: string | null;
}

/**
 * Pasada de consolidación: fusiona eventos de la ventana de agrupación que quedaron separados
 * por el orden de llegada (p. ej. dos coberturas del mismo hecho creadas en ciclos distintos).
 * El evento más antiguo conserva su ID y slug; el más nuevo se absorbe.
 */
async function consolidateEvents(
  db: SqlDb,
  now: Date,
): Promise<{ mergedTargets: Set<string>; mergedAwayIds: Set<string> }> {
  const mergedTargets = new Set<string>();
  const mergedAwayIds = new Set<string>();
  const windowStart = new Date(now.getTime() - CLUSTER_WINDOW_DAYS * 24 * 3600 * 1000).toISOString();
  for (let pass = 0; pass < 3; pass++) {
    const rows = await db.all<ConsolidateRow>(
      `SELECT id, slug, profile, entities, first_seen_at, article_count, top_article_id
         FROM events WHERE last_article_at >= ? ORDER BY first_seen_at ASC, article_count DESC`,
      [windowStart],
    );
    const topIds = rows.map((r) => r.top_article_id).filter((id): id is string => Boolean(id));
    const titleByArticle = new Map<string, string>();
    for(let n=0;n<topIds.length;n+=80){
      const group=topIds.slice(n,n+80);
      const placeholders = group.map(() => '?').join(',');
      const titleRows = await db.all<{ id: string; title: string }>(
        `SELECT id, title FROM articles WHERE id IN (${placeholders})`,
        group,
      );
      for (const r of titleRows) titleByArticle.set(r.id, r.title);
    }
    const kept: Array<{ id: string; profile: ClusterProfile }> = [];
    const keptById = new Map<string, { id: string; profile: ClusterProfile }>();
    let mergedThisPass = 0;
    for (const row of rows) {
      let profile: ClusterProfile | null = null;
      try {
        const parsed = JSON.parse(row.profile) as Partial<ClusterProfile>;
        profile = parseProfile(parsed, parseJsonArray(row.entities), row.article_count || 1);
      } catch {
        profile = null;
      }
      if (!profile) continue;
      if (Object.keys(profile.title).length === 0 && row.top_article_id) {
        const title = titleByArticle.get(row.top_article_id);
        if (title) profile.title = buildTitleVector(title);
      }
      const match = findBestMatch(profile.terms, profile.title, profile.entities, kept);
      if (match.eventId) {
        const target = keptById.get(match.eventId);
        if (!target) continue;
        await db.run(`UPDATE articles SET event_id = ? WHERE event_id = ?`, [target.id, row.id]);
        await db.run(`DELETE FROM event_sources WHERE event_id = ?`, [row.id]);
        await db.run(`DELETE FROM events WHERE id = ?`, [row.id]);
        target.profile = mergeProfiles(target.profile, profile);
        mergedTargets.add(target.id);
        mergedTargets.delete(row.id);
        mergedAwayIds.add(row.id);
        mergedThisPass += 1;
      } else {
        const entry = { id: row.id, profile };
        kept.push(entry);
        keptById.set(row.id, entry);
      }
    }
    if (mergedThisPass === 0) break;
  }
  return { mergedTargets, mergedAwayIds };
}

// ───────────────────────────── Ingesta principal ─────────────────────────────

export async function runIngest(options: IngestOptions): Promise<IngestOutcome> {
  const { db } = options;
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();
  const startedMs = Date.now();
  const shardSize = Math.max(1, options.shardSize ?? 4);
  const shardCount = Math.ceil(SOURCES.length / shardSize);
  const full = options.full === true;
  let shardIndex: number | null = null;
  let selected: SourceDefinition[];

  if (full) {
    selected = [...SOURCES];
  } else {
    const minuteOfDay = Math.floor(now.getTime() / 60000);
    shardIndex = options.shardIndex ?? minuteOfDay % shardCount;
    selected = SOURCES.filter((_, index) => index % shardCount === shardIndex);
  }

  // 1) Sincronizar catálogo de fuentes.
  for (const source of SOURCES) {
    await db.run(
      `INSERT INTO sources (id, name, short_name, type, region, homepage, feed_url, feed_kind, active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name, short_name = excluded.short_name, type = excluded.type, region = excluded.region,
         homepage = excluded.homepage, feed_url = excluded.feed_url, feed_kind = excluded.feed_kind,
         active = 1, updated_at = excluded.updated_at
       WHERE sources.name IS NOT excluded.name OR sources.short_name IS NOT excluded.short_name OR sources.type IS NOT excluded.type OR sources.region IS NOT excluded.region OR sources.homepage IS NOT excluded.homepage OR sources.feed_url IS NOT excluded.feed_url OR sources.feed_kind IS NOT excluded.feed_kind OR sources.active<>1`,
      [source.id, source.name, source.shortName, source.type, source.region, source.homepage, source.feedUrl, source.feedKind, nowIso, nowIso],
    );
  }

  const runId = `run_${now.getTime().toString(36)}_${hashId(`${nowIso}|${shardIndex ?? 'all'}|${Math.random()}`)}`;
  await db.run(
    `INSERT INTO ingestion_runs (id, started_at, trigger, shard_index, shard_count, status) VALUES (?, ?, ?, ?, ?, 'running')`,
    [runId, nowIso, options.trigger, shardIndex, full ? null : shardCount],
  );

  const hydrationBudget = { remaining: options.hydrationBudget ?? 42 };
  const maxAgeDays = options.maxAgeDays ?? ANALYSIS_WINDOW_DAYS;
  const concurrency = options.fetchConcurrency ?? 4;
  const progress = options.onProgress ?? (() => {});

  // 2) Descargar fuentes seleccionadas.
  const fetched = await mapLimit(selected, concurrency, async (source) => {
    const sourceStarted = Date.now();
    const prev=await db.first<{last_status:number|null;last_error:string|null;last_fetch_at:string|null}>('SELECT last_status,last_error,last_fetch_at FROM sources WHERE id=?',[source.id]);
    const blocked=prev && ( [401,403,407,429,451].includes(prev.last_status??0) || /^(ruta_excluida_por_robots|pausa_por_robots|pausa_por_estado_HTTP|robots_HTTP_(401|403|407|429|451)|robots_ilegible)$/i.test(prev.last_error??'') ) && Date.now()-Date.parse(prev.last_fetch_at??'')<6*3600000;
    if(blocked){
      return {source,result:{items:[],fetched:0,excluded:0,hydrationFetches:0,status:prev.last_status??0,error:prev.last_error??'pausa_por_estado_HTTP',latencyMs:0},ok:false,durationMs:0};
    }
    const result = await fetchSourceItems(source, {
      now,
      maxAgeDays,
      hydrationBudget,
      sitemapHydrationLimit: options.sitemapHydrationLimit ?? 6,
      rssHydrationLimit: options.rssHydrationLimit ?? 3,
    });
    const durationMs = Date.now() - sourceStarted;
    const ok = result.status >= 200 && result.status < 300 && result.error == null;
    if (ok) {
      const existing = await db.first<{ avg_latency_ms: number | null }>(
        `SELECT avg_latency_ms FROM sources WHERE id = ?`,
        [source.id],
      );
      const previous = existing?.avg_latency_ms ?? null;
      const avgLatency = previous == null ? result.latencyMs : Math.round(previous * 0.7 + result.latencyMs * 0.3);
      await db.run(
        `UPDATE sources SET last_fetch_at = ?, last_success_at = ?, last_status = ?, last_error = NULL,
           last_items = ?, total_items = total_items + ?, avg_latency_ms = ?, updated_at = ? WHERE id = ?`,
        [nowIso, nowIso, result.status, result.items.length, result.items.length, avgLatency, nowIso, source.id],
      );
    } else {
      await db.run(
        `UPDATE sources SET last_fetch_at = ?, last_status = ?, last_error = ?, last_items = 0, updated_at = ? WHERE id = ?`,
        [nowIso, result.status || null, result.error ?? 'error_desconocido', nowIso, source.id],
      );
    }
    progress(
      `${source.shortName.padEnd(18)} ${ok ? 'OK' : '!!'} items=${result.items.length} hyd=${result.hydrationFetches} ${durationMs}ms${result.error ? ` (${result.error})` : ''}`,
    );
    return { source, result, ok, durationMs };
  });

  const allItems: RawItem[] = [];
  const failedSources: Array<{ id: string; error: string | null; status: number }> = [];
  const sourceDetails: Array<Record<string, unknown>> = [];
  let sourcesOk = 0;
  let sourcesFailed = 0;
  let itemsFetched = 0;
  let sourceExcluded = 0;
  for (const entry of fetched) {
    itemsFetched += entry.result.items.length;
    sourceExcluded += entry.result.excluded;
    allItems.push(...entry.result.items);
    if (entry.ok) sourcesOk += 1;
    else {
      sourcesFailed += 1;
      failedSources.push({ id: entry.source.id, error: entry.result.error, status: entry.result.status });
    }
    sourceDetails.push({
      id: entry.source.id,
      ok: entry.ok,
      status: entry.result.status,
      items: entry.result.items.length,
      excluded: entry.result.excluded,
      hydrationFetches: entry.result.hydrationFetches,
      error: entry.result.error,
      latencyMs: entry.result.latencyMs,
      durationMs: entry.durationMs,
    });
  }

  // 3) Agrupar por fecha ascendente para que el primer artículo cree el clúster.
  allItems.sort(
    (a, b) => new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime() || a.title.localeCompare(b.title),
  );

  // 4) Cargar clústeres candidatos de la ventana de agrupación.
  const windowStart = new Date(now.getTime() - CLUSTER_WINDOW_DAYS * 24 * 3600 * 1000).toISOString();
  const candidateRows = await db.all<{ id: string; profile: string; entities: string }>(
    `SELECT id, profile, entities FROM events WHERE last_article_at >= ?`,
    [windowStart],
  );
  const candidates: Array<{ id: string; profile: ClusterProfile }> = [];
  const candidateById = new Map<string, { id: string; profile: ClusterProfile }>();
  for (const row of candidateRows) {
    try {
      const parsed = JSON.parse(row.profile) as Partial<ClusterProfile>;
      const profile = parseProfile(parsed, parseJsonArray(row.entities));
      if (!profile) continue;
      const candidate = { id: row.id, profile };
      candidates.push(candidate);
      candidateById.set(row.id, candidate);
    } catch {
      // Perfil corrupto: se ignora como candidato.
    }
  }

  const exclusionReasons: Record<string, number> = {};
  const touchedExisting = new Set<string>();
  const touchedCreated = new Set<string>();
  const dirtyProfiles = new Set<string>();
  let itemsIncluded = 0;
  let itemsNew = 0;
  let itemsDuplicate = 0;
  let classificationExcluded = 0;
  // Existing meta table persists provenance without a schema change. Only photos observed by the current article-specific parser qualify.
  const confirmedPhotos = new Map<string,string>();

  const exclude = (reason: string) => {
    exclusionReasons[reason] = (exclusionReasons[reason] ?? 0) + 1;
    classificationExcluded += 1;
  };

  for (const item of allItems) {
    const source = SOURCE_BY_ID[item.sourceId];
    if (!source) continue;

    // Duplicados exactos dentro de la misma fuente.
    const tHash = titleHash(item.title);
    const existing = await db.first<{ id: string; event_id: string; canonical_url:string }>(
      `SELECT id, event_id, canonical_url FROM articles WHERE source_id = ? AND (canonical_url = ? OR title_hash = ?) LIMIT 1`,
      [item.sourceId, item.canonicalUrl, tHash],
    );
    if (existing) {
      const photo=articlePhotoUrl(item.imageUrl);
      if(photo&&existing.canonical_url===item.canonicalUrl)confirmedPhotos.set(existing.id,photo);
      itemsDuplicate += 1;
      continue;
    }

    const classification = classifyArticle({
      title: item.title,
      summary: item.summary,
      url: item.url,
      categories: item.categories,
      source,
    });
    if (!classification.included) {
      exclude(classification.reason ?? 'excluido');
      continue;
    }
    itemsIncluded += 1;

    const vector = buildArticleVector(item.title, item.summary);
    const titleVector = buildTitleVector(item.title);
    const entities = extractEntities(item.title, item.summary);
    const match = findBestMatch(vector, titleVector, entities, candidates);

    let eventId: string;
    let isNewEvent = false;
    if (match.eventId) {
      eventId = match.eventId;
      const candidate = candidateById.get(eventId);
      if (candidate) {
        candidate.profile = mergeProfile(candidate.profile, vector, entities, titleVector);
        dirtyProfiles.add(eventId);
      }
    } else {
      eventId = `evt_${hashId(`${item.sourceId}|${item.canonicalUrl}`)}`;
      const baseSlug = slugify(item.title, 56);
      let slug = `${baseSlug}-${hashId(eventId).slice(0, 6)}`;
      const slugTaken = await db.first<{ id: string }>(`SELECT id FROM events WHERE slug = ?`, [slug]);
      if (slugTaken) slug = `${slug}-${hashId(`${eventId}|${item.publishedAt}`).slice(0, 4)}`;
      const profile = buildProfile(vector, entities, titleVector);
      await db.run(
        `INSERT INTO events (id, slug, title, category, region, scope, first_seen_at, last_seen_at, last_article_at,
           profile, entities, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          eventId,
          slug,
          truncate(item.title, 170),
          classification.category,
          classification.region,
          classification.scope,
          item.publishedAt,
          nowIso,
          item.publishedAt,
          JSON.stringify(profile),
          JSON.stringify(entities),
          nowIso,
          nowIso,
        ],
      );
      const candidate = { id: eventId, profile };
      candidates.push(candidate);
      candidateById.set(eventId, candidate);
      isNewEvent = true;
      touchedCreated.add(eventId);
    }

    const articleId = `art_${hashId(`${item.sourceId}|${item.canonicalUrl}`)}`;
    const inserted = await db.run(
      `INSERT OR IGNORE INTO articles (id, source_id, event_id, url, canonical_url, title, summary, image_url, author,
         category, region, scope, published_at, fetched_at, created_at, title_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        articleId,
        item.sourceId,
        eventId,
        item.url,
        item.canonicalUrl,
        item.title,
        item.summary,
        item.imageUrl,
        item.author,
        classification.category,
        classification.region,
        classification.scope,
        item.publishedAt,
        nowIso,
        nowIso,
        tHash,
      ],
    );
    if (inserted.changes === 0) {
      itemsDuplicate += 1;
      if (isNewEvent) touchedCreated.delete(eventId);
      continue;
    }
    const photo=articlePhotoUrl(item.imageUrl);
    if(photo)confirmedPhotos.set(articleId,photo);
    itemsNew += 1;
    if (!isNewEvent) touchedExisting.add(eventId);
  }

  const photoEntries=[...confirmedPhotos];
  for(let offset=0;offset<photoEntries.length;offset+=40){
    const page=photoEntries.slice(offset,offset+40);
    await db.run('INSERT INTO meta (key,value) VALUES '+page.map(()=>'(?,?)').join(',')+
      ' ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE meta.value IS NOT excluded.value',
      page.flatMap(([id,url])=>['article-photo:'+id,url]));
  }

  // 4.a) Persistir los perfiles acumulados en memoria para que la consolidación compare el estado real.
  for (const eventId of dirtyProfiles) {
    const candidate = candidateById.get(eventId);
    if (!candidate) continue;
    await db.run(`UPDATE events SET profile = ?, entities = ? WHERE id = ?`, [
      JSON.stringify(candidate.profile),
      JSON.stringify(candidate.profile.entities),
      eventId,
    ]);
  }

  // 4.b) Consolidar clústeres que hayan quedado separados por el orden de llegada.
  const { mergedTargets, mergedAwayIds } = full && itemsNew>0 ? await consolidateEvents(db, now) : {mergedTargets:new Set<string>(),mergedAwayIds:new Set<string>()};
  for (const id of mergedAwayIds) {
    touchedCreated.delete(id);
    touchedExisting.delete(id);
  }

  // 5) Recalcular agregados de eventos tocados.
  const touched = [...new Set([...touchedCreated, ...touchedExisting, ...mergedTargets])];
  const aiState = options.ai ? { binding: options.ai.binding, model: options.ai.model, remaining: { value: options.ai.maxPerRun } } : null;
  const aiSummaries = { value: 0 };
  for (const eventId of touched) {
    await recomputeEvent({ db, now, ai: aiState, aiSummaries }, eventId);
  }

  // 6) Historial diario.
  if(full || now.getUTCMinutes()<5) await recomputeDailyStats(db, now);

  const finishedMs = Date.now();
  const durationMs = finishedMs - startedMs;
  const status = sourcesOk === 0 && sourcesFailed > 0 ? 'error' : sourcesFailed > 0 ? 'parcial' : 'ok';
  const errorSummary =
    failedSources.length > 0
      ? failedSources
          .slice(0, 6)
          .map((f) => `${f.id}:${f.error ?? f.status}`)
          .join('; ')
      : null;
  const details = JSON.stringify({ sources: sourceDetails, exclusions: exclusionReasons, sourceExcluded });

  await db.run(
    `UPDATE ingestion_runs SET finished_at = ?, sources_ok = ?, sources_failed = ?, items_fetched = ?, items_included = ?,
       items_excluded = ?, items_new = ?, items_duplicate = ?, events_created = ?, events_updated = ?, ai_summaries = ?,
       duration_ms = ?, status = ?, error = ?, details = ?
     WHERE id = ?`,
    [
      new Date(finishedMs).toISOString(),
      sourcesOk,
      sourcesFailed,
      itemsFetched,
      itemsIncluded,
      sourceExcluded + classificationExcluded,
      itemsNew,
      itemsDuplicate,
      touchedCreated.size,
      touchedExisting.size,
      aiSummaries.value,
      durationMs,
      status,
      errorSummary,
      details,
      runId,
    ],
  );
  await db.run(
    `INSERT INTO meta (key, value) VALUES ('last_ingest_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [new Date(finishedMs).toISOString()],
  );

  const run: IngestionRun = {
    id: runId,
    startedAt: nowIso,
    finishedAt: new Date(finishedMs).toISOString(),
    trigger: options.trigger,
    shardIndex,
    shardCount: full ? null : shardCount,
    sourcesOk,
    sourcesFailed,
    itemsFetched,
    itemsIncluded,
    itemsExcluded: sourceExcluded + classificationExcluded,
    itemsNew,
    itemsDuplicate,
    eventsCreated: touchedCreated.size,
    eventsUpdated: touchedExisting.size,
    aiSummaries: aiSummaries.value,
    durationMs,
    status,
    error: errorSummary,
  };

  return {
    run,
    shardIndex,
    shardCount: full ? null : shardCount,
    sourcesProcessed: selected.map((s) => s.id),
    failedSources,
  };
}
