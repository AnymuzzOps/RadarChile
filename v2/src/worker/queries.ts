import { coverageState, summarizeCoverage, type PollState, type CoverageState } from '../shared/coverage';
import type {
  ArticleItem,
  Category,
  CategoryCoverage,
  CoverageRow,
  CoverageSummary,
  DailyStat,
  EventDetail,
  EventScope,
  EventSummary,
  EventsResponse,
  HealthResponse,
  IngestionRun,
  ObservatoryResponse,
  OverviewResponse,
  PlatformStats,
  ScoreBreakdown,
  SeriesPoint,
  SourceStatus,
  SourceType,
  SourcesResponse,
  StatsResponse,
  TimelineEntry,
  TimelineResponse,
} from '../shared/types';
import {
  ANALYSIS_WINDOW_DAYS,
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  CLUSTER_WINDOW_DAYS,
  HISTORY_DAYS,
  REGIONS,
  SOURCES,
  SOURCE_BY_ID,
  TYPE_LABELS,
} from '../shared/sources';
import { type SqlDb, parseJsonArray } from './db';
import { hashId, stripDiacritics } from './nlp';
import { applyDynamicScore, isUndercovered } from './taxonomy';

// ───────────────────────────── Filas ─────────────────────────────

interface EventJoinedRow {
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
  article_count: number;
  media_count: number;
  official_count: number;
  expected_media: number;
  coverage_rate: number;
  undercovered: number;
  score: number;
  severity: number;
  urgency: number;
  urgency_base: number;
  social: number;
  environmental: number;
  economic: number;
  keywords: string;
  top_terms: string;
  image_url: string | null;
  image_credit: string | null;
  top_article_id: string | null;
  top_article_url: string | null;
  top_source_name: string | null;
  top_source_short: string | null;
  top_source_type: string | null;
}

interface ArticleJoinedRow {
  id: string;
  source_id: string;
  event_id: string;
  url: string;
  title: string;
  summary: string;
  image_url: string | null;
  author: string | null;
  category: string;
  published_at: string;
  source_name: string;
  source_short_name: string;
  source_type: SourceType;
}

interface RunRow {
  id: string;
  started_at: string;
  finished_at: string | null;
  trigger: string;
  shard_index: number | null;
  shard_count: number | null;
  sources_ok: number;
  sources_failed: number;
  items_fetched: number;
  items_included: number;
  items_excluded: number;
  items_new: number;
  items_duplicate: number;
  events_created: number;
  events_updated: number;
  ai_summaries: number;
  duration_ms: number;
  status: string;
  error: string | null;
}

const EVENT_SELECT = `
  SELECT e.*, ta.url AS top_article_url, ts.name AS top_source_name, ts.short_name AS top_source_short, ts.type AS top_source_type
    FROM events e
    LEFT JOIN articles ta ON ta.id = e.top_article_id
    LEFT JOIN sources ts ON ts.id = ta.source_id
`;

const NATIONAL_MEDIA = SOURCES.filter((s) => s.type === 'nacional');
const OFFICIAL_SOURCES = SOURCES.filter((s) => s.type === 'oficial');

function regionalSourcesOf(region: string) {
  if (!region || region === 'Nacional') return [];
  return SOURCES.filter((s) => s.type === 'regional' && s.region === region);
}

function toRun(row: RunRow): IngestionRun {
  return {
    id: row.id,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    trigger: row.trigger,
    shardIndex: row.shard_index,
    shardCount: row.shard_count,
    sourcesOk: row.sources_ok,
    sourcesFailed: row.sources_failed,
    itemsFetched: row.items_fetched,
    itemsIncluded: row.items_included,
    itemsExcluded: row.items_excluded,
    itemsNew: row.items_new,
    itemsDuplicate: row.items_duplicate,
    eventsCreated: row.events_created,
    eventsUpdated: row.events_updated,
    aiSummaries: row.ai_summaries,
    durationMs: row.duration_ms,
    status: row.status,
    error: row.error,
  };
}

function dynamicScores(row: EventJoinedRow, now: Date): { scores: ScoreBreakdown; undercovered: boolean } {
  const scores = applyDynamicScore(
    {
      severity: row.severity,
      urgency: row.urgency,
      urgencyBase: row.urgency_base,
      social: row.social,
      environmental: row.environmental,
      economic: row.economic,
      score: row.score,
    },
    row.last_article_at,
    now,
  );
  return { scores, undercovered: isUndercovered(scores.score, row.coverage_rate, row.expected_media) };
}

