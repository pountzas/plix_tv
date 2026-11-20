ALTER TABLE playback_progress ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE playback_progress ADD COLUMN duration_ms INTEGER;