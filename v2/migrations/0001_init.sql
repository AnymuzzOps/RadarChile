-- Radar Chile · esquema inicial (D1 / SQLite)
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('nacional', 'regional', 'oficial')),
  region TEXT,
  homepage TEXT NOT NULL,
  feed_url TEXT NOT NULL,
  feed_kind TEXT NOT NULL CHECK (feed_kind IN ('rss', 'sitemap_news', 'html')),
  active INTEGER NOT NULL DEFAULT 1,
  last_fetch_at TEXT,
  last_success_at TEXT,
  last_status INTEGER,
  last_error TEXT,
  last_items INTEGER NOT NULL DEFAULT 0,
  total_items INTEGER NOT NULL DEFAULT 0,
  avg_latency_ms INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  summary_method TEXT NOT NULL DEFAULT 'extractivo' CHECK (summary_method IN ('extractivo', 'ia')),
  summary_article_ids TEXT NOT NULL DEFAULT '[]',
  summary_article_count INTEGER NOT NULL DEFAULT 0,
  summary_updated_at TEXT,
  category TEXT NOT NULL DEFAULT 'otros',
  region TEXT NOT NULL DEFAULT 'Nacional',
  scope TEXT NOT NULL DEFAULT 'nacional' CHECK (scope IN ('nacional', 'regional', 'local')),
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  last_article_at TEXT NOT NULL,
  article_count INTEGER NOT NULL DEFAULT 0,
  media_count INTEGER NOT NULL DEFAULT 0,
  official_count INTEGER NOT NULL DEFAULT 0,
  expected_media INTEGER NOT NULL DEFAULT 0,
  coverage_rate REAL NOT NULL DEFAULT 0,
  undercovered INTEGER NOT NULL DEFAULT 0,
  score REAL NOT NULL DEFAULT 0,
  severity REAL NOT NULL DEFAULT 0,
  urgency REAL NOT NULL DEFAULT 0,
  urgency_base REAL NOT NULL DEFAULT 0,
  social REAL NOT NULL DEFAULT 0,
  environmental REAL NOT NULL DEFAULT 0,
  economic REAL NOT NULL DEFAULT 0,
  keywords TEXT NOT NULL DEFAULT '[]',
  top_terms TEXT NOT NULL DEFAULT '[]',
  profile TEXT NOT NULL DEFAULT '{}',
  entities TEXT NOT NULL DEFAULT '[]',
  image_url TEXT,
  image_credit TEXT,
  top_article_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_score ON events (score DESC, last_article_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_last_article ON events (last_article_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_first_seen ON events (first_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_category ON events (category);
CREATE INDEX IF NOT EXISTS idx_events_region ON events (region);

CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES sources (id) ON DELETE CASCADE,
  event_id TEXT NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  canonical_url TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  author TEXT,
  category TEXT NOT NULL DEFAULT 'otros',
  region TEXT NOT NULL DEFAULT 'Nacional',
  scope TEXT NOT NULL DEFAULT 'nacional',
  published_at TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  title_hash TEXT NOT NULL,
  UNIQUE (source_id, canonical_url)
);

CREATE INDEX IF NOT EXISTS idx_articles_event ON articles (event_id, published_at ASC);
CREATE INDEX IF NOT EXISTS idx_articles_published ON articles (published_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_source ON articles (source_id, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_fetched ON articles (fetched_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_title_hash ON articles (title_hash);

CREATE TABLE IF NOT EXISTS event_sources (
  event_id TEXT NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  source_id TEXT NOT NULL REFERENCES sources (id) ON DELETE CASCADE,
  first_article_at TEXT NOT NULL,
  last_article_at TEXT NOT NULL,
  article_count INTEGER NOT NULL DEFAULT 0,
  delay_minutes INTEGER NOT NULL DEFAULT 0,
  first_article_id TEXT NOT NULL,
  top_article_id TEXT NOT NULL,
  PRIMARY KEY (event_id, source_id)
);

CREATE INDEX IF NOT EXISTS idx_event_sources_source ON event_sources (source_id, last_article_at DESC);

CREATE TABLE IF NOT EXISTS ingestion_runs (
  id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  trigger TEXT NOT NULL DEFAULT 'cron',
  shard_index INTEGER,
  shard_count INTEGER,
  sources_ok INTEGER NOT NULL DEFAULT 0,
  sources_failed INTEGER NOT NULL DEFAULT 0,
  items_fetched INTEGER NOT NULL DEFAULT 0,
  items_included INTEGER NOT NULL DEFAULT 0,
  items_excluded INTEGER NOT NULL DEFAULT 0,
  items_new INTEGER NOT NULL DEFAULT 0,
  items_duplicate INTEGER NOT NULL DEFAULT 0,
  events_created INTEGER NOT NULL DEFAULT 0,
  events_updated INTEGER NOT NULL DEFAULT 0,
  ai_summaries INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ok',
  error TEXT,
  details TEXT
);

CREATE INDEX IF NOT EXISTS idx_runs_started ON ingestion_runs (started_at DESC);

CREATE TABLE IF NOT EXISTS daily_stats (
  day TEXT PRIMARY KEY,
  events INTEGER NOT NULL DEFAULT 0,
  articles INTEGER NOT NULL DEFAULT 0,
  avg_coverage REAL NOT NULL DEFAULT 0,
  media_covering INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