type Audit = { polls: Map<string, PollState>; covered: Map<string, Set<string>> };
async function loadAudit(db: SqlDb, now: Date, days = 30): Promise<Audit> {
  const [polls, links] = await Promise.all([
    db.all<PollState & {id: string}>('SELECT id, last_success_at, last_error, last_fetch_at FROM sources'),
    db.all<{event_id: string;source_id: string}>(`SELECT es.event_id, es.source_id FROM event_sources es JOIN events e ON e.id=es.event_id WHERE e.last_article_at>=?`,[windowIso(now,days)]),
  ]);
  const covered=new Map<string,Set<string>>();
  for(const link of links){const set=covered.get(link.event_id)??new Set<string>();set.add(link.source_id);covered.set(link.event_id,set);}
  return {polls:new Map(polls.map(p=>[p.id,p])),covered};
}
function statesFor(row: {id:string;first_seen_at:string;region:string}, audit: Audit, now:Date) {
  return [...NATIONAL_MEDIA,...regionalSourcesOf(row.region)].map(source=>coverageState(Boolean(audit.covered.get(row.id)?.has(source.id)),audit.polls.get(source.id),row.first_seen_at,now));
}
function mapEvent(row: EventJoinedRow, now: Date, audit: Audit): EventSummary {
  const { scores } = dynamicScores(row, now);
  const summary=summarizeCoverage(statesFor(row,audit,now));
  const expected=NATIONAL_MEDIA.length+regionalSourcesOf(row.region).length;
  const undercovered=summary.audited>=Math.max(3,Math.ceil(expected*0.6)) && summary.undetected>0 && isUndercovered(scores.score,summary.rate,summary.audited);
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    summaryMethod: row.summary_method === 'ia' ? 'ia' : 'extractivo',
    summarySources: row.summary_article_count,
    category: (row.category as Category) ?? 'otros',
    region: row.region,
    scope: (row.scope as EventScope) ?? 'nacional',
    firstSeenAt: row.first_seen_at,
    lastSeenAt: row.last_seen_at,
    lastArticleAt: row.last_article_at,
    articleCount: row.article_count,
    mediaCount: summary.covered,
    officialCount: row.official_count,
    expectedMedia: expected,
    auditedMedia: summary.audited,
    undetectedMedia: summary.undetected,
    unknownMedia: summary.unknown,
    coverageRate: summary.rate,
    undercovered,
    scores,
    keywords: parseJsonArray(row.keywords),
    imageUrl: row.image_url,
    imageCredit: row.image_credit,
    topSourceName: row.top_source_name,
    topSourceType: (row.top_source_type as SourceType) ?? null,
    topArticleUrl: row.top_article_url,
  };
}

function mapArticle(row: ArticleJoinedRow): ArticleItem {
  return {
    id: row.id,
    sourceId: row.source_id,
    sourceName: row.source_name,
    sourceShortName: row.source_short_name,
    sourceType: row.source_type,
    title: row.title,
    summary: row.summary,
    url: row.url,
    imageUrl: row.image_url,
    publishedAt: row.published_at,
    author: row.author,
    category: row.category,
  };
}

const ARTICLE_SELECT = `
  SELECT a.id, a.source_id, a.event_id, a.url, a.title, a.summary, a.image_url, a.author, a.category, a.published_at,
         s.name AS source_name, s.short_name AS source_short_name, s.type AS source_type
    FROM articles a JOIN sources s ON s.id = a.source_id
`;

function windowIso(now: Date, days: number): string {
  return new Date(now.getTime() - days * 24 * 3600 * 1000).toISOString();
}

function fold(text: string): string {
  return stripDiacritics(text.toLowerCase());
}

// ───────────────────────────── Stats ─────────────────────────────

