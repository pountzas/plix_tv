CREATE TABLE watch_provider_cache (
  catalog_id TEXT NOT NULL,
  catalog_kind TEXT NOT NULL CHECK (catalog_kind IN ('movie', 'show')),
  region TEXT NOT NULL COLLATE NOCASE,
  tmdb_watch_url TEXT,
  justwatch_url TEXT,
  fetched_at TEXT NOT NULL,
  providers_json TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY (catalog_id, catalog_kind, region)
);