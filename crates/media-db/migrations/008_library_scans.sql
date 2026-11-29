CREATE TABLE library_scans (
    library_id TEXT PRIMARY KEY REFERENCES libraries (id) ON DELETE CASCADE,
    files_seen INTEGER NOT NULL,
    movies_upserted INTEGER NOT NULL,
    episodes_upserted INTEGER NOT NULL,
    tracks_upserted INTEGER NOT NULL,
    finished_at TEXT NOT NULL
);