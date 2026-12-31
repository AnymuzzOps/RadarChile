import type { CoverageState } from './coverage';
export type SourceType = 'nacional' | 'regional' | 'oficial';
export type FeedKind = 'rss' | 'sitemap_news' | 'html';

export interface SourceDefinition {
  id: string;
  name: string;
  shortName: string;
  type: SourceType;
  region: string | null;
  homepage: string;
  feedUrl: string;
  feedKind: FeedKind;
  /** Regex aplicada a URLs absolutas cuando feedKind === 'html'. */
  includePattern?: string;
  /** Regex de exclusión aplicada antes de hidratar una nota. */
  excludePattern?: string;
  /** Máximo de notas consideradas por ciclo para esta fuente. */
  maxItems?: number;
  description: string;
  verifiedAt: string;
}

export type Category =
  | 'ambiente'
  | 'emergencia'
  | 'politica'
  | 'economia'
  | 'justicia'
  | 'salud'
  | 'educacion'
  | 'seguridad'
  | 'sociedad'
  | 'ciencia'
  | 'cultura'
  | 'internacional'
  | 'otros';

export type EventScope = 'nacional' | 'regional' | 'local';

export interface ScoreBreakdown {
  severity: number;
  urgency: number;
  social: number;
  environmental: number;
  economic: number;
  score: number;
}

export interface ArticleItem {
  id: string;
  sourceId: string;
  sourceName: string;
  sourceShortName: string;
  sourceType: SourceType;
  title: string;
  summary: string;
  url: string;
  imageUrl: string | null;
  publishedAt: string;
  author: string | null;
  category: string;
}

export interface EventSummary {
  id: string;
  slug: string;
  title: string;
  summary: string;
  summaryMethod: 'extractivo' | 'ia';
  summarySources: number;
  category: Category;
  region: string;
  scope: EventScope;
  firstSeenAt: string;
  lastSeenAt: string;
  lastArticleAt: string;
  articleCount: number;
  mediaCount: number;
  officialCount: number;
  expectedMedia: number;
  auditedMedia: number;
  undetectedMedia: number;
  unknownMedia: number;
  coverageRate: number;
  undercovered: boolean;
  scores: ScoreBreakdown;
  keywords: string[];
  imageUrl: string | null;
  imageCredit: string | null;
  topSourceName: string | null;
  topSourceType: SourceType | null;
  topArticleUrl: string | null;
}

export interface CoverageRow {
  sourceId: string;
  name: string;
  shortName: string;
  type: SourceType;
  region: string | null;
  expected: boolean;
  covered: boolean;
  status: CoverageState;
  articleCount: number;
  firstArticleAt: string | null;
  lastArticleAt: string | null;
  delayMinutes: number | null;
  topArticleTitle: string | null;
  topArticleUrl: string | null;
  topArticlePublishedAt: string | null;
}

export interface CoverageSummary {
  expected: number;
  covering: number;
  silent: number;
  unknown: number;
  audited: number;
  officialCovering: number;
  officialTotal: number;
  medianDelayMinutes: number | null;
  meanDelayMinutes: number | null;
  firstPublicationAt: string;
  lastPublicationAt: string;
  nationalCovering: number;
  nationalTotal: number;
  regionalCovering: number;
  regionalExpected: number;
  regionalAdditionalCovering: number;
  articlesByType: Array<{ type: SourceType; sources: number; articles: number }>;
}

export interface SeriesPoint {
  time: string;
  label: string;
  total: number;
  nacional: number;
  regional: number;
  oficial: number;
}

export interface EventDetail extends EventSummary {
  articles: ArticleItem[];
  coverage: CoverageRow[];
  coverageSummary: CoverageSummary;
  series: SeriesPoint[];
  summaryArticleIds: string[];
  officialCovered: boolean;
}

export interface TimelineEntry {
  id: string;
  kind: 'first_publication' | 'source_join' | 'official_join' | 'article';
  eventId: string;
  eventSlug: string;
  eventTitle: string;
  sourceId: string;
  sourceName: string;
  sourceShortName: string;
  sourceType: SourceType;
  title: string;
  url: string;
  publishedAt: string;
  delayMinutes: number;
  isFirstEver: boolean;
}

