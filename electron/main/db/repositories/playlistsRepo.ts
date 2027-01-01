import type { Playlist, PlaylistDetail, Track } from '@shared/types/music';
import { getDb } from '../connection';

interface PlaylistRow {
  id: number;
  name: string;
  description: string | null;
  artwork_hash: string | null;
  trackCount: number;
  totalDurationSec: number;
  created_at: number;
  updated_at: number;
}

function mapPlaylist(row: PlaylistRow): Playlist {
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

export const playlistsRepo = {
  list(): Playlist[] {
    const rows = getDb()
      .prepare(`
        SELECT
          p.id, p.name, p.description, p.artwork_hash, p.created_at, p.updated_at,
          COUNT(pt.id) AS trackCount,
          COALESCE(SUM(t.duration_sec), 0) AS totalDurationSec
        FROM playlists p
        LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
        LEFT JOIN tracks t ON t.id = pt.track_id AND t.is_missing = 0
        GROUP BY p.id
        ORDER BY p.updated_at DESC, p.name COLLATE NOCASE ASC
      `)
      .all() as PlaylistRow[];
    return rows.map(mapPlaylist);
  },

  get(playlistId: number): PlaylistDetail | null {
    const row = getDb()
      .prepare(`
        SELECT
          p.id, p.name, p.description, p.artwork_hash, p.created_at, p.updated_at,
          COUNT(pt.id) AS trackCount,
          COALESCE(SUM(t.duration_sec), 0) AS totalDurationSec
        FROM playlists p
        LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
        LEFT JOIN tracks t ON t.id = pt.track_id AND t.is_missing = 0
        WHERE p.id = ?
        GROUP BY p.id
      `)
      .get(playlistId) as PlaylistRow | undefined;

    if (!row) return null;

    const trackRows = getDb()
      .prepare(`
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
      `)
      .all(playlistId) as Array<Omit<Track, 'lossless' | 'isFavorite' | 'isMissing'> & {
        lossless: number;
        isFavorite: number;
        isMissing: number;
      }>;

    const tracks: Track[] = trackRows.map((t) => ({
      ...t,
      lossless: t.lossless === 1,
      isFavorite: t.isFavorite === 1,
      isMissing: t.isMissing === 1
    }));

    return { ...mapPlaylist(row), tracks };
  },

  create(name: string, description?: string): Playlist {
    const now = Date.now();
    const res = getDb()
      .prepare('INSERT INTO playlists (name, description, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(name.trim(), description?.trim() ?? null, now, now);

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

  rename(playlistId: number, name: string): void {
    getDb()
      .prepare('UPDATE playlists SET name = ?, updated_at = ? WHERE id = ?')
      .run(name.trim(), Date.now(), playlistId);
  },

  delete(playlistId: number): void {
    getDb().prepare('DELETE FROM playlists WHERE id = ?').run(playlistId);
  },

  addTrack(playlistId: number, trackId: number): void {
    const db = getDb();
    const tx = db.transaction(() => {
      const maxPos = db
        .prepare('SELECT COALESCE(MAX(position), -1) AS maxPos FROM playlist_tracks WHERE playlist_id = ?')
        .get(playlistId) as { maxPos: number };
      const now = Date.now();
      db.prepare('INSERT INTO playlist_tracks (playlist_id, track_id, position, added_at) VALUES (?, ?, ?, ?)').run(
        playlistId,
        trackId,
        maxPos.maxPos + 1,
        now
      );
      db.prepare('UPDATE playlists SET updated_at = ? WHERE id = ?').run(now, playlistId);
    });
    tx();
  },

  removeTrack(playlistId: number, trackId: number): void {
    const db = getDb();
    const tx = db.transaction(() => {
      db.prepare('DELETE FROM playlist_tracks WHERE playlist_id = ? AND track_id = ?').run(playlistId, trackId);
      const remaining = db
        .prepare('SELECT id FROM playlist_tracks WHERE playlist_id = ? ORDER BY position ASC')
        .all(playlistId) as Array<{ id: number }>;
      const updatePos = db.prepare('UPDATE playlist_tracks SET position = ? WHERE id = ?');
      remaining.forEach((row, index) => updatePos.run(index, row.id));
      db.prepare('UPDATE playlists SET updated_at = ? WHERE id = ?').run(Date.now(), playlistId);
    });
    tx();
  },

  reorder(playlistId: number, orderedTrackIds: number[]): void {
    const db = getDb();
    const tx = db.transaction(() => {
      const now = Date.now();
      db.prepare('DELETE FROM playlist_tracks WHERE playlist_id = ?').run(playlistId);
      const insertStmt = db.prepare(
        'INSERT INTO playlist_tracks (playlist_id, track_id, position, added_at) VALUES (?, ?, ?, ?)'
      );
      orderedTrackIds.forEach((trackId, index) => {
        insertStmt.run(playlistId, trackId, index, now);
      });
      db.prepare('UPDATE playlists SET updated_at = ? WHERE id = ?').run(now, playlistId);
    });
    tx();
  }
};
