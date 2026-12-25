import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS songs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id TEXT NOT NULL,
  title TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT '',
  duration_sec REAL,
  thumbnail_url TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL CHECK(language IN ('es','en','ja')),
  created_at INTEGER NOT NULL,
  last_studied_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_songs_video ON songs(video_id, language);

CREATE TABLE IF NOT EXISTS lyrics (
  song_id INTEGER PRIMARY KEY REFERENCES songs(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK(source IN ('lrclib','manual')),
  lrclib_id INTEGER,
  synced INTEGER NOT NULL,
  raw TEXT NOT NULL,
  lines_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS lyric_alternatives (
  song_id INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  lrclib_id INTEGER NOT NULL,
  track_name TEXT NOT NULL,
  artist_name TEXT NOT NULL,
  synced INTEGER NOT NULL,
  duration REAL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS translations (
  line_key TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS word_lookups (
  cache_key TEXT PRIMARY KEY,
  result_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS vocab (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  language TEXT NOT NULL CHECK(language IN ('es','en','ja')),
  word TEXT NOT NULL,
  lemma TEXT NOT NULL DEFAULT '',
  reading TEXT NOT NULL DEFAULT '',
  part_of_speech TEXT NOT NULL DEFAULT '',
  meaning_ko TEXT NOT NULL DEFAULT '',
  explanation_ko TEXT NOT NULL DEFAULT '',
  example TEXT NOT NULL DEFAULT '',
  example_ko TEXT NOT NULL DEFAULT '',
  song_id INTEGER REFERENCES songs(id) ON DELETE SET NULL,
  line_text TEXT NOT NULL DEFAULT '',
  box INTEGER NOT NULL DEFAULT 0,
  last_reviewed_at INTEGER,
  next_review_at INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
`;

export function openDb(filename: string): DatabaseSync {
  if (filename !== ':memory:') {
    mkdirSync(dirname(filename), { recursive: true });
  }
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  return db;
}
