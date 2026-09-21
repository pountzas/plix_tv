CREATE TABLE libraries (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    path TEXT NOT NULL
);

CREATE TABLE movies (
    id TEXT PRIMARY KEY NOT NULL,
    library_id TEXT NOT NULL REFERENCES libraries (id),
    title TEXT NOT NULL,
    year INTEGER
);

CREATE TABLE shows (
    id TEXT PRIMARY KEY NOT NULL,
    library_id TEXT NOT NULL REFERENCES libraries (id),
    title TEXT NOT NULL
);

CREATE TABLE seasons (
    id TEXT PRIMARY KEY NOT NULL,
    show_id TEXT NOT NULL REFERENCES shows (id),
    season_number INTEGER NOT NULL
);

CREATE TABLE episodes (
    id TEXT PRIMARY KEY NOT NULL,
    season_id TEXT NOT NULL REFERENCES seasons (id),
    episode_number INTEGER NOT NULL,
    title TEXT
);

CREATE TABLE media_files (
    id TEXT PRIMARY KEY NOT NULL,
    library_id TEXT NOT NULL REFERENCES libraries (id),
    path TEXT NOT NULL,
    movie_id TEXT REFERENCES movies (id),
    episode_id TEXT REFERENCES episodes (id)
);

CREATE TABLE video_streams (
    id TEXT PRIMARY KEY NOT NULL,
    media_file_id TEXT NOT NULL REFERENCES media_files (id),
    index_n INTEGER NOT NULL,
    codec TEXT,
    width INTEGER,
    height INTEGER
);

CREATE TABLE audio_streams (
    id TEXT PRIMARY KEY NOT NULL,
    media_file_id TEXT NOT NULL REFERENCES media_files (id),
    index_n INTEGER NOT NULL,
    codec TEXT,
    language TEXT,
    channels INTEGER
);

CREATE TABLE subtitle_streams (
    id TEXT PRIMARY KEY NOT NULL,
    media_file_id TEXT NOT NULL REFERENCES media_files (id),
    index_n INTEGER NOT NULL,
    codec TEXT,
    language TEXT
);

CREATE TABLE playback_progress (
    media_id TEXT PRIMARY KEY NOT NULL,
    position_ms INTEGER NOT NULL
);
