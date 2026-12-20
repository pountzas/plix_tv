CREATE TABLE greek_free_tv_enabled_channels (
    library_id TEXT NOT NULL REFERENCES libraries (id) ON DELETE CASCADE,
    channel_id TEXT NOT NULL,
    PRIMARY KEY (library_id, channel_id)
);

CREATE TABLE greek_free_tv_titles (
    id TEXT PRIMARY KEY NOT NULL,
    library_id TEXT NOT NULL REFERENCES libraries (id) ON DELETE CASCADE,
    channel_id TEXT NOT NULL,
    title TEXT NOT NULL,
    official_page_url TEXT NOT NULL,
    poster_image_id TEXT,
    UNIQUE (library_id, channel_id, official_page_url)
);