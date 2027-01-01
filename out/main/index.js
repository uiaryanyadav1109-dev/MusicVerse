"use strict";
const electron = require("electron");
const path = require("path");
const Database = require("better-sqlite3");
const fs = require("fs");
const promises = require("fs/promises");
const musicMetadata = require("music-metadata");
const zod = require("zod");
const stream = require("stream");
const chokidar = require("chokidar");
const worker_threads = require("worker_threads");
const migrations = [
  {
    version: 1,
    name: "initial_schema",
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
function runMigrations(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at INTEGER NOT NULL
    );
  `);
  const appliedRows = db.prepare("SELECT version FROM schema_migrations").all();
  const applied = new Set(appliedRows.map((r) => r.version));
  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;
    const tx = db.transaction(() => {
      migration.up(db);
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(
        migration.version,
        Date.now()
      );
    });
    tx();
  }
}
let dbInstance = null;
let portableDetected = false;
function configurePortableMode() {
  const portableEnvDir = process.env.PORTABLE_EXECUTABLE_DIR;
  const exeDir = path.dirname(electron.app.getPath("exe"));
  const flagPath = path.join(exeDir, "vibeplay-portable.flag");
  const localDataDir = path.join(exeDir, "VibePlayData");
  if (portableEnvDir) {
    const dir = path.join(portableEnvDir, "VibePlayData");
    fs.mkdirSync(dir, { recursive: true });
    electron.app.setPath("userData", dir);
    portableDetected = true;
    return true;
  }
  if (fs.existsSync(flagPath) || fs.existsSync(localDataDir)) {
    fs.mkdirSync(localDataDir, { recursive: true });
    electron.app.setPath("userData", localDataDir);
    portableDetected = true;
    return true;
  }
  portableDetected = false;
  return false;
}
function isPortableMode() {
  return portableDetected;
}
function getArtworkCacheDir() {
  const dir = path.join(electron.app.getPath("userData"), "artwork-cache");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
function initDatabase() {
  if (dbInstance) return dbInstance;
  const userDataDir = electron.app.getPath("userData");
  fs.mkdirSync(userDataDir, { recursive: true });
  const dbPath = path.join(userDataDir, "vibeplay.db");
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("synchronous = NORMAL");
  runMigrations(db);
  dbInstance = db;
  return db;
}
function getDb() {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
}
async function backupDatabaseToFile(destPath) {
  const db = getDb();
  await db.backup(destPath);
}
function restoreDatabaseFromFile(sourcePath) {
  const probe = new Database(sourcePath, { readonly: true });
  try {
    const tableCheck = probe.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='tracks'").get();
    if (!tableCheck) {
      throw new Error("Selected file is not a valid VibePlay database backup.");
    }
  } finally {
    probe.close();
  }
  const dbPath = path.join(electron.app.getPath("userData"), "vibeplay.db");
  closeDatabase();
  fs.copyFileSync(sourcePath, dbPath);
  initDatabase();
}
function closeDatabase() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
const stateRepo = {
  getPlaybackState() {
    const row = getDb().prepare(`
        SELECT current_track_id, queue_json, queue_index, position_sec,
               volume, is_muted, repeat_mode, shuffle_enabled, eq_preset, eq_gains_json
        FROM playback_state WHERE id = 1
      `).get();
    if (!row) {
      return {
        currentTrackId: null,
        queue: [],
        queueIndex: -1,
        positionSec: 0,
        volume: 1,
        isMuted: false,
        repeatMode: "off",
        shuffleEnabled: false,
        eqPreset: "flat",
        eqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
      };
    }
    return {
      currentTrackId: row.current_track_id,
      queue: JSON.parse(row.queue_json),
      queueIndex: row.queue_index,
      positionSec: row.position_sec,
      volume: row.volume,
      isMuted: row.is_muted === 1,
      repeatMode: row.repeat_mode || "off",
      shuffleEnabled: row.shuffle_enabled === 1,
      eqPreset: row.eq_preset,
      eqGains: JSON.parse(row.eq_gains_json)
    };
  },
  savePlaybackState(partial) {
    const current = this.getPlaybackState();
    const merged = { ...current, ...partial };
    getDb().prepare(`
        UPDATE playback_state SET
          current_track_id = ?,
          queue_json = ?,
          queue_index = ?,
          position_sec = ?,
          volume = ?,
          is_muted = ?,
          repeat_mode = ?,
          shuffle_enabled = ?,
          eq_preset = ?,
          eq_gains_json = ?,
          updated_at = ?
        WHERE id = 1
      `).run(
      merged.currentTrackId,
      JSON.stringify(merged.queue),
      merged.queueIndex,
      merged.positionSec,
      merged.volume,
      merged.isMuted ? 1 : 0,
      merged.repeatMode,
      merged.shuffleEnabled ? 1 : 0,
      merged.eqPreset,
      JSON.stringify(merged.eqGains),
      Date.now()
    );
  },
  getAllSettings() {
    const rows = getDb().prepare("SELECT key, value_json FROM app_settings").all();
    const out = {};
    for (const r of rows) {
      out[r.key] = JSON.parse(r.value_json);
    }
    return out;
  },
  setSetting(key, value) {
    getDb().prepare(`
        INSERT INTO app_settings (key, value_json, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
      `).run(key, JSON.stringify(value), Date.now());
  }
};
function mapFolder(row) {
  return {
    id: row.id,
    path: row.path,
    addedAt: row.added_at,
    lastScannedAt: row.last_scanned_at,
    isEnabled: row.is_enabled === 1
  };
}
const foldersRepo = {
  list() {
    const rows = getDb().prepare("SELECT id, path, added_at, last_scanned_at, is_enabled FROM music_folders ORDER BY added_at ASC").all();
    return rows.map(mapFolder);
  },
  listEnabled() {
    const rows = getDb().prepare("SELECT id, path, added_at, last_scanned_at, is_enabled FROM music_folders WHERE is_enabled = 1 ORDER BY added_at ASC").all();
    return rows.map(mapFolder);
  },
  add(folderPath) {
    const db = getDb();
    const existing = db.prepare("SELECT id, path, added_at, last_scanned_at, is_enabled FROM music_folders WHERE path = ?").get(folderPath);
    if (existing) {
      return mapFolder(existing);
    }
    const now = Date.now();
    const result = db.prepare("INSERT INTO music_folders (path, added_at, is_enabled) VALUES (?, ?, 1)").run(folderPath, now);
    return {
      id: Number(result.lastInsertRowid),
      path: folderPath,
      addedAt: now,
      lastScannedAt: null,
      isEnabled: true
    };
  },
  remove(folderId) {
    getDb().prepare("DELETE FROM music_folders WHERE id = ?").run(folderId);
  },
  setEnabled(folderId, enabled) {
    getDb().prepare("UPDATE music_folders SET is_enabled = ? WHERE id = ?").run(enabled ? 1 : 0, folderId);
  },
  markScanned(folderId) {
    getDb().prepare("UPDATE music_folders SET last_scanned_at = ? WHERE id = ?").run(Date.now(), folderId);
  }
};
function mapTrack(row) {
  return {
    id: row.id,
    folderId: row.folder_id,
    title: row.title,
    artistId: row.artist_id,
    artistName: row.artist_name ?? "Unknown Artist",
    albumId: row.album_id,
    albumTitle: row.album_title ?? "Unknown Album",
    albumArtist: row.album_artist,
    genre: row.genre,
    trackNumber: row.track_number,
    discNumber: row.disc_number,
    year: row.year,
    durationSec: row.duration_sec,
    bitrate: row.bitrate,
    sampleRate: row.sample_rate,
    codec: row.codec,
    lossless: row.lossless === 1,
    artworkHash: row.artwork_hash,
    playCount: row.play_count,
    lastPlayedAt: row.last_played_at,
    isFavorite: row.is_favorite === 1,
    dateAdded: row.date_added,
    isMissing: row.is_missing === 1
  };
}
const BASE_TRACK_SELECT = `
  SELECT
    t.id, t.folder_id, t.title,
    t.artist_id, ar.name AS artist_name,
    t.album_id, al.title AS album_title,
    t.album_artist, t.genre, t.track_number, t.disc_number, t.year,
    t.duration_sec, t.bitrate, t.sample_rate, t.codec, t.lossless,
    COALESCE(t.artwork_hash, al.artwork_hash) AS artwork_hash,
    t.play_count, t.last_played_at, t.is_favorite, t.date_added, t.is_missing
  FROM tracks t
  LEFT JOIN artists ar ON ar.id = t.artist_id
  LEFT JOIN albums al ON al.id = t.album_id
`;
const libraryRepo = {
  getTracks(options = {}) {
    const conditions = ["t.is_missing = 0"];
    const params = [];
    if (options.filter === "favorites") {
      conditions.push("t.is_favorite = 1");
    } else if (options.filter === "recent") {
      conditions.push("t.last_played_at IS NOT NULL");
    }
    if (options.albumId !== void 0) {
      conditions.push("t.album_id = ?");
      params.push(options.albumId);
    }
    if (options.artistId !== void 0) {
      conditions.push("t.artist_id = ?");
      params.push(options.artistId);
    }
    if (options.search && options.search.trim().length > 0) {
      const like = `%${options.search.trim()}%`;
      conditions.push("(t.title LIKE ? OR ar.name LIKE ? OR al.title LIKE ?)");
      params.push(like, like, like);
    }
    const sortColumnMap = {
      title: "t.title COLLATE NOCASE",
      artist: "ar.name COLLATE NOCASE",
      album: "al.title COLLATE NOCASE",
      duration: "t.duration_sec",
      dateAdded: "t.date_added",
      playCount: "t.play_count"
    };
    const sortCol = options.filter === "recent" && !options.sortBy ? "t.last_played_at" : sortColumnMap[options.sortBy ?? "title"];
    const sortDir = options.filter === "recent" && !options.sortDir ? "DESC" : options.sortDir === "desc" ? "DESC" : "ASC";
    const limitClause = options.limit ? `LIMIT ${Number(options.limit)} OFFSET ${Number(options.offset ?? 0)}` : "";
    const sql = `
      ${BASE_TRACK_SELECT}
      WHERE ${conditions.join(" AND ")}
      ORDER BY ${sortCol} ${sortDir}, t.disc_number ASC, t.track_number ASC
      ${limitClause}
    `;
    const rows = getDb().prepare(sql).all(...params);
    return rows.map(mapTrack);
  },
  searchFts(query) {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const sanitized = trimmed.replace(/['"*()]/g, " ").split(/\s+/).filter(Boolean).map((term) => `"${term}"*`).join(" ");
    if (!sanitized) return [];
    const sql = `
      ${BASE_TRACK_SELECT}
      INNER JOIN tracks_fts fts ON fts.rowid = t.id
      WHERE tracks_fts MATCH ? AND t.is_missing = 0
      ORDER BY rank
      LIMIT 200
    `;
    const rows = getDb().prepare(sql).all(sanitized);
    return rows.map(mapTrack);
  },
  getAlbums() {
    const sql = `
      SELECT
        al.id,
        al.title,
        al.album_artist_id AS artistId,
        COALESCE(ar.name, 'Unknown Artist') AS artistName,
        al.year,
        al.artwork_hash AS artworkHash,
        COUNT(t.id) AS trackCount,
        COALESCE(SUM(t.duration_sec), 0) AS totalDurationSec
      FROM albums al
      LEFT JOIN artists ar ON ar.id = al.album_artist_id
      INNER JOIN tracks t ON t.album_id = al.id AND t.is_missing = 0
      GROUP BY al.id
      ORDER BY al.title COLLATE NOCASE ASC
    `;
    return getDb().prepare(sql).all();
  },
  getAlbumDetail(albumId) {
    const album = getDb().prepare(`
        SELECT
          al.id,
          al.title,
          al.album_artist_id AS artistId,
          COALESCE(ar.name, 'Unknown Artist') AS artistName,
          al.year,
          al.artwork_hash AS artworkHash,
          COUNT(t.id) AS trackCount,
          COALESCE(SUM(t.duration_sec), 0) AS totalDurationSec
        FROM albums al
        LEFT JOIN artists ar ON ar.id = al.album_artist_id
        LEFT JOIN tracks t ON t.album_id = al.id AND t.is_missing = 0
        WHERE al.id = ?
        GROUP BY al.id
      `).get(albumId);
    if (!album) return null;
    const tracks = getDb().prepare(`
        ${BASE_TRACK_SELECT}
        WHERE t.album_id = ? AND t.is_missing = 0
        ORDER BY t.disc_number ASC, t.track_number ASC, t.title COLLATE NOCASE ASC
      `).all(albumId);
    return { album, tracks: tracks.map(mapTrack) };
  },
  getArtists() {
    const sql = `
      SELECT
        ar.id,
        ar.name,
        COUNT(DISTINCT t.album_id) AS albumCount,
        COUNT(t.id) AS trackCount
      FROM artists ar
      INNER JOIN tracks t ON t.artist_id = ar.id AND t.is_missing = 0
      GROUP BY ar.id
      ORDER BY ar.name COLLATE NOCASE ASC
    `;
    return getDb().prepare(sql).all();
  },
  getArtistDetail(artistId) {
    const artist = getDb().prepare(`
        SELECT
          ar.id,
          ar.name,
          COUNT(DISTINCT t.album_id) AS albumCount,
          COUNT(t.id) AS trackCount
        FROM artists ar
        LEFT JOIN tracks t ON t.artist_id = ar.id AND t.is_missing = 0
        WHERE ar.id = ?
        GROUP BY ar.id
      `).get(artistId);
    if (!artist) return null;
    const albums = getDb().prepare(`
        SELECT DISTINCT
          al.id,
          al.title,
          al.album_artist_id AS artistId,
          COALESCE(ar2.name, 'Unknown Artist') AS artistName,
          al.year,
          al.artwork_hash AS artworkHash,
          (SELECT COUNT(*) FROM tracks t2 WHERE t2.album_id = al.id AND t2.is_missing = 0) AS trackCount,
          (SELECT COALESCE(SUM(t2.duration_sec), 0) FROM tracks t2 WHERE t2.album_id = al.id AND t2.is_missing = 0) AS totalDurationSec
        FROM albums al
        LEFT JOIN artists ar2 ON ar2.id = al.album_artist_id
        INNER JOIN tracks t ON t.album_id = al.id AND t.artist_id = ? AND t.is_missing = 0
        ORDER BY al.year DESC, al.title COLLATE NOCASE ASC
      `).all(artistId);
    const tracks = this.getTracks({ artistId });
    return { artist, albums, tracks };
  },
  getGenres() {
    const sql = `
      SELECT
        COALESCE(NULLIF(TRIM(genre), ''), 'Unknown Genre') AS name,
        COUNT(id) AS trackCount,
        COALESCE(SUM(duration_sec), 0) AS totalDurationSec
      FROM tracks
      WHERE is_missing = 0
      GROUP BY name
      ORDER BY trackCount DESC, name COLLATE NOCASE ASC
    `;
    return getDb().prepare(sql).all();
  },
  getGenreDetail(genre) {
    const isUnknown = genre === "Unknown Genre";
    const sql = isUnknown ? `${BASE_TRACK_SELECT} WHERE t.is_missing = 0 AND (t.genre IS NULL OR TRIM(t.genre) = '') ORDER BY t.title COLLATE NOCASE ASC` : `${BASE_TRACK_SELECT} WHERE t.is_missing = 0 AND TRIM(t.genre) = ? ORDER BY t.title COLLATE NOCASE ASC`;
    const rows = isUnknown ? getDb().prepare(sql).all() : getDb().prepare(sql).all(genre);
    return { genre, tracks: rows.map(mapTrack) };
  },
  toggleFavorite(trackId) {
    const db = getDb();
    const row = db.prepare("SELECT is_favorite FROM tracks WHERE id = ?").get(trackId);
    if (!row) throw new Error("Track not found");
    const next = row.is_favorite === 1 ? 0 : 1;
    db.prepare("UPDATE tracks SET is_favorite = ? WHERE id = ?").run(next, trackId);
    return next === 1;
  },
  recordPlay(trackId) {
    getDb().prepare("UPDATE tracks SET play_count = play_count + 1, last_played_at = ? WHERE id = ?").run(Date.now(), trackId);
  },
  getStats() {
    const row = getDb().prepare(`
        SELECT
          COUNT(CASE WHEN is_missing = 0 THEN 1 END) AS totalTracks,
          COUNT(DISTINCT CASE WHEN is_missing = 0 THEN album_id END) AS totalAlbums,
          COUNT(DISTINCT CASE WHEN is_missing = 0 THEN artist_id END) AS totalArtists,
          COALESCE(SUM(CASE WHEN is_missing = 0 THEN duration_sec ELSE 0 END), 0) AS totalDurationSec,
          COUNT(CASE WHEN is_missing = 1 THEN 1 END) AS missingTracks
        FROM tracks
      `).get();
    return row;
  },
  purgeMissing() {
    const result = getDb().prepare("DELETE FROM tracks WHERE is_missing = 1").run();
    return result.changes;
  },
  getListeningStats() {
    const db = getDb();
    const totalRow = db.prepare("SELECT COALESCE(SUM(play_count), 0) AS totalPlays FROM tracks WHERE is_missing = 0").get();
    const mostPlayedRows = db.prepare(`
        ${BASE_TRACK_SELECT}
        WHERE t.is_missing = 0 AND t.play_count > 0
        ORDER BY t.play_count DESC, t.last_played_at DESC
        LIMIT 25
      `).all();
    const mostPlayedArtists = db.prepare(`
        SELECT
          ar.id,
          ar.name,
          COALESCE(SUM(t.play_count), 0) AS playCount,
          COUNT(t.id) AS trackCount
        FROM artists ar
        INNER JOIN tracks t ON t.artist_id = ar.id AND t.is_missing = 0
        GROUP BY ar.id
        HAVING playCount > 0
        ORDER BY playCount DESC
        LIMIT 15
      `).all();
    const recentlyAddedRows = db.prepare(`
        ${BASE_TRACK_SELECT}
        WHERE t.is_missing = 0
        ORDER BY t.date_added DESC
        LIMIT 25
      `).all();
    return {
      totalPlays: totalRow.totalPlays,
      mostPlayedTracks: mostPlayedRows.map(mapTrack),
      mostPlayedArtists,
      recentlyAddedTracks: recentlyAddedRows.map(mapTrack)
    };
  },
  findDuplicates() {
    const rows = getDb().prepare(`
        ${BASE_TRACK_SELECT}
        WHERE t.is_missing = 0
        ORDER BY t.title COLLATE NOCASE ASC
      `).all();
    const groups = /* @__PURE__ */ new Map();
    for (const row of rows) {
      const track = mapTrack(row);
      const key = `${track.title.trim().toLowerCase()}::${track.artistName.trim().toLowerCase()}`;
      const list = groups.get(key);
      if (list) {
        list.push(track);
      } else {
        groups.set(key, [track]);
      }
    }
    const result = [];
    for (const [key, list] of groups.entries()) {
      if (list.length > 1) {
        result.push({
          key,
          title: list[0].title,
          artistName: list[0].artistName,
          tracks: list
        });
      }
    }
    return result;
  },
  updateTrackMetadata(update) {
    const db = getDb();
    const now = Date.now();
    const tx = db.transaction(() => {
      const artistName = update.artistName.trim() || "Unknown Artist";
      let artistRow = db.prepare("SELECT id FROM artists WHERE name = ?").get(artistName);
      if (!artistRow) {
        const res = db.prepare("INSERT INTO artists (name, created_at) VALUES (?, ?)").run(artistName, now);
        artistRow = { id: Number(res.lastInsertRowid) };
      }
      let albumArtistId = artistRow.id;
      const aaName = update.albumArtist?.trim() || null;
      if (aaName && aaName !== artistName) {
        let aaRow = db.prepare("SELECT id FROM artists WHERE name = ?").get(aaName);
        if (!aaRow) {
          const res = db.prepare("INSERT INTO artists (name, created_at) VALUES (?, ?)").run(aaName, now);
          aaRow = { id: Number(res.lastInsertRowid) };
        }
        albumArtistId = aaRow.id;
      }
      const albumTitle = update.albumTitle.trim() || "Unknown Album";
      let albumRow = db.prepare("SELECT id FROM albums WHERE title = ? AND album_artist_id IS ?").get(albumTitle, albumArtistId);
      if (!albumRow) {
        const res = db.prepare("INSERT INTO albums (title, album_artist_id, year, created_at) VALUES (?, ?, ?, ?)").run(albumTitle, albumArtistId, update.year, now);
        albumRow = { id: Number(res.lastInsertRowid) };
      }
      db.prepare(`
        UPDATE tracks SET
          title = ?, artist_id = ?, album_id = ?, album_artist = ?,
          genre = ?, year = ?, track_number = ?
        WHERE id = ?
      `).run(
        update.title.trim(),
        artistRow.id,
        albumRow.id,
        aaName,
        update.genre?.trim() || null,
        update.year,
        update.trackNumber,
        update.trackId
      );
      db.prepare("DELETE FROM tracks_fts WHERE rowid = ?").run(update.trackId);
      db.prepare("INSERT INTO tracks_fts (rowid, title, artist_name, album_title, genre) VALUES (?, ?, ?, ?, ?)").run(
        update.trackId,
        update.title.trim(),
        artistName,
        albumTitle,
        update.genre?.trim() ?? ""
      );
    });
    tx();
  },
  findTrackIdsByPaths(filePaths) {
    if (filePaths.length === 0) return [];
    const db = getDb();
    const stmt = db.prepare("SELECT id FROM tracks WHERE file_path = ? AND is_missing = 0");
    const ids = [];
    for (const p of filePaths) {
      const row = stmt.get(p);
      if (row) ids.push(row.id);
    }
    return ids;
  },
  getPlaylistTrackPaths(playlistId) {
    return getDb().prepare(`
        SELECT t.title, COALESCE(ar.name, 'Unknown Artist') AS artist, t.duration_sec AS durationSec, t.file_path AS filePath
        FROM playlist_tracks pt
        INNER JOIN tracks t ON t.id = pt.track_id
        LEFT JOIN artists ar ON ar.id = t.artist_id
        WHERE pt.playlist_id = ? AND t.is_missing = 0
        ORDER BY pt.position ASC
      `).all(playlistId);
  },
  getTrackFileForStreaming(trackId) {
    const row = getDb().prepare(`
        SELECT t.file_path AS filePath, t.codec
        FROM tracks t
        INNER JOIN music_folders mf ON mf.id = t.folder_id
        WHERE t.id = ? AND t.is_missing = 0 AND mf.is_enabled = 1
      `).get(trackId);
    return row ?? null;
  },
  getArtworkFilePath(hash) {
    const row = getDb().prepare("SELECT file_path AS filePath, mime_type AS mimeType FROM artworks WHERE hash = ?").get(hash);
    return row ?? null;
  },
  getExistingTrackSignatures(folderId) {
    const rows = getDb().prepare("SELECT id, file_path, file_size, mtime_ms, is_missing FROM tracks WHERE folder_id = ?").all(folderId);
    const map = /* @__PURE__ */ new Map();
    for (const r of rows) {
      map.set(r.file_path, {
        id: r.id,
        fileSize: r.file_size,
        mtimeMs: r.mtime_ms,
        isMissing: r.is_missing === 1
      });
    }
    return map;
  },
  restoreTracksById(trackIds) {
    if (trackIds.length === 0) return 0;
    const db = getDb();
    const stmt = db.prepare("UPDATE tracks SET is_missing = 0 WHERE id = ?");
    const tx = db.transaction((ids) => {
      let count = 0;
      for (const id of ids) {
        count += stmt.run(id).changes;
      }
      return count;
    });
    return tx(trackIds);
  },
  markTracksMissingByPath(filePaths) {
    if (filePaths.length === 0) return 0;
    const db = getDb();
    const stmt = db.prepare("UPDATE tracks SET is_missing = 1 WHERE file_path = ?");
    const tx = db.transaction((paths) => {
      let count = 0;
      for (const p of paths) {
        count += stmt.run(p).changes;
      }
      return count;
    });
    return tx(filePaths);
  },
  upsertScannedBatch(items) {
    if (items.length === 0) return { added: 0, updated: 0 };
    const db = getDb();
    const now = Date.now();
    const insertArtwork = db.prepare(`
      INSERT OR IGNORE INTO artworks (hash, mime_type, file_path, created_at)
      VALUES (?, ?, ?, ?)
    `);
    const selectArtist = db.prepare("SELECT id FROM artists WHERE name = ?");
    const insertArtist = db.prepare("INSERT INTO artists (name, created_at) VALUES (?, ?)");
    const selectAlbum = db.prepare("SELECT id, artwork_hash FROM albums WHERE title = ? AND album_artist_id IS ?");
    const insertAlbum = db.prepare(
      "INSERT INTO albums (title, album_artist_id, year, artwork_hash, created_at) VALUES (?, ?, ?, ?, ?)"
    );
    const updateAlbumArtwork = db.prepare("UPDATE albums SET artwork_hash = ? WHERE id = ? AND artwork_hash IS NULL");
    const selectExistingTrack = db.prepare("SELECT id FROM tracks WHERE file_path = ?");
    const insertTrack = db.prepare(`
      INSERT INTO tracks (
        folder_id, file_path, file_size, mtime_ms, title,
        artist_id, album_id, album_artist, genre, track_number, disc_number, year,
        duration_sec, bitrate, sample_rate, codec, lossless, artwork_hash,
        date_added, is_missing
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `);
    const updateTrack = db.prepare(`
      UPDATE tracks SET
        folder_id = ?, file_size = ?, mtime_ms = ?, title = ?,
        artist_id = ?, album_id = ?, album_artist = ?, genre = ?,
        track_number = ?, disc_number = ?, year = ?, duration_sec = ?,
        bitrate = ?, sample_rate = ?, codec = ?, lossless = ?, artwork_hash = ?,
        is_missing = 0
      WHERE id = ?
    `);
    const deleteFts = db.prepare("DELETE FROM tracks_fts WHERE rowid = ?");
    const insertFts = db.prepare(
      "INSERT INTO tracks_fts (rowid, title, artist_name, album_title, genre) VALUES (?, ?, ?, ?, ?)"
    );
    let added = 0;
    let updated = 0;
    const tx = db.transaction((batch) => {
      for (const item of batch) {
        if (item.artworkHash && item.artworkMimeType && item.artworkFilePath) {
          insertArtwork.run(item.artworkHash, item.artworkMimeType, item.artworkFilePath, now);
        }
        const artistName = item.artistName || "Unknown Artist";
        let artistRow = selectArtist.get(artistName);
        if (!artistRow) {
          const res = insertArtist.run(artistName, now);
          artistRow = { id: Number(res.lastInsertRowid) };
        }
        let albumArtistId = artistRow.id;
        if (item.albumArtist && item.albumArtist !== artistName) {
          let aaRow = selectArtist.get(item.albumArtist);
          if (!aaRow) {
            const res = insertArtist.run(item.albumArtist, now);
            aaRow = { id: Number(res.lastInsertRowid) };
          }
          albumArtistId = aaRow.id;
        }
        const albumTitle = item.albumTitle || "Unknown Album";
        let albumRow = selectAlbum.get(albumTitle, albumArtistId);
        if (!albumRow) {
          const res = insertAlbum.run(albumTitle, albumArtistId, item.year, item.artworkHash, now);
          albumRow = { id: Number(res.lastInsertRowid), artwork_hash: item.artworkHash };
        } else if (item.artworkHash && !albumRow.artwork_hash) {
          updateAlbumArtwork.run(item.artworkHash, albumRow.id);
        }
        const existing = selectExistingTrack.get(item.filePath);
        let trackId;
        if (existing) {
          updateTrack.run(
            item.folderId,
            item.fileSize,
            item.mtimeMs,
            item.title,
            artistRow.id,
            albumRow.id,
            item.albumArtist,
            item.genre,
            item.trackNumber,
            item.discNumber,
            item.year,
            item.durationSec,
            item.bitrate,
            item.sampleRate,
            item.codec,
            item.lossless ? 1 : 0,
            item.artworkHash,
            existing.id
          );
          trackId = existing.id;
          updated += 1;
        } else {
          const res = insertTrack.run(
            item.folderId,
            item.filePath,
            item.fileSize,
            item.mtimeMs,
            item.title,
            artistRow.id,
            albumRow.id,
            item.albumArtist,
            item.genre,
            item.trackNumber,
            item.discNumber,
            item.year,
            item.durationSec,
            item.bitrate,
            item.sampleRate,
            item.codec,
            item.lossless ? 1 : 0,
            item.artworkHash,
            now
          );
          trackId = Number(res.lastInsertRowid);
          added += 1;
        }
        deleteFts.run(trackId);
        insertFts.run(trackId, item.title, artistName, albumTitle, item.genre ?? "");
      }
    });
    tx(items);
    return { added, updated };
  }
};
function mapPlaylist(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    artworkHash: row.artwork_hash,
    trackCount: row.trackCount,
    totalDurationSec: row.totalDurationSec,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
const playlistsRepo = {
  list() {
    const rows = getDb().prepare(`
        SELECT
          p.id, p.name, p.description, p.artwork_hash, p.created_at, p.updated_at,
          COUNT(pt.id) AS trackCount,
          COALESCE(SUM(t.duration_sec), 0) AS totalDurationSec
        FROM playlists p
        LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
        LEFT JOIN tracks t ON t.id = pt.track_id AND t.is_missing = 0
        GROUP BY p.id
        ORDER BY p.updated_at DESC, p.name COLLATE NOCASE ASC
      `).all();
    return rows.map(mapPlaylist);
  },
  get(playlistId) {
    const row = getDb().prepare(`
        SELECT
          p.id, p.name, p.description, p.artwork_hash, p.created_at, p.updated_at,
          COUNT(pt.id) AS trackCount,
          COALESCE(SUM(t.duration_sec), 0) AS totalDurationSec
        FROM playlists p
        LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
        LEFT JOIN tracks t ON t.id = pt.track_id AND t.is_missing = 0
        WHERE p.id = ?
        GROUP BY p.id
      `).get(playlistId);
    if (!row) return null;
    const trackRows = getDb().prepare(`
        SELECT
          t.id, t.folder_id AS folderId, t.title,
          t.artist_id AS artistId, COALESCE(ar.name, 'Unknown Artist') AS artistName,
          t.album_id AS albumId, COALESCE(al.title, 'Unknown Album') AS albumTitle,
          t.album_artist AS albumArtist, t.genre, t.track_number AS trackNumber,
          t.disc_number AS discNumber, t.year, t.duration_sec AS durationSec,
          t.bitrate, t.sample_rate AS sampleRate, t.codec,
          CASE WHEN t.lossless = 1 THEN 1 ELSE 0 END AS lossless,
          COALESCE(t.artwork_hash, al.artwork_hash) AS artworkHash,
          t.play_count AS playCount, t.last_played_at AS lastPlayedAt,
          CASE WHEN t.is_favorite = 1 THEN 1 ELSE 0 END AS isFavorite,
          t.date_added AS dateAdded,
          CASE WHEN t.is_missing = 1 THEN 1 ELSE 0 END AS isMissing
        FROM playlist_tracks pt
        INNER JOIN tracks t ON t.id = pt.track_id
        LEFT JOIN artists ar ON ar.id = t.artist_id
        LEFT JOIN albums al ON al.id = t.album_id
        WHERE pt.playlist_id = ? AND t.is_missing = 0
        ORDER BY pt.position ASC
      `).all(playlistId);
    const tracks = trackRows.map((t) => ({
      ...t,
      lossless: t.lossless === 1,
      isFavorite: t.isFavorite === 1,
      isMissing: t.isMissing === 1
    }));
    return { ...mapPlaylist(row), tracks };
  },
  create(name, description) {
    const now = Date.now();
    const res = getDb().prepare("INSERT INTO playlists (name, description, created_at, updated_at) VALUES (?, ?, ?, ?)").run(name.trim(), description?.trim() ?? null, now, now);
    return {
      id: Number(res.lastInsertRowid),
      name: name.trim(),
      description: description?.trim() ?? null,
      artworkHash: null,
      trackCount: 0,
      totalDurationSec: 0,
      createdAt: now,
      updatedAt: now
    };
  },
  rename(playlistId, name) {
    getDb().prepare("UPDATE playlists SET name = ?, updated_at = ? WHERE id = ?").run(name.trim(), Date.now(), playlistId);
  },
  delete(playlistId) {
    getDb().prepare("DELETE FROM playlists WHERE id = ?").run(playlistId);
  },
  addTrack(playlistId, trackId) {
    const db = getDb();
    const tx = db.transaction(() => {
      const maxPos = db.prepare("SELECT COALESCE(MAX(position), -1) AS maxPos FROM playlist_tracks WHERE playlist_id = ?").get(playlistId);
      const now = Date.now();
      db.prepare("INSERT INTO playlist_tracks (playlist_id, track_id, position, added_at) VALUES (?, ?, ?, ?)").run(
        playlistId,
        trackId,
        maxPos.maxPos + 1,
        now
      );
      db.prepare("UPDATE playlists SET updated_at = ? WHERE id = ?").run(now, playlistId);
    });
    tx();
  },
  removeTrack(playlistId, trackId) {
    const db = getDb();
    const tx = db.transaction(() => {
      db.prepare("DELETE FROM playlist_tracks WHERE playlist_id = ? AND track_id = ?").run(playlistId, trackId);
      const remaining = db.prepare("SELECT id FROM playlist_tracks WHERE playlist_id = ? ORDER BY position ASC").all(playlistId);
      const updatePos = db.prepare("UPDATE playlist_tracks SET position = ? WHERE id = ?");
      remaining.forEach((row, index) => updatePos.run(index, row.id));
      db.prepare("UPDATE playlists SET updated_at = ? WHERE id = ?").run(Date.now(), playlistId);
    });
    tx();
  },
  reorder(playlistId, orderedTrackIds) {
    const db = getDb();
    const tx = db.transaction(() => {
      const now = Date.now();
      db.prepare("DELETE FROM playlist_tracks WHERE playlist_id = ?").run(playlistId);
      const insertStmt = db.prepare(
        "INSERT INTO playlist_tracks (playlist_id, track_id, position, added_at) VALUES (?, ?, ?, ?)"
      );
      orderedTrackIds.forEach((trackId, index) => {
        insertStmt.run(playlistId, trackId, index, now);
      });
      db.prepare("UPDATE playlists SET updated_at = ? WHERE id = ?").run(now, playlistId);
    });
    tx();
  }
};
let tray = null;
let isQuitting = false;
const TRAY_ICON_DATA_URL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAWElEQVR42mNgGAWjAAwMjP8ZGBgY/zMwMPxHk4MpwGQA0yAyBq8BjIwQNooYugZUMTQNsGlAswGdBqg0IKsBqg3IaoBqA7IaoNqArAaoNiCrAaoNRkEAABtZExH3H3n2AAAAAElFTkSuQmCC";
function setAppQuitting(quitting) {
  isQuitting = quitting;
}
function getAppQuitting() {
  return isQuitting;
}
function createSystemTray(getMainWindow) {
  if (tray) return;
  const icon = electron.nativeImage.createFromDataURL(TRAY_ICON_DATA_URL);
  tray = new electron.Tray(icon);
  tray.setToolTip("VibePlay — Offline Music Player");
  const sendCmd = (cmd) => {
    getMainWindow()?.webContents.send("app:global-command", cmd);
  };
  const contextMenu = electron.Menu.buildFromTemplate([
    {
      label: "Show VibePlay",
      click: () => {
        const win = getMainWindow();
        if (win) {
          if (win.isMinimized()) win.restore();
          win.show();
          win.focus();
        }
      }
    },
    { type: "separator" },
    { label: "Play / Pause", click: () => sendCmd("toggle-play") },
    { label: "Next Track", click: () => sendCmd("next") },
    { label: "Previous Track", click: () => sendCmd("previous") },
    { type: "separator" },
    {
      label: "Quit VibePlay",
      click: () => {
        isQuitting = true;
        electron.app.quit();
      }
    }
  ]);
  tray.setContextMenu(contextMenu);
  tray.on("click", () => {
    const win = getMainWindow();
    if (!win) return;
    if (win.isVisible()) {
      win.focus();
    } else {
      win.show();
    }
  });
}
function registerGlobalShortcuts(getMainWindow) {
  unregisterGlobalShortcuts();
  const sendCmd = (cmd) => {
    getMainWindow()?.webContents.send("app:global-command", cmd);
  };
  const shortcuts = [
    ["MediaPlayPause", () => sendCmd("toggle-play")],
    ["MediaNextTrack", () => sendCmd("next")],
    ["MediaPreviousTrack", () => sendCmd("previous")],
    ["CommandOrControl+Shift+Space", () => sendCmd("toggle-play")],
    ["CommandOrControl+Shift+Right", () => sendCmd("next")],
    ["CommandOrControl+Shift+Left", () => sendCmd("previous")]
  ];
  for (const [accel, fn] of shortcuts) {
    try {
      electron.globalShortcut.register(accel, fn);
    } catch {
    }
  }
}
function unregisterGlobalShortcuts() {
  electron.globalShortcut.unregisterAll();
}
function showTrackNotification(title, body) {
  if (!electron.Notification.isSupported()) return;
  const n = new electron.Notification({ title, body, silent: true });
  n.show();
}
function destroyTray() {
  if (tray) {
    tray.destroy();
    tray = null;
  }
}
const positiveIntSchema = zod.z.number().int().positive();
const setFolderEnabledSchema = zod.z.object({
  folderId: positiveIntSchema,
  enabled: zod.z.boolean()
});
const trackQueryOptionsSchema = zod.z.object({
  filter: zod.z.enum(["all", "favorites", "recent"]).optional(),
  albumId: positiveIntSchema.optional(),
  artistId: positiveIntSchema.optional(),
  search: zod.z.string().max(200).optional(),
  sortBy: zod.z.enum(["title", "artist", "album", "duration", "dateAdded", "playCount"]).optional(),
  sortDir: zod.z.enum(["asc", "desc"]).optional(),
  limit: zod.z.number().int().min(1).max(1e4).optional(),
  offset: zod.z.number().int().min(0).optional()
}).optional();
const searchQuerySchema = zod.z.string().max(200);
const playlistCreateSchema = zod.z.object({
  name: zod.z.string().trim().min(1).max(120),
  description: zod.z.string().max(500).optional()
});
const playlistRenameSchema = zod.z.object({
  playlistId: positiveIntSchema,
  name: zod.z.string().trim().min(1).max(120)
});
const playlistTrackSchema = zod.z.object({
  playlistId: positiveIntSchema,
  trackId: positiveIntSchema
});
const playlistReorderSchema = zod.z.object({
  playlistId: positiveIntSchema,
  orderedTrackIds: zod.z.array(positiveIntSchema).max(5e4)
});
const playbackStateSaveSchema = zod.z.object({
  currentTrackId: positiveIntSchema.nullable().optional(),
  queue: zod.z.array(positiveIntSchema).max(5e4).optional(),
  queueIndex: zod.z.number().int().min(-1).optional(),
  positionSec: zod.z.number().min(0).optional(),
  volume: zod.z.number().min(0).max(1).optional(),
  isMuted: zod.z.boolean().optional(),
  repeatMode: zod.z.enum(["off", "all", "one"]).optional(),
  shuffleEnabled: zod.z.boolean().optional(),
  eqPreset: zod.z.string().min(1).max(60).optional(),
  eqGains: zod.z.array(zod.z.number().min(-12).max(12)).length(10).optional()
});
const settingSetSchema = zod.z.object({
  key: zod.z.string().trim().min(1).max(100),
  value: zod.z.unknown()
});
const trackMetadataUpdateSchema = zod.z.object({
  trackId: positiveIntSchema,
  title: zod.z.string().trim().min(1).max(300),
  artistName: zod.z.string().trim().min(1).max(300),
  albumTitle: zod.z.string().trim().min(1).max(300),
  albumArtist: zod.z.string().max(300).nullable(),
  genre: zod.z.string().max(120).nullable(),
  year: zod.z.number().int().min(1e3).max(2999).nullable(),
  trackNumber: zod.z.number().int().min(1).max(999).nullable()
});
const notifyTrackSchema = zod.z.object({
  title: zod.z.string().min(1).max(200),
  body: zod.z.string().max(300)
});
function isValidSender(event) {
  const senderUrl = event.senderFrame?.url ?? "";
  if (process.env.ELECTRON_RENDERER_URL) {
    return senderUrl.startsWith(process.env.ELECTRON_RENDERER_URL);
  }
  return senderUrl.startsWith("file://");
}
function handleSecure(channel, handler) {
  electron.ipcMain.handle(channel, (event, ...args) => {
    if (!isValidSender(event)) {
      throw new Error(`Unauthorized IPC sender on channel: ${channel}`);
    }
    return handler(event, ...args);
  });
}
let savedNormalBounds = null;
function registerIpcHandlers(deps) {
  handleSecure("app:get-info", () => ({
    name: electron.app.getName(),
    version: electron.app.getVersion(),
    platform: process.platform,
    isPortable: isPortableMode(),
    userDataPath: electron.app.getPath("userData")
  }));
  handleSecure("app:notify-track", (_event, rawPayload) => {
    const { title, body } = notifyTrackSchema.parse(rawPayload);
    const win = deps.getMainWindow();
    if (!win || win.isMinimized() || !win.isFocused()) {
      showTrackNotification(title, body);
    }
  });
  handleSecure("window:minimize", () => {
    deps.getMainWindow()?.minimize();
  });
  handleSecure("window:toggle-maximize", () => {
    const win = deps.getMainWindow();
    if (!win) return false;
    if (win.isMaximized()) {
      win.unmaximize();
      return false;
    }
    win.maximize();
    return true;
  });
  handleSecure("window:close", () => {
    deps.getMainWindow()?.close();
  });
  handleSecure("window:is-maximized", () => {
    return deps.getMainWindow()?.isMaximized() ?? false;
  });
  handleSecure("window:set-mini-mode", (_event, rawEnabled) => {
    const enabled = Boolean(rawEnabled);
    const win = deps.getMainWindow();
    if (!win) return;
    if (enabled) {
      if (win.isMaximized()) win.unmaximize();
      savedNormalBounds = win.getBounds();
      win.setMinimumSize(340, 150);
      win.setBounds({ width: 390, height: 170 });
    } else {
      win.setMinimumSize(960, 640);
      if (savedNormalBounds) {
        win.setBounds(savedNormalBounds);
        savedNormalBounds = null;
      } else {
        win.setSize(1280, 820);
      }
      win.setAlwaysOnTop(false);
    }
  });
  handleSecure("window:set-always-on-top", (_event, rawEnabled) => {
    deps.getMainWindow()?.setAlwaysOnTop(Boolean(rawEnabled));
  });
  handleSecure("folders:list", () => foldersRepo.list());
  handleSecure("folders:add-via-dialog", async () => {
    const win = deps.getMainWindow();
    const options = {
      properties: ["openDirectory", "multiSelections"],
      title: "Select Music Folder(s)"
    };
    const result = win ? await electron.dialog.showOpenDialog(win, options) : await electron.dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) {
      return [];
    }
    const addedFolders = result.filePaths.map((p) => foldersRepo.add(p));
    deps.onFolderAdded?.(addedFolders.map((f) => f.id));
    return addedFolders;
  });
  handleSecure("folders:remove", (_event, rawFolderId) => {
    const folderId = positiveIntSchema.parse(rawFolderId);
    foldersRepo.remove(folderId);
    deps.onFolderRemoved?.(folderId);
  });
  handleSecure("folders:set-enabled", (_event, rawPayload) => {
    const { folderId, enabled } = setFolderEnabledSchema.parse(rawPayload);
    foldersRepo.setEnabled(folderId, enabled);
  });
  handleSecure("library:get-tracks", (_event, rawOptions) => {
    const options = trackQueryOptionsSchema.parse(rawOptions);
    return libraryRepo.getTracks(options);
  });
  handleSecure("library:get-albums", () => libraryRepo.getAlbums());
  handleSecure("library:get-album-detail", (_event, rawAlbumId) => {
    const albumId = positiveIntSchema.parse(rawAlbumId);
    return libraryRepo.getAlbumDetail(albumId);
  });
  handleSecure("library:get-artists", () => libraryRepo.getArtists());
  handleSecure("library:get-artist-detail", (_event, rawArtistId) => {
    const artistId = positiveIntSchema.parse(rawArtistId);
    return libraryRepo.getArtistDetail(artistId);
  });
  handleSecure("library:get-genres", () => libraryRepo.getGenres());
  handleSecure("library:get-genre-detail", (_event, rawGenre) => {
    const genre = searchQuerySchema.parse(rawGenre);
    return libraryRepo.getGenreDetail(genre);
  });
  handleSecure("library:get-lyrics", async (_event, rawTrackId) => {
    const trackId = positiveIntSchema.parse(rawTrackId);
    const trackFile = libraryRepo.getTrackFileForStreaming(trackId);
    if (!trackFile) {
      return { trackId, text: null, source: "none" };
    }
    const stem = path.basename(trackFile.filePath, path.extname(trackFile.filePath));
    const lrcPath = path.join(path.dirname(trackFile.filePath), `${stem}.lrc`);
    if (fs.existsSync(lrcPath)) {
      try {
        const lrcText = await promises.readFile(lrcPath, "utf-8");
        if (lrcText.trim().length > 0) {
          return { trackId, text: lrcText, source: "sidecar-lrc" };
        }
      } catch {
      }
    }
    try {
      const meta = await musicMetadata.parseFile(trackFile.filePath, { skipCovers: true });
      const rawLyrics = meta.common.lyrics?.[0];
      const text = typeof rawLyrics === "string" ? rawLyrics : rawLyrics?.text;
      if (text && text.trim().length > 0) {
        return { trackId, text, source: "embedded" };
      }
    } catch {
    }
    return { trackId, text: null, source: "none" };
  });
  handleSecure("library:search", (_event, rawQuery) => {
    const query = searchQuerySchema.parse(rawQuery);
    return libraryRepo.searchFts(query);
  });
  handleSecure("library:toggle-favorite", (_event, rawTrackId) => {
    const trackId = positiveIntSchema.parse(rawTrackId);
    return libraryRepo.toggleFavorite(trackId);
  });
  handleSecure("library:record-play", (_event, rawTrackId) => {
    const trackId = positiveIntSchema.parse(rawTrackId);
    libraryRepo.recordPlay(trackId);
  });
  handleSecure("library:get-stats", () => libraryRepo.getStats());
  handleSecure("library:get-listening-stats", () => libraryRepo.getListeningStats());
  handleSecure("library:find-duplicates", () => libraryRepo.findDuplicates());
  handleSecure("library:update-track-metadata", (_event, rawPayload) => {
    const payload = trackMetadataUpdateSchema.parse(rawPayload);
    libraryRepo.updateTrackMetadata(payload);
    deps.getMainWindow()?.webContents.send("library:updated");
  });
  handleSecure("library:backup-database", async () => {
    const win = deps.getMainWindow();
    const options = {
      title: "Backup VibePlay Library Database",
      defaultPath: `vibeplay-backup-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.db`,
      filters: [{ name: "SQLite Database", extensions: ["db"] }]
    };
    const res = win ? await electron.dialog.showSaveDialog(win, options) : await electron.dialog.showSaveDialog(options);
    if (res.canceled || !res.filePath) return null;
    await backupDatabaseToFile(res.filePath);
    return res.filePath;
  });
  handleSecure("library:restore-database", async () => {
    const win = deps.getMainWindow();
    const options = {
      title: "Restore VibePlay Library Database",
      properties: ["openFile"],
      filters: [{ name: "SQLite Database", extensions: ["db"] }]
    };
    const res = win ? await electron.dialog.showOpenDialog(win, options) : await electron.dialog.showOpenDialog(options);
    if (res.canceled || res.filePaths.length === 0) return false;
    restoreDatabaseFromFile(res.filePaths[0]);
    deps.getMainWindow()?.webContents.send("library:updated");
    return true;
  });
  handleSecure("library:purge-missing", () => libraryRepo.purgeMissing());
  handleSecure("library:scan-all", async () => {
    if (deps.triggerScanAll) {
      return deps.triggerScanAll();
    }
    return { started: false };
  });
  handleSecure("library:scan-folder", async (_event, rawFolderId) => {
    const folderId = positiveIntSchema.parse(rawFolderId);
    if (deps.triggerScanFolder) {
      return deps.triggerScanFolder(folderId);
    }
    return { started: false };
  });
  handleSecure("library:cancel-scan", () => {
    return deps.cancelScan ? deps.cancelScan() : false;
  });
  handleSecure("playlists:list", () => playlistsRepo.list());
  handleSecure("playlists:get", (_event, rawPlaylistId) => {
    const playlistId = positiveIntSchema.parse(rawPlaylistId);
    return playlistsRepo.get(playlistId);
  });
  handleSecure("playlists:create", (_event, rawPayload) => {
    const { name, description } = playlistCreateSchema.parse(rawPayload);
    return playlistsRepo.create(name, description);
  });
  handleSecure("playlists:rename", (_event, rawPayload) => {
    const { playlistId, name } = playlistRenameSchema.parse(rawPayload);
    playlistsRepo.rename(playlistId, name);
  });
  handleSecure("playlists:delete", (_event, rawPlaylistId) => {
    const playlistId = positiveIntSchema.parse(rawPlaylistId);
    playlistsRepo.delete(playlistId);
  });
  handleSecure("playlists:add-track", (_event, rawPayload) => {
    const { playlistId, trackId } = playlistTrackSchema.parse(rawPayload);
    playlistsRepo.addTrack(playlistId, trackId);
  });
  handleSecure("playlists:remove-track", (_event, rawPayload) => {
    const { playlistId, trackId } = playlistTrackSchema.parse(rawPayload);
    playlistsRepo.removeTrack(playlistId, trackId);
  });
  handleSecure("playlists:reorder", (_event, rawPayload) => {
    const { playlistId, orderedTrackIds } = playlistReorderSchema.parse(rawPayload);
    playlistsRepo.reorder(playlistId, orderedTrackIds);
  });
  handleSecure("playlists:import-m3u", async () => {
    const win = deps.getMainWindow();
    const options = {
      title: "Import M3U Playlist",
      properties: ["openFile"],
      filters: [{ name: "M3U Playlists", extensions: ["m3u", "m3u8"] }]
    };
    const res = win ? await electron.dialog.showOpenDialog(win, options) : await electron.dialog.showOpenDialog(options);
    if (res.canceled || res.filePaths.length === 0) return null;
    const m3uPath = res.filePaths[0];
    const m3uDir = path.dirname(m3uPath);
    const content = await promises.readFile(m3uPath, "utf-8");
    const paths = content.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0 && !line.startsWith("#")).map((entry) => path.isAbsolute(entry) ? entry : path.resolve(m3uDir, entry));
    const matchedIds = libraryRepo.findTrackIdsByPaths(paths);
    const playlistName = path.basename(m3uPath, path.extname(m3uPath));
    const playlist = playlistsRepo.create(playlistName);
    if (matchedIds.length > 0) {
      playlistsRepo.reorder(playlist.id, matchedIds);
    }
    return playlistsRepo.get(playlist.id);
  });
  handleSecure("playlists:export-m3u", async (_event, rawPlaylistId) => {
    const playlistId = positiveIntSchema.parse(rawPlaylistId);
    const playlist = playlistsRepo.get(playlistId);
    if (!playlist) return null;
    const win = deps.getMainWindow();
    const options = {
      title: "Export Playlist as M3U",
      defaultPath: `${playlist.name}.m3u8`,
      filters: [{ name: "M3U8 Playlist", extensions: ["m3u8", "m3u"] }]
    };
    const res = win ? await electron.dialog.showSaveDialog(win, options) : await electron.dialog.showSaveDialog(options);
    if (res.canceled || !res.filePath) return null;
    const rows = libraryRepo.getPlaylistTrackPaths(playlistId);
    const lines = ["#EXTM3U"];
    for (const r of rows) {
      lines.push(`#EXTINF:${Math.round(r.durationSec)},${r.artist} - ${r.title}`);
      lines.push(r.filePath);
    }
    await promises.writeFile(res.filePath, lines.join("\n"), "utf-8");
    return res.filePath;
  });
  handleSecure("player-state:get", () => stateRepo.getPlaybackState());
  handleSecure("player-state:save", (_event, rawPayload) => {
    const partial = playbackStateSaveSchema.parse(rawPayload);
    stateRepo.savePlaybackState(partial);
  });
  handleSecure("settings:get-all", () => stateRepo.getAllSettings());
  handleSecure("settings:set", (_event, rawPayload) => {
    const { key, value } = settingSetSchema.parse(rawPayload);
    stateRepo.setSetting(key, value);
    if (key === "globalShortcutsEnabled") {
      if (value === false) {
        unregisterGlobalShortcuts();
      } else {
        registerGlobalShortcuts(deps.getMainWindow);
      }
    }
  });
}
const AUDIO_MIME_TYPES = {
  ".mp3": "audio/mpeg",
  ".flac": "audio/flac",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".opus": "audio/opus",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".webm": "audio/webm"
};
function getAudioMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return AUDIO_MIME_TYPES[ext] ?? "application/octet-stream";
}
function registerMediaProtocol() {
  electron.protocol.handle("vibeplay-media", async (request) => {
    try {
      const url = new URL(request.url);
      const resourceType = url.hostname;
      const resourceId = url.pathname.replace(/^\/+/, "");
      if (resourceType === "art") {
        if (!/^[a-f0-9]{64}$/i.test(resourceId)) {
          return new Response("Invalid artwork hash", { status: 400 });
        }
        const art = libraryRepo.getArtworkFilePath(resourceId);
        if (!art) {
          return new Response("Artwork not found", { status: 404 });
        }
        const fileStat = await promises.stat(art.filePath);
        const stream$1 = fs.createReadStream(art.filePath);
        return new Response(stream.Readable.toWeb(stream$1), {
          status: 200,
          headers: {
            "Content-Type": art.mimeType,
            "Content-Length": String(fileStat.size),
            "Cache-Control": "public, max-age=31536000, immutable"
          }
        });
      }
      if (resourceType === "track") {
        const trackId = Number(resourceId);
        if (!Number.isInteger(trackId) || trackId <= 0) {
          return new Response("Invalid track ID", { status: 400 });
        }
        const trackFile = libraryRepo.getTrackFileForStreaming(trackId);
        if (!trackFile) {
          return new Response("Track not found", { status: 404 });
        }
        const fileStat = await promises.stat(trackFile.filePath);
        const totalSize = fileStat.size;
        const mimeType = getAudioMimeType(trackFile.filePath);
        const rangeHeader = request.headers.get("Range");
        if (rangeHeader) {
          const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader.trim());
          if (!match) {
            return new Response("Invalid Range header", {
              status: 416,
              headers: { "Content-Range": `bytes */${totalSize}` }
            });
          }
          const start = Number(match[1]);
          const end = match[2] ? Math.min(Number(match[2]), totalSize - 1) : totalSize - 1;
          if (start >= totalSize || start > end) {
            return new Response("Requested range not satisfiable", {
              status: 416,
              headers: { "Content-Range": `bytes */${totalSize}` }
            });
          }
          const chunkSize = end - start + 1;
          const stream2 = fs.createReadStream(trackFile.filePath, { start, end });
          return new Response(stream.Readable.toWeb(stream2), {
            status: 206,
            headers: {
              "Content-Range": `bytes ${start}-${end}/${totalSize}`,
              "Accept-Ranges": "bytes",
              "Content-Length": String(chunkSize),
              "Content-Type": mimeType
            }
          });
        }
        const stream$1 = fs.createReadStream(trackFile.filePath);
        return new Response(stream.Readable.toWeb(stream$1), {
          status: 200,
          headers: {
            "Accept-Ranges": "bytes",
            "Content-Length": String(totalSize),
            "Content-Type": mimeType
          }
        });
      }
      return new Response("Unknown media resource", { status: 404 });
    } catch {
      return new Response("Media read error", { status: 500 });
    }
  });
}
const SUPPORTED_EXTS = /* @__PURE__ */ new Set([".mp3", ".flac", ".wav", ".ogg", ".opus", ".m4a", ".aac", ".webm"]);
class ScanManager {
  isScanning = false;
  activeWorker = null;
  watcher = null;
  rescanTimer = null;
  lastProgress = {
    status: "idle",
    totalFiles: 0,
    processedFiles: 0,
    addedCount: 0,
    updatedCount: 0,
    missingCount: 0
  };
  getMainWindow;
  constructor(getMainWindow) {
    this.getMainWindow = getMainWindow;
  }
  emitProgress(progress) {
    this.lastProgress = progress;
    this.getMainWindow()?.webContents.send("library:scan-progress", progress);
  }
  emitLibraryUpdated() {
    this.getMainWindow()?.webContents.send("library:updated");
  }
  startWatching() {
    this.stopWatching();
    const enabledFolders = foldersRepo.listEnabled();
    if (enabledFolders.length === 0) return;
    this.watcher = chokidar.watch(
      enabledFolders.map((f) => f.path),
      {
        ignoreInitial: true,
        persistent: true,
        awaitWriteFinish: {
          stabilityThreshold: 1200,
          pollInterval: 200
        }
      }
    );
    const scheduleRescan = (filePath) => {
      if (!SUPPORTED_EXTS.has(path.extname(filePath).toLowerCase())) return;
      if (this.rescanTimer) clearTimeout(this.rescanTimer);
      this.rescanTimer = setTimeout(() => {
        void this.scanAll();
      }, 1500);
    };
    this.watcher.on("add", scheduleRescan);
    this.watcher.on("change", scheduleRescan);
    this.watcher.on("unlink", scheduleRescan);
  }
  stopWatching() {
    if (this.rescanTimer) {
      clearTimeout(this.rescanTimer);
      this.rescanTimer = null;
    }
    if (this.watcher) {
      void this.watcher.close();
      this.watcher = null;
    }
  }
  async scanAll() {
    const enabledFolders = foldersRepo.listEnabled();
    return this.runScan(enabledFolders);
  }
  async scanFolder(folderId) {
    const folder = foldersRepo.list().find((f) => f.id === folderId && f.isEnabled);
    if (!folder) return { started: false };
    return this.runScan([folder]);
  }
  cancelScan() {
    if (!this.isScanning || !this.activeWorker) {
      return false;
    }
    const worker = this.activeWorker;
    this.activeWorker = null;
    this.isScanning = false;
    void worker.terminate();
    this.emitProgress({
      ...this.lastProgress,
      status: "cancelled",
      currentFile: void 0
    });
    this.emitLibraryUpdated();
    return true;
  }
  async runScan(targetFolders) {
    if (this.isScanning) {
      return { started: false };
    }
    if (targetFolders.length === 0) {
      this.emitProgress({
        status: "completed",
        totalFiles: 0,
        processedFiles: 0,
        addedCount: 0,
        updatedCount: 0,
        missingCount: 0
      });
      return { started: true };
    }
    this.isScanning = true;
    let addedCount = 0;
    let updatedCount = 0;
    let missingCount = 0;
    this.emitProgress({
      status: "scanning",
      totalFiles: 0,
      processedFiles: 0,
      addedCount: 0,
      updatedCount: 0,
      missingCount: 0
    });
    const existingByFolder = {};
    for (const folder of targetFolders) {
      existingByFolder[folder.id] = Array.from(libraryRepo.getExistingTrackSignatures(folder.id).entries());
    }
    const workerPath = path.join(__dirname, "scanWorker.js");
    return new Promise((resolve) => {
      const worker = new worker_threads.Worker(workerPath, {
        workerData: {
          folders: targetFolders.map((f) => ({ id: f.id, path: f.path })),
          artworkCacheDir: getArtworkCacheDir(),
          existingByFolder
        }
      });
      this.activeWorker = worker;
      resolve({ started: true });
      worker.on(
        "message",
        (msg) => {
          if (this.activeWorker !== worker) return;
          if (msg.type === "missing" && msg.filePaths) {
            missingCount += libraryRepo.markTracksMissingByPath(msg.filePaths);
          } else if (msg.type === "restored" && msg.trackIds) {
            updatedCount += libraryRepo.restoreTracksById(msg.trackIds);
          } else if (msg.type === "batch" && msg.items) {
            const res = libraryRepo.upsertScannedBatch(msg.items);
            addedCount += res.added;
            updatedCount += res.updated;
          } else if (msg.type === "progress") {
            this.emitProgress({
              status: "scanning",
              totalFiles: msg.totalFiles ?? 0,
              processedFiles: msg.processedFiles ?? 0,
              addedCount,
              updatedCount,
              missingCount,
              currentFile: msg.currentFile
            });
          } else if (msg.type === "done") {
            for (const folder of targetFolders) {
              foldersRepo.markScanned(folder.id);
            }
            this.isScanning = false;
            this.activeWorker = null;
            this.emitProgress({
              status: "completed",
              totalFiles: msg.totalFiles ?? 0,
              processedFiles: msg.processedFiles ?? 0,
              addedCount,
              updatedCount,
              missingCount
            });
            this.emitLibraryUpdated();
          }
        }
      );
      worker.on("error", (err) => {
        if (this.activeWorker !== worker) return;
        this.isScanning = false;
        this.activeWorker = null;
        this.emitProgress({
          status: "error",
          totalFiles: 0,
          processedFiles: 0,
          addedCount,
          updatedCount,
          missingCount,
          error: err.message
        });
      });
      worker.on("exit", () => {
        if (this.activeWorker === worker) {
          this.isScanning = false;
          this.activeWorker = null;
        }
      });
    });
  }
  shutdown() {
    this.stopWatching();
    if (this.activeWorker) {
      void this.activeWorker.terminate();
      this.activeWorker = null;
    }
  }
}
electron.protocol.registerSchemesAsPrivileged([
  {
    scheme: "vibeplay-media",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: false
    }
  }
]);
const gotSingleInstanceLock = electron.app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  electron.app.quit();
}
let mainWindow = null;
let scanManager = null;
function configureSecurityHeaders() {
  electron.session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const isDev = Boolean(process.env.ELECTRON_RENDERER_URL);
    const csp = isDev ? "default-src 'self' http://localhost:* ws://localhost:*; script-src 'self' 'unsafe-inline' http://localhost:*; style-src 'self' 'unsafe-inline' http://localhost:*; media-src 'self' vibeplay-media:; img-src 'self' vibeplay-media: data:; connect-src 'self' http://localhost:* ws://localhost:*;" : "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self' vibeplay-media:; img-src 'self' vibeplay-media: data:; connect-src 'self'; object-src 'none'; base-uri 'self';";
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        "Content-Security-Policy": [csp]
      }
    });
  });
}
function createMainWindow() {
  const win = new electron.BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    backgroundColor: "#0e0f13",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      backgroundThrottling: false
    }
  });
  win.once("ready-to-show", () => {
    win.show();
  });
  win.on("maximize", () => {
    win.webContents.send("window:maximized-changed", true);
  });
  win.on("unmaximize", () => {
    win.webContents.send("window:maximized-changed", false);
  });
  win.on("close", (event) => {
    const settings = stateRepo.getAllSettings();
    if (!getAppQuitting() && settings.minimizeToTray === true) {
      event.preventDefault();
      win.hide();
    }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, url) => {
    const allowedOrigin = process.env.ELECTRON_RENDERER_URL;
    if (allowedOrigin && url.startsWith(allowedOrigin)) {
      return;
    }
    if (!allowedOrigin && url.startsWith("file://")) {
      return;
    }
    event.preventDefault();
  });
  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void win.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
  return win;
}
electron.app.on("second-instance", () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});
electron.app.whenReady().then(() => {
  electron.app.setAppUserModelId("com.vibeplay.desktop");
  configurePortableMode();
  initDatabase();
  registerMediaProtocol();
  configureSecurityHeaders();
  scanManager = new ScanManager(() => mainWindow);
  registerIpcHandlers({
    getMainWindow: () => mainWindow,
    triggerScanAll: () => scanManager.scanAll(),
    triggerScanFolder: (folderId) => scanManager.scanFolder(folderId),
    cancelScan: () => scanManager.cancelScan(),
    onFolderAdded: () => {
      scanManager?.startWatching();
      void scanManager?.scanAll();
    },
    onFolderRemoved: () => {
      scanManager?.startWatching();
      mainWindow?.webContents.send("library:updated");
    }
  });
  mainWindow = createMainWindow();
  createSystemTray(() => mainWindow);
  const settings = stateRepo.getAllSettings();
  if (settings.globalShortcutsEnabled !== false) {
    registerGlobalShortcuts(() => mainWindow);
  }
  scanManager.startWatching();
  mainWindow.once("ready-to-show", () => {
    void scanManager?.scanAll();
  });
});
electron.app.on("before-quit", () => {
  setAppQuitting(true);
});
electron.app.on("will-quit", () => {
  unregisterGlobalShortcuts();
  destroyTray();
  scanManager?.shutdown();
  closeDatabase();
});
electron.app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    electron.app.quit();
  }
});
