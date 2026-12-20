ALTER TABLE media_files ADD COLUMN edition TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_media_files_library_path ON media_files (library_id, path);