CREATE TABLE memory_items (
    id TEXT PRIMARY KEY NOT NULL,
    library_id TEXT NOT NULL REFERENCES libraries (id),
    path TEXT NOT NULL,
    media_kind TEXT NOT NULL,
    taken_at TEXT,
    width INTEGER,
    height INTEGER,
    duration_ms INTEGER,
    UNIQUE (library_id, path)
);

CREATE INDEX memory_items_taken_at_idx ON memory_items (taken_at DESC, path DESC);