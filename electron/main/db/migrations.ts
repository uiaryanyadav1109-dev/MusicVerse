import type Database from 'better-sqlite3';

interface Migration {
  version: number;
  name: string;
  up: (db: Database.Database) => void;
}

const migrations: Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          version INTEGER PRIMARY KEY,
          applied_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS music_folders (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          path TEXT UNIQUE NOT NULL,
          added_at INTEGER NOT NULL,
          last_scanned_at INTEGER,
          is_enabled INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS artists (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT UNIQUE NOT NULL,
          sort_name TEXT,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS artworks (
          hash TEXT PRIMARY KEY,
          mime_type TEXT NOT NULL,
          file_path TEXT NOT NULL,
          width INTEGER,
          height INTEGER,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS albums (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          album_artist_id INTEGER REFERENCES artists(id) ON DELETE SET NULL,
          year INTEGER,
          artwork_hash TEXT REFERENCES artworks(hash) ON DELETE SET NULL,
          created_at INTEGER NOT NULL,
          UNIQUE(title, album_artist_id)
        );

        CREATE TABLE IF NOT EXISTS tracks (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          folder_id INTEGER NOT NULL REFERENCES music_folders(id) ON DELETE CASCADE,
          file_path TEXT UNIQUE NOT NULL,
          file_size INTEGER NOT NULL,
          mtime_ms INTEGER NOT NULL,
          title TEXT NOT NULL,
          artist_id INTEGER REFERENCES artists(id) ON DELETE SET NULL,
          album_id INTEGER REFERENCES albums(id) ON DELETE SET NULL,
          album_artist TEXT,
          genre TEXT,
          track_number INTEGER,
          disc_number INTEGER,
          year INTEGER,
          duration_sec REAL NOT NULL DEFAULT 0,
          bitrate INTEGER,
          sample_rate INTEGER,
          codec TEXT,
          lossless INTEGER NOT NULL DEFAULT 0,
          artwork_hash TEXT REFERENCES artworks(hash) ON DELETE SET NULL,
          play_count INTEGER NOT NULL DEFAULT 0,
          last_played_at INTEGER,
          is_favorite INTEGER NOT NULL DEFAULT 0,
          date_added INTEGER NOT NULL,
          is_missing INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS playlists (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          description TEXT,
          artwork_hash TEXT REFERENCES artworks(hash) ON DELETE SET NULL,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS playlist_tracks (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
          track_id INTEGER NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
          position INTEGER NOT NULL,
          added_at INTEGER NOT NULL,
          UNIQUE(playlist_id, position)
        );

        CREATE TABLE IF NOT EXISTS playback_state (
          id INTEGER PRIMARY KEY CHECK(id = 1),
          current_track_id INTEGER REFERENCES tracks(id) ON DELETE SET NULL,
          queue_json TEXT NOT NULL DEFAULT '[]',
          queue_index INTEGER NOT NULL DEFAULT -1,
          position_sec REAL NOT NULL DEFAULT 0,
          volume REAL NOT NULL DEFAULT 1.0,
          is_muted INTEGER NOT NULL DEFAULT 0,
          repeat_mode TEXT NOT NULL DEFAULT 'off',
          shuffle_enabled INTEGER NOT NULL DEFAULT 0,
          eq_preset TEXT NOT NULL DEFAULT 'flat',
          eq_gains_json TEXT NOT NULL DEFAULT '[0,0,0,0,0,0,0,0,0,0]',
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY,
          value_json TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_tracks_album ON tracks(album_id);
        CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist_id);
        CREATE INDEX IF NOT EXISTS idx_tracks_folder ON tracks(folder_id);
        CREATE INDEX IF NOT EXISTS idx_tracks_favorite ON tracks(is_favorite);
        CREATE INDEX IF NOT EXISTS idx_tracks_last_played ON tracks(last_played_at);
        CREATE INDEX IF NOT EXISTS idx_tracks_missing ON tracks(is_missing);

        CREATE VIRTUAL TABLE IF NOT EXISTS tracks_fts USING fts5(
          title,
          artist_name,
          album_title,
          genre,
          content=''
        );

        INSERT OR IGNORE INTO playback_state (id, updated_at) VALUES (1, strftime('%s','now') * 1000);
      `);
    }
  }
];

export function runMigrations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at INTEGER NOT NULL
    );
  `);

  const appliedRows = db.prepare('SELECT version FROM schema_migrations').all() as Array<{ version: number }>;
  const applied = new Set(appliedRows.map((r) => r.version));

  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;
    const tx = db.transaction(() => {
      migration.up(db);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        migration.version,
        Date.now()
      );
    });
    tx();
  }
}
