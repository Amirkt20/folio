CREATE TABLE IF NOT EXISTS shelf_versions (
  owner TEXT NOT NULL,
  revision INTEGER NOT NULL,
  object_key TEXT NOT NULL,
  saved_at INTEGER NOT NULL,
  originals TEXT NOT NULL,
  summary TEXT NOT NULL,
  PRIMARY KEY(owner,revision)
);
CREATE TABLE IF NOT EXISTS source_files (
  owner TEXT NOT NULL,
  file_id TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  status TEXT NOT NULL,
  PRIMARY KEY(owner,file_id)
);
CREATE INDEX IF NOT EXISTS files_by_age ON source_files(owner,created_at);