async function computeStats(db: SqlDb, now: Date): Promise<PlatformStats> {
  const windowStart = windowIso(now, ANALYSIS_WINDOW_DAYS);
  const dayAgo = windowIso(now, 1);
  const twoHoursAgo = windowIso(now, 2 / 24);
  const [eventAgg, articleAgg, sourceAgg, lastRun, metaRows] = await Promise.all([
    db.first<{ total: number | null; events24: number | null; avg_cov: number | null }>(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN last_article_at >= ? THEN 1 ELSE 0 END) AS events24,
              AVG(coverage_rate) AS avg_cov
         FROM events WHERE last_article_at >= ?`,
      [dayAgo, windowStart],
    ),
    db.first<{ total: number | null; articles24: number | null }>(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN published_at >= ? THEN 1 ELSE 0 END) AS articles24
         FROM articles WHERE published_at >= ?`,
      [dayAgo, windowStart],
    ),
    db.first<{ total: number | null; ok_recent: number | null; active: number | null }>(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN last_success_at >= ? AND last_error IS NULL THEN 1 ELSE 0 END) AS ok_recent,
              SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) AS active
         FROM sources`,
      [twoHoursAgo],
    ),
    db.first<RunRow>(`SELECT * FROM ingestion_runs WHERE finished_at IS NOT NULL ORDER BY started_at DESC LIMIT 1`),
    db.all<{ value: string }>(`SELECT value FROM meta WHERE key IN ('last_ingest_at')`),
  ]);
  const regionRows = await db.all<{ region: string }>(
    `SELECT DISTINCT region FROM events WHERE last_article_at >= ? AND region <> 'Nacional'`,
    [windowStart],
  );
  void metaRows;
  return {
    events: Number(eventAgg?.total ?? 0),
    events24h: Number(eventAgg?.events24 ?? 0),
    articles: Number(articleAgg?.total ?? 0),
    articles24h: Number(articleAgg?.articles24 ?? 0),
    sourcesTotal: SOURCES.length,
    sourcesActive: Number(sourceAgg?.active ?? 0),
    sourcesOkLastCycle: Number(sourceAgg?.ok_recent ?? 0),
    mediaSources: SOURCES.filter((s) => s.type !== 'oficial').length,
    officialSources: OFFICIAL_SOURCES.length,
    regionsCovered: regionRows.length,
    avgCoverageRate: Number(eventAgg?.avg_cov ?? 0),
    lastIngestAt: lastRun?.finished_at ?? lastRun?.started_at ?? null,
    lastIngestStatus: lastRun?.status ?? null,
    historyDays: HISTORY_DAYS,
    windowDays: ANALYSIS_WINDOW_DAYS,
  };
}

function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12));
  return new Intl.DateTimeFormat('es-CL', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })
    .format(date)
    .replace(/\./g, '')
    .replace(/\s+/g, ' ');
}

async function getDaily(db: SqlDb, now: Date): Promise<DailyStat[]> {
  const days: string[] = [];
  for (let i = HISTORY_DAYS - 1; i >= 0; i--) {
    const iso = new Date(now.getTime() - i * 24 * 3600 * 1000).toISOString();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Santiago',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(iso));
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    days.push(`${get('year')}-${get('month')}-${get('day')}`);
  }
  const since = days[0];
  const rows = await db.all<{ day: string; events: number; articles: number; avg_coverage: number; media_covering: number }>(
    `SELECT * FROM daily_stats WHERE day >= ? ORDER BY day ASC`,
    [since],
  );
  const byDay = new Map(rows.map((r) => [r.day, r]));
  return [...new Set(days)].map((day) => {
    const row = byDay.get(day);
    return {
      day,
      label: dayLabel(day),
      events: row?.events ?? 0,
      articles: row?.articles ?? 0,
      avgCoverage: row?.avg_coverage ?? 0,
      mediaCovering: row?.media_covering ?? 0,
    };
  });
}

async function getCategoryCoverage(db: SqlDb, now: Date): Promise<CategoryCoverage[]> {
  const rows = await db.all<{ category: string; events: number; articles: number; avg_coverage: number }>(
    `SELECT category, COUNT(*) AS events, SUM(article_count) AS articles, AVG(coverage_rate) AS avg_coverage
       FROM events WHERE last_article_at >= ? GROUP BY category`,
    [windowIso(now, ANALYSIS_WINDOW_DAYS)],
  );
  return rows
    .filter((r) => r.category in CATEGORY_LABELS)
    .map((r) => ({
      category: r.category as Category,
      label: CATEGORY_LABELS[r.category as Category],
      events: r.events,
      articles: Number(r.articles ?? 0),
      avgCoverage: r.avg_coverage ?? 0,
    }))
    .sort((a, b) => b.events - a.events || a.label.localeCompare(b.label));
}

async function getRankedEvents(db: SqlDb, now: Date, windowDays = ANALYSIS_WINDOW_DAYS): Promise<EventSummary[]> {
  const [rows,audit] = await Promise.all([db.all<EventJoinedRow>(`${EVENT_SELECT} WHERE e.last_article_at >= ?`, [windowIso(now, windowDays)]),loadAudit(db,now,windowDays)]);
  return rows
    .map((row) => mapEvent(row, now, audit))
    .sort((a, b) => b.scores.score - a.scores.score || b.scores.urgency - a.scores.urgency || b.articleCount - a.articleCount);
}

// ───────────────────────────── Overview ─────────────────────────────

export async function getOverview(db: SqlDb, now = new Date()): Promise<OverviewResponse> {
  const generatedAt = now.toISOString();
  const [stats, daily, categoryCoverage, ranked, lastRunRow, latestRows] = await Promise.all([
    computeStats(db, now),
    getDaily(db, now),
    getCategoryCoverage(db, now),
    getRankedEvents(db, now),
    db.first<RunRow>(`SELECT * FROM ingestion_runs WHERE finished_at IS NOT NULL ORDER BY started_at DESC LIMIT 1`),
    db.all<ArticleJoinedRow>(
      `${ARTICLE_SELECT} WHERE a.published_at >= ? ORDER BY a.published_at DESC LIMIT 24`,
      [windowIso(now, ANALYSIS_WINDOW_DAYS)],
    ),
  ]);

  // Hero: 5 acontecimientos más relevantes de las últimas 72 horas, priorizando que tengan fotografía.
  const recent = ranked.filter((e) => new Date(e.lastArticleAt).getTime() >= now.getTime() - 72 * 3600 * 1000);
  const hero: EventSummary[] = [];
  for (const event of recent) {
    if (hero.length >= 5) break;
    if (event.imageUrl && !hero.some((h) => h.id === event.id)) hero.push(event);
  }
  for (const event of recent) {
    if (hero.length >= 5) break;
    if (!hero.some((h) => h.id === event.id)) hero.push(event);
  }
  if (hero.length < 5) {
    for (const event of ranked) {
      if (hero.length >= 5) break;
      if (!hero.some((h) => h.id === event.id)) hero.push(event);
    }
  }
  hero.sort((a, b) => b.scores.score - a.scores.score);

  const latestArticles = latestRows.map(mapArticle);
  // Prioriza notas con imagen para la portada, sin alterar el orden cronológico.
  const withImage = latestArticles.filter((a) => a.imageUrl);
  const latest = [...withImage, ...latestArticles.filter((a) => !a.imageUrl)].slice(0, 9);

  return {
    generatedAt,
    stats,
    hero,
    ranking: ranked.slice(0, 30),
    undercovered: ranked.filter((e) => e.undercovered).slice(0, 6),
    latestArticles: latest,
    daily,
    categoryCoverage,
    lastRun: lastRunRow ? toRun(lastRunRow) : null,
    regions: [...REGIONS],
    categories: (Object.keys(CATEGORY_LABELS) as Category[]).map((id) => ({ id, label: CATEGORY_LABELS[id] })),
  };
}

// ───────────────────────────── Listado de eventos ─────────────────────────────

export interface ListEventsParams {
  category?: string | null;
  region?: string | null;
  q?: string | null;
  sort?: string | null;
  undercovered?: boolean;
  windowDays?: number;
  limit?: number;
  offset?: number;
}

export async function listEvents(db: SqlDb, params: ListEventsParams, now = new Date()): Promise<EventsResponse> {
  const windowDays = Math.min(30, Math.max(1, params.windowDays ?? ANALYSIS_WINDOW_DAYS));
  let events = await getRankedEvents(db, now, windowDays);
  if (params.category) events = events.filter((e) => e.category === params.category);
  if (params.region) events = events.filter((e) => e.region === params.region);
  if (params.undercovered) events = events.filter((e) => e.undercovered);
  if (params.q) {
    const needle = fold(params.q.trim());
    if (needle) {
      events = events.filter((e) => {
        const haystack = fold(`${e.title} ${e.summary} ${e.keywords.join(' ')} ${e.region} ${CATEGORY_LABELS[e.category]}`);
        return haystack.includes(needle);
      });
    }
  }
  switch (params.sort) {
    case 'urgency':
      events.sort((a, b) => b.scores.urgency - a.scores.urgency || b.scores.score - a.scores.score);
      break;
    case 'severity':
      events.sort((a, b) => b.scores.severity - a.scores.severity || b.scores.score - a.scores.score);
      break;
    case 'recent':
      events.sort((a, b) => new Date(b.lastArticleAt).getTime() - new Date(a.lastArticleAt).getTime());
      break;
    case 'coverage':
      events.sort((a, b) => a.coverageRate - b.coverageRate || b.scores.score - a.scores.score);
      break;
    case 'articles':
      events.sort((a, b) => b.articleCount - a.articleCount || b.scores.score - a.scores.score);
      break;
    default:
      break;
  }
  const total = events.length;
  const offset = Math.max(0, params.offset ?? 0);
  const limit = Math.min(100, Math.max(1, params.limit ?? 30));
  return { generatedAt: now.toISOString(), total, events: events.slice(offset, offset + limit) };
}

// ───────────────────────────── Detalle de evento ─────────────────────────────

async function findEventRow(db: SqlDb, idOrSlug: string): Promise<EventJoinedRow | null> {
  return db.first<EventJoinedRow>(`${EVENT_SELECT} WHERE e.id = ? OR e.slug = ? LIMIT 1`, [idOrSlug, idOrSlug]);
}

function formatSantiagoTime(iso: string, withDate: boolean): string {
  const date = new Date(iso);
  const options: Intl.DateTimeFormatOptions = withDate
    ? { timeZone: 'America/Santiago', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }
    : { timeZone: 'America/Santiago', hour: '2-digit', minute: '2-digit', hour12: false };
  return new Intl.DateTimeFormat('es-CL', options)
    .format(date)
    .replace(/\./g, '')
    .replace(/,?\s+/g, ' ')
    .replace(/\b(\d{1,2}) (\w{3})/, '$1 $2')
    .trim();
}

function buildSeries(articles: ArticleJoinedRow[], firstAt: string, lastAt: string): SeriesPoint[] {
  if (articles.length === 0) return [];
  const firstMs = new Date(firstAt).getTime();
  const lastMs = new Date(lastAt).getTime();
  const span = Math.max(0, lastMs - firstMs);
  const hour = 3600000;
  let bucketMs = 30 * 60000;
  if (span > 7 * 24 * hour) bucketMs = 12 * hour;
  else if (span > 96 * hour) bucketMs = 8 * hour;
  else if (span > 48 * hour) bucketMs = 4 * hour;
  else if (span > 24 * hour) bucketMs = 2 * hour;
  else if (span > 6 * hour) bucketMs = 1 * hour;

  // Primer artículo por fuente (para cobertura acumulada de fuentes distintas).
  const firstBySource = new Map<string, { at: number; type: SourceType }>();
  for (const article of articles) {
    const at = new Date(article.published_at).getTime();
    const existing = firstBySource.get(article.source_id);
    if (!existing || at < existing.at) firstBySource.set(article.source_id, { at, type: article.source_type });
  }
  const start = Math.floor(firstMs / bucketMs) * bucketMs;
  const points: SeriesPoint[] = [];
  const withDate = span > 24 * hour;
  let cursor = start + bucketMs;
  let guard = 0;
  while (cursor <= lastMs + bucketMs && guard < 200) {
    guard += 1;
    let nacional = 0;
    let regional = 0;
    let oficial = 0;
    for (const entry of firstBySource.values()) {
      if (entry.at <= cursor) {
        if (entry.type === 'nacional') nacional += 1;
        else if (entry.type === 'regional') regional += 1;
        else oficial += 1;
      }
    }
    const pointTime = Math.min(cursor, lastMs);
    points.push({
      time: new Date(cursor).toISOString(),
      label: formatSantiagoTime(new Date(pointTime).toISOString(), withDate),
      total: nacional + regional + oficial,
      nacional,
      regional,
      oficial,
    });
    if (cursor >= lastMs) break;
    cursor += bucketMs;
  }
  return points;
}

function buildCoverage(
  event: EventSummary,
  articles: ArticleJoinedRow[],
  audit: Audit, now: Date,
): { coverage: CoverageRow[]; coverageSummary: CoverageSummary; series: SeriesPoint[] } {
  const firstMs = new Date(event.firstSeenAt).getTime();
  const bySource = new Map<string, ArticleJoinedRow[]>();
  for (const article of articles) {
    const group = bySource.get(article.source_id) ?? [];
    group.push(article);
    bySource.set(article.source_id, group);
  }
  const expected = [...NATIONAL_MEDIA, ...regionalSourcesOf(event.region)];
  const expectedIds = new Set(expected.map((s) => s.id));

  const makeRow = (sourceId: string, isExpected: boolean): CoverageRow | null => {
    const source = SOURCE_BY_ID[sourceId];
    if (!source) return null;
    const group = bySource.get(sourceId) ?? [];
    const first = group[0] ?? null;
    const last = group[group.length - 1] ?? null;
    return {
      sourceId,
      name: source.name,
      shortName: source.shortName,
      type: source.type,
      region: source.region,
      expected: isExpected,
      covered: group.length > 0,
      status: coverageState(group.length>0,audit.polls.get(sourceId),event.firstSeenAt,now),
      articleCount: group.length,
      firstArticleAt: first?.published_at ?? null,
      lastArticleAt: last?.published_at ?? null,
      delayMinutes: first ? Math.max(0, Math.round((new Date(first.published_at).getTime() - firstMs) / 60000)) : null,
      topArticleTitle: first?.title ?? null,
      topArticleUrl: first?.url ?? null,
      topArticlePublishedAt: first?.published_at ?? null,
    };
  };

  const coverage: CoverageRow[] = [];
  for (const source of expected) {
    const row = makeRow(source.id, true);
    if (row) coverage.push(row);
  }
  const additionalIds = [...bySource.keys()].filter((id) => !expectedIds.has(id));
  additionalIds.sort((a, b) => {
    const sa = SOURCE_BY_ID[a];
    const sb = SOURCE_BY_ID[b];
    const order: Record<string, number> = { regional: 0, oficial: 1, nacional: 2 };
    return (order[sa?.type ?? ''] ?? 3) - (order[sb?.type ?? ''] ?? 3) || (sa?.name ?? a).localeCompare(sb?.name ?? b);
  });
  for (const sourceId of additionalIds) {
    const row = makeRow(sourceId, false);
    if (row) coverage.push(row);
  }

  const expectedRows = coverage.filter((r) => r.expected);
  const coveringExpected = expectedRows.filter((r) => r.covered);
  const delays = coveringExpected.map((r) => r.delayMinutes ?? 0).sort((a, b) => a - b);
  const medianDelay =
    delays.length === 0
      ? null
      : delays.length % 2 === 1
        ? delays[Math.floor(delays.length / 2)]
        : Math.round((delays[delays.length / 2 - 1] + delays[delays.length / 2]) / 2);
  const meanDelay = delays.length === 0 ? null : Math.round(delays.reduce((s, d) => s + d, 0) / delays.length);

  const regionalExpectedRows = expectedRows.filter((r) => r.type === 'regional');
  const nationalRows = expectedRows.filter((r) => r.type === 'nacional');
  const additionalRegional = coverage.filter((r) => !r.expected && r.type === 'regional' && r.covered);
  const officialCovering = OFFICIAL_SOURCES.filter((s) => (bySource.get(s.id)?.length ?? 0) > 0).length;

  const types: SourceType[] = ['nacional', 'regional', 'oficial'];
  const articlesByType = types.map((type) => {
    const sourceIds = new Set(articles.filter((a) => a.source_type === type).map((a) => a.source_id));
    return {
      type,
      sources: sourceIds.size,
      articles: articles.filter((a) => a.source_type === type).length,
    };
  });

  const coverageSummary: CoverageSummary = {
    expected: expectedRows.length,
    covering: coveringExpected.length,
    silent: expectedRows.filter(r=>r.status==='undetected').length,
    unknown: expectedRows.filter(r=>!r.covered && r.status!=='undetected').length,
    audited: expectedRows.filter(r=>r.covered || r.status==='undetected').length,
    officialCovering,
    officialTotal: OFFICIAL_SOURCES.length,
    medianDelayMinutes: medianDelay,
    meanDelayMinutes: meanDelay,
    firstPublicationAt: event.firstSeenAt,
    lastPublicationAt: event.lastArticleAt,
    nationalCovering: nationalRows.filter((r) => r.covered).length,
    nationalTotal: nationalRows.length,
    regionalCovering: regionalExpectedRows.filter((r) => r.covered).length,
    regionalExpected: regionalExpectedRows.length,
    regionalAdditionalCovering: additionalRegional.length,
    articlesByType,
  };

  return { coverage, coverageSummary, series: buildSeries(articles, event.firstSeenAt, event.lastArticleAt) };
}

export async function getEventDetail(db: SqlDb, idOrSlug: string, now = new Date()): Promise<EventDetail | null> {
  const row = await findEventRow(db, idOrSlug);
  if (!row) return null;
  const audit = await loadAudit(db,now,30);
  const event = mapEvent(row, now, audit);
  const articleRows = await db.all<ArticleJoinedRow>(
    `${ARTICLE_SELECT} WHERE a.event_id = ? ORDER BY a.published_at ASC, a.created_at ASC`,
    [row.id],
  );
  const articles = articleRows.map(mapArticle);
  const { coverage, coverageSummary, series } = buildCoverage(event, articleRows,audit,now);
  return {
    ...event,
    articles,
    coverage,
    coverageSummary,
    series,
    summaryArticleIds: parseJsonArray(row.summary_article_ids),
    officialCovered: coverageSummary.officialCovering > 0,
  };
}

// ───────────────────────────── Cronología ─────────────────────────────

export async function getTimeline(db: SqlDb, idOrSlug: string | null, now = new Date()): Promise<TimelineResponse> {
  let row: EventJoinedRow | null = null;
  if (idOrSlug) {
    row = await findEventRow(db, idOrSlug);
  } else {
    const ranked = await getRankedEvents(db, now);
    if (ranked.length > 0) row = await findEventRow(db, ranked[0].id);
  }
  if (!row) return { event: null, entries: [], firstPublicationAt: null, lastPublicationAt: null };
  const audit = await loadAudit(db,now,30);
  const event = mapEvent(row, now, audit);
  const articleRows = await db.all<ArticleJoinedRow>(
    `${ARTICLE_SELECT} WHERE a.event_id = ? ORDER BY a.published_at ASC, a.created_at ASC`,
    [row.id],
  );
  const firstMs = new Date(event.firstSeenAt).getTime();
  const seenSources = new Set<string>();
  const entries: TimelineEntry[] = [];
  for (let index = 0; index < articleRows.length && index < 600; index++) {
    const article = articleRows[index];
    const isFirstEver = index === 0;
    let kind: TimelineEntry['kind'] = 'article';
    if (isFirstEver) kind = 'first_publication';
    else if (!seenSources.has(article.source_id)) {
      kind = article.source_type === 'oficial' ? 'official_join' : 'source_join';
    }
    seenSources.add(article.source_id);
    entries.push({
      id: article.id,
      kind,
      eventId: event.id,
      eventSlug: event.slug,
      eventTitle: event.title,
      sourceId: article.source_id,
      sourceName: article.source_name,
      sourceShortName: article.source_short_name,
      sourceType: article.source_type,
      title: article.title,
      url: article.url,
      publishedAt: article.published_at,
      delayMinutes: Math.max(0, Math.round((new Date(article.published_at).getTime() - firstMs) / 60000)),
      isFirstEver,
    });
  }
  return {
    event,
    entries,
    firstPublicationAt: event.firstSeenAt,
    lastPublicationAt: event.lastArticleAt,
  };
}

// ───────────────────────────── Fuentes ─────────────────────────────

interface SourceRow {
  id: string;
  active: number;
  last_fetch_at: string | null;
  last_success_at: string | null;
  last_status: number | null;
  last_error: string | null;
  last_items: number;
  total_items: number;
  avg_latency_ms: number | null;
  stored_articles: number | null;
  covered_events: number | null;
}

export async function getSources(db: SqlDb, now = new Date()): Promise<SourcesResponse> {
  const rows = await db.all<SourceRow>(
    `SELECT s.id, s.active, s.last_fetch_at, s.last_success_at, s.last_status, s.last_error, s.last_items, s.total_items,
            s.avg_latency_ms,
            (SELECT COUNT(*) FROM articles a WHERE a.source_id = s.id) AS stored_articles,
            (SELECT COUNT(*) FROM event_sources es WHERE es.source_id = s.id) AS covered_events
       FROM sources s`,
  );
  const byId = new Map(rows.map((r) => [r.id, r]));
  const sources: SourceStatus[] = SOURCES.map((definition) => {
    const row = byId.get(definition.id);
    const lastSuccessMs = row?.last_success_at ? new Date(row.last_success_at).getTime() : 0;
    let statusLabel: SourceStatus['statusLabel'];
    if (!row || !row.last_fetch_at) statusLabel = 'sin_datos';
    else if (row.active === 0) statusLabel = 'inactiva';
    else if (row.last_error) statusLabel = 'degradada';
    else if (now.getTime() - lastSuccessMs <= 24 * 3600 * 1000) statusLabel = 'operativa';
    else statusLabel = 'inactiva';
    return {
      ...definition,
      active: row ? row.active === 1 : true,
      lastFetchAt: row?.last_fetch_at ?? null,
      lastSuccessAt: row?.last_success_at ?? null,
      lastStatus: row?.last_status ?? null,
      lastError: row?.last_error ?? null,
      lastItems: row?.last_items ?? 0,
      totalItems: row?.total_items ?? 0,
      avgLatencyMs: row?.avg_latency_ms ?? null,
      storedArticles: row?.stored_articles ?? 0,
      coveredEvents: row?.covered_events ?? 0,
      statusLabel,
    };
  });

  const types: SourceType[] = ['nacional', 'regional', 'oficial'];
  const kinds: Array<SourceStatus['feedKind']> = ['rss', 'sitemap_news', 'html'];
  return {
    generatedAt: now.toISOString(),
    sources,
    summary: {
      total: sources.length,
      active: sources.filter((s) => s.active).length,
      operational: sources.filter((s) => s.statusLabel === 'operativa').length,
      degraded: sources.filter((s) => s.statusLabel === 'degradada').length,
      noData: sources.filter((s) => s.statusLabel === 'sin_datos' || s.statusLabel === 'inactiva').length,
      byType: types.map((type) => ({
        type,
        total: sources.filter((s) => s.type === type).length,
        operational: sources.filter((s) => s.type === type && s.statusLabel === 'operativa').length,
      })),
      byKind: kinds.map((kind) => ({ kind, total: sources.filter((s) => s.feedKind === kind).length })),
    },
  };
}

// ───────────────────────────── Estadísticas ─────────────────────────────

export async function getStats(db: SqlDb, now = new Date()): Promise<StatsResponse> {
  const generatedAt = now.toISOString();
  const windowStart = windowIso(now, ANALYSIS_WINDOW_DAYS);
  const [stats, daily, categoryCoverage, runRows, eventRows, topRows] = await Promise.all([
    computeStats(db, now),
    getDaily(db, now),
    getCategoryCoverage(db, now),
    db.all<RunRow>(`SELECT * FROM ingestion_runs WHERE finished_at IS NOT NULL ORDER BY started_at DESC LIMIT 12`),
    db.all<{ coverage_rate: number }>(`SELECT coverage_rate FROM events WHERE last_article_at >= ?`, [windowStart]),
    db.all<{ source_id: string; articles: number; events: number }>(
      `SELECT a.source_id, COUNT(*) AS articles, COUNT(DISTINCT a.event_id) AS events
         FROM articles a WHERE a.published_at >= ? GROUP BY a.source_id ORDER BY articles DESC LIMIT 14`,
      [windowStart],
    ),
  ]);

  const buckets = [
    { bucket: '0–20%', min: 0, max: 0.2 },
    { bucket: '20–40%', min: 0.2, max: 0.4 },
    { bucket: '40–60%', min: 0.4, max: 0.6 },
    { bucket: '60–80%', min: 0.6, max: 0.8 },
    { bucket: '80–100%', min: 0.8, max: 1.0001 },
  ];
  const coverageDistribution = buckets.map((b) => ({
    bucket: b.bucket,
    events: eventRows.filter((e) => e.coverage_rate >= b.min && e.coverage_rate < b.max).length,
  }));

  const topSources = topRows
    .map((row) => {
      const source = SOURCE_BY_ID[row.source_id];
      return {
        sourceId: row.source_id,
        name: source?.name ?? row.source_id,
        shortName: source?.shortName ?? row.source_id,
        type: (source?.type ?? 'nacional') as SourceType,
        articles: row.articles,
        events: row.events,
      };
    })
    .filter((s) => Boolean(SOURCE_BY_ID[s.sourceId]));

  return {
    generatedAt,
    stats,
    daily,
    categoryCoverage,
    runs: runRows.map(toRun),
    coverageDistribution,
    topSources,
  };
}

// ───────────────────────────── Observatorio ─────────────────────────────

export async function getObservatory(db: SqlDb, now = new Date(), limit = 12): Promise<ObservatoryResponse> {
  const ranked = await getRankedEvents(db, now);
  const events = ranked.slice(0, Math.min(20, Math.max(4, limit)));
  const ids = events.map((e) => e.id);
  const cells: ObservatoryResponse['cells'] = {};
  for (const event of events) cells[event.id] = {};
  if (ids.length > 0) {
    const placeholders = ids.map(() => '?').join(',');
    const rows = await db.all<{ event_id: string; source_id: string; count: number; first_at: string }>(
      `SELECT event_id, source_id, COUNT(*) AS count, MIN(published_at) AS first_at
         FROM articles WHERE event_id IN (${placeholders}) GROUP BY event_id, source_id`,
      ids,
    );
    const eventById = new Map(events.map((e) => [e.id, e]));
    for (const row of rows) {
      if (!(row.event_id in cells)) continue;
      const event = eventById.get(row.event_id);
      if (!event) continue;
      cells[row.event_id][row.source_id] = {
        count: row.count,
        firstArticleAt: row.first_at,
        delayMinutes: Math.max(0, Math.round((new Date(row.first_at).getTime() - new Date(event.firstSeenAt).getTime()) / 60000)),
      };
    }
  }

  let coveredPairs = 0;
  let delaySum = 0;
  const sourceDelay = new Map<string, { sum: number; count: number }>();
  for (const event of events) {
    for (const source of NATIONAL_MEDIA) {
      const cell = cells[event.id]?.[source.id];
      if (cell) {
        coveredPairs += 1;
        delaySum += cell.delayMinutes;
        const agg = sourceDelay.get(source.id) ?? { sum: 0, count: 0 };
        agg.sum += cell.delayMinutes;
        agg.count += 1;
        sourceDelay.set(source.id, agg);
      }
    }
  }
  const audit=await loadAudit(db,now,ANALYSIS_WINDOW_DAYS);
  const states: ObservatoryResponse['states']={};
  let silentPairs=0,unknownPairs=0;
  for(const event of events){
    states[event.id]={};
    for(const source of NATIONAL_MEDIA){
      const status=coverageState(Boolean(cells[event.id]?.[source.id]),audit.polls.get(source.id),event.firstSeenAt,now);
      states[event.id][source.id]=status;
      if(status==='undetected') silentPairs++; else if(status!=='covered') unknownPairs++;
    }
  }
  let fastestSource: { name: string; avgDelayMinutes: number } | null = null;
  for (const [sourceId, agg] of sourceDelay) {
    if (agg.count < 2) continue;
    const avg = Math.round(agg.sum / agg.count);
    if (!fastestSource || avg < fastestSource.avgDelayMinutes) {
      fastestSource = { name: SOURCE_BY_ID[sourceId]?.shortName ?? sourceId, avgDelayMinutes: avg };
    }
  }
  const avgCoverage = events.length > 0 ? events.reduce((s, e) => s + e.coverageRate, 0) / events.length : 0;

  return {
    generatedAt: now.toISOString(),
    sources: NATIONAL_MEDIA.map((s) => ({ id: s.id, name: s.name, shortName: s.shortName, type: s.type, region: s.region })),
    events,
    cells,
    states,
    undercovered: ranked.filter((e) => e.undercovered).slice(0, 8),
    summary: {
      events: events.length,
      avgCoverage: Math.round(avgCoverage * 10000) / 10000,
      coveredPairs,
      silentPairs,
      unknownPairs,
      fastestSource,
    },
  };
}

// ───────────────────────────── Salud ─────────────────────────────

export async function getHealth(db: SqlDb, aiEnabled: boolean, now = new Date()): Promise<HealthResponse> {
  try {
    const row = await db.first<{ events: number; articles: number }>(
      `SELECT (SELECT COUNT(*) FROM events) AS events, (SELECT COUNT(*) FROM articles) AS articles`,
    );
    const lastRun = await db.first<{ finished_at: string | null }>(
      `SELECT finished_at FROM ingestion_runs WHERE finished_at IS NOT NULL ORDER BY started_at DESC LIMIT 1`,
    );
    return {
      ok: true,
      database: true,
      events: row?.events ?? 0,
      articles: row?.articles ?? 0,
      lastIngestAt: lastRun?.finished_at ?? null,
      aiEnabled,
      time: now.toISOString(),
    };
  } catch {
    return {
      ok: false,
      database: false,
      events: 0,
      articles: 0,
      lastIngestAt: null,
      aiEnabled,
      time: now.toISOString(),
    };
  }
}

export const QUERY_CONSTANTS = {
  ANALYSIS_WINDOW_DAYS,
  CLUSTER_WINDOW_DAYS,
  HISTORY_DAYS,
  CATEGORY_COLORS,
  TYPE_LABELS,
};

export function stableHash(input: string): string {
  return hashId(input);
}
