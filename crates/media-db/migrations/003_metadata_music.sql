CREATE TABLE artists (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL UNIQUE
);

CREATE TABLE albums (
    id TEXT PRIMARY KEY NOT NULL,
    artist_id TEXT NOT NULL REFERENCES artists (id),
    name TEXT NOT NULL,
    UNIQUE (artist_id, name)
);

CREATE TABLE tracks (
    id TEXT PRIMARY KEY NOT NULL,
    library_id TEXT NOT NULL REFERENCES libraries (id),
    artist_id TEXT NOT NULL REFERENCES artists (id),
    album_id TEXT NOT NULL REFERENCES albums (id),
    title TEXT NOT NULL,
    track_number INTEGER,
    path TEXT NOT NULL
);