export interface TimelineResponse {
  event: EventSummary | null;
  entries: TimelineEntry[];
  firstPublicationAt: string | null;
  lastPublicationAt: string | null;
}

export interface DailyStat {
  day: string;
  label: string;
  events: number;
  articles: number;
  avgCoverage: number;
  mediaCovering: number;
}

export interface IngestionRun {
  id: string;
  startedAt: string;
  finishedAt: string | null;
  trigger: string;
  shardIndex: number | null;
  shardCount: number | null;
  sourcesOk: number;
  sourcesFailed: number;
  itemsFetched: number;
  itemsIncluded: number;
  itemsExcluded: number;
  itemsNew: number;
  itemsDuplicate: number;
  eventsCreated: number;
  eventsUpdated: number;
  aiSummaries: number;
  durationMs: number;
  status: string;
  error: string | null;
}

export interface PlatformStats {
  events: number;
  events24h: number;
  articles: number;
  articles24h: number;
  sourcesTotal: number;
  sourcesActive: number;
  sourcesOkLastCycle: number;
  mediaSources: number;
  officialSources: number;
  regionsCovered: number;
  avgCoverageRate: number;
  lastIngestAt: string | null;
  lastIngestStatus: string | null;
  historyDays: number;
  windowDays: number;
}

export interface CategoryCoverage {
  category: Category;
  label: string;
  events: number;
  articles: number;
  avgCoverage: number;
}

export interface OverviewResponse {
  generatedAt: string;
  stats: PlatformStats;
  hero: EventSummary[];
  ranking: EventSummary[];
  undercovered: EventSummary[];
  latestArticles: ArticleItem[];
  daily: DailyStat[];
  categoryCoverage: CategoryCoverage[];
  lastRun: IngestionRun | null;
  regions: string[];
  categories: Array<{ id: Category; label: string }>;
}

export interface EventsResponse {
  generatedAt: string;
  total: number;
  events: EventSummary[];
}

export interface SourceStatus extends SourceDefinition {
  active: boolean;
  lastFetchAt: string | null;
  lastSuccessAt: string | null;
  lastStatus: number | null;
  lastError: string | null;
  lastItems: number;
  totalItems: number;
  avgLatencyMs: number | null;
  storedArticles: number;
  coveredEvents: number;
  statusLabel: 'operativa' | 'degradada' | 'sin_datos' | 'inactiva';
}

export interface SourcesResponse {
  generatedAt: string;
  sources: SourceStatus[];
  summary: {
    total: number;
    active: number;
    operational: number;
    degraded: number;
    noData: number;
    byType: Array<{ type: SourceType; total: number; operational: number }>;
    byKind: Array<{ kind: FeedKind; total: number }>;
  };
}

export interface StatsResponse {
  generatedAt: string;
  stats: PlatformStats;
  daily: DailyStat[];
  categoryCoverage: CategoryCoverage[];
  runs: IngestionRun[];
  coverageDistribution: Array<{ bucket: string; events: number }>;
  topSources: Array<{ sourceId: string; name: string; shortName: string; type: SourceType; articles: number; events: number }>;
}

export interface HealthResponse {
  ok: boolean;
  database: boolean;
  events: number;
  articles: number;
  lastIngestAt: string | null;
  aiEnabled: boolean;
  time: string;
}

export interface ObservatoryCell {
  count: number;
  firstArticleAt: string;
  delayMinutes: number;
}

export interface ObservatoryResponse {
  generatedAt: string;
  sources: Array<{ id: string; name: string; shortName: string; type: SourceType; region: string | null }>;
  events: EventSummary[];
  cells: Record<string, Record<string, ObservatoryCell>>;
  states: Record<string, Record<string, CoverageState>>;
  undercovered: EventSummary[];
  summary: {
    events: number;
    avgCoverage: number;
    coveredPairs: number;
    silentPairs: number;
    unknownPairs: number;
    fastestSource: { name: string; avgDelayMinutes: number } | null;
  };
}

export interface ApiError {
  error: string;
  detail?: string;
}
