import type {
  Album,
  Artist,
  DuplicateGroup,
  Genre,
  LibraryStats,
  ListeningStats,
  Track,
  TrackMetadataUpdate,
  TrackQueryOptions
} from '@shared/types/music';
import { getDb } from '../connection';

interface TrackRow {
  id: number;
  folder_id: number;
  title: string;
  artist_id: number | null;
  artist_name: string | null;
  album_id: number | null;
  album_title: string | null;
  album_artist: string | null;
  genre: string | null;
  track_number: number | null;
  disc_number: number | null;
  year: number | null;
  duration_sec: number;
  bitrate: number | null;
  sample_rate: number | null;
  codec: string | null;
  lossless: number;
  artwork_hash: string | null;
  play_count: number;
  last_played_at: number | null;
  is_favorite: number;
  date_added: number;
  is_missing: number;
}

function mapTrack(row: TrackRow): Track {
  return {
    id: row.id,
    folderId: row.folder_id,
    title: row.title,
    artistId: row.artist_id,
    artistName: row.artist_name ?? 'Unknown Artist',
    albumId: row.album_id,
    albumTitle: row.album_title ?? 'Unknown Album',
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

export interface ScannedTrackInput {
  folderId: number;
  filePath: string;
  fileSize: number;
  mtimeMs: number;
  title: string;
  artistName: string;
  albumTitle: string;
  albumArtist: string | null;
  genre: string | null;
  trackNumber: number | null;
  discNumber: number | null;
  year: number | null;
  durationSec: number;
  bitrate: number | null;
  sampleRate: number | null;
  codec: string | null;
  lossless: boolean;
  artworkHash: string | null;
  artworkMimeType: string | null;
  artworkFilePath: string | null;
}

export const libraryRepo = {
  getTracks(options: TrackQueryOptions = {}): Track[] {
    const conditions: string[] = ['t.is_missing = 0'];
    const params: unknown[] = [];

    if (options.filter === 'favorites') {
      conditions.push('t.is_favorite = 1');
    } else if (options.filter === 'recent') {
      conditions.push('t.last_played_at IS NOT NULL');
    }

    if (options.albumId !== undefined) {
      conditions.push('t.album_id = ?');
      params.push(options.albumId);
    }

    if (options.artistId !== undefined) {
      conditions.push('t.artist_id = ?');
      params.push(options.artistId);
    }

    if (options.search && options.search.trim().length > 0) {
      const like = `%${options.search.trim()}%`;
      conditions.push('(t.title LIKE ? OR ar.name LIKE ? OR al.title LIKE ?)');
      params.push(like, like, like);
    }

    const sortColumnMap: Record<NonNullable<TrackQueryOptions['sortBy']>, string> = {
      title: 't.title COLLATE NOCASE',
      artist: 'ar.name COLLATE NOCASE',
      album: 'al.title COLLATE NOCASE',
      duration: 't.duration_sec',
      dateAdded: 't.date_added',
      playCount: 't.play_count'
    };

    const sortCol = options.filter === 'recent' && !options.sortBy
      ? 't.last_played_at'
      : sortColumnMap[options.sortBy ?? 'title'];
    const sortDir = options.filter === 'recent' && !options.sortDir
      ? 'DESC'
      : options.sortDir === 'desc' ? 'DESC' : 'ASC';

    const limitClause = options.limit ? `LIMIT ${Number(options.limit)} OFFSET ${Number(options.offset ?? 0)}` : '';
    const sql = `
      ${BASE_TRACK_SELECT}
      WHERE ${conditions.join(' AND ')}
      ORDER BY ${sortCol} ${sortDir}, t.disc_number ASC, t.track_number ASC
      ${limitClause}
    `;

    const rows = getDb().prepare(sql).all(...params) as TrackRow[];
    return rows.map(mapTrack);
  },

  searchFts(query: string): Track[] {
    const trimmed = query.trim();
    if (!trimmed) return [];

    // Escape FTS5 special tokens and append * for prefix matching
    const sanitized = trimmed
      .replace(/['"*()]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .map((term) => `"${term}"*`)
      .join(' ');

    if (!sanitized) return [];

    const sql = `
      ${BASE_TRACK_SELECT}
      INNER JOIN tracks_fts fts ON fts.rowid = t.id
      WHERE tracks_fts MATCH ? AND t.is_missing = 0
      ORDER BY rank
      LIMIT 200
    `;
    const rows = getDb().prepare(sql).all(sanitized) as TrackRow[];
    return rows.map(mapTrack);
  },

  getAlbums(): Album[] {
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
    return getDb().prepare(sql).all() as Album[];
  },

  getAlbumDetail(albumId: number): { album: Album; tracks: Track[] } | null {
    const album = getDb()
      .prepare(`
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
      `)
      .get(albumId) as Album | undefined;

    if (!album) return null;

    const tracks = getDb()
      .prepare(`
        ${BASE_TRACK_SELECT}
        WHERE t.album_id = ? AND t.is_missing = 0
        ORDER BY t.disc_number ASC, t.track_number ASC, t.title COLLATE NOCASE ASC
      `)
      .all(albumId) as TrackRow[];

    return { album, tracks: tracks.map(mapTrack) };
  },

  getArtists(): Artist[] {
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
    return getDb().prepare(sql).all() as Artist[];
  },

  getArtistDetail(artistId: number): { artist: Artist; albums: Album[]; tracks: Track[] } | null {
    const artist = getDb()
      .prepare(`
        SELECT
          ar.id,
          ar.name,
          COUNT(DISTINCT t.album_id) AS albumCount,
          COUNT(t.id) AS trackCount
        FROM artists ar
        LEFT JOIN tracks t ON t.artist_id = ar.id AND t.is_missing = 0
        WHERE ar.id = ?
        GROUP BY ar.id
      `)
      .get(artistId) as Artist | undefined;

    if (!artist) return null;

    const albums = getDb()
      .prepare(`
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
      `)
      .all(artistId) as Album[];

    const tracks = this.getTracks({ artistId });
    return { artist, albums, tracks };
  },

  getGenres(): Genre[] {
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
    return getDb().prepare(sql).all() as Genre[];
  },

  getGenreDetail(genre: string): { genre: string; tracks: Track[] } {
    const isUnknown = genre === 'Unknown Genre';
    const sql = isUnknown
      ? `${BASE_TRACK_SELECT} WHERE t.is_missing = 0 AND (t.genre IS NULL OR TRIM(t.genre) = '') ORDER BY t.title COLLATE NOCASE ASC`
      : `${BASE_TRACK_SELECT} WHERE t.is_missing = 0 AND TRIM(t.genre) = ? ORDER BY t.title COLLATE NOCASE ASC`;
    const rows = (isUnknown ? getDb().prepare(sql).all() : getDb().prepare(sql).all(genre)) as TrackRow[];
    return { genre, tracks: rows.map(mapTrack) };
  },

  toggleFavorite(trackId: number): boolean {
    const db = getDb();
    const row = db.prepare('SELECT is_favorite FROM tracks WHERE id = ?').get(trackId) as
      | { is_favorite: number }
      | undefined;
    if (!row) throw new Error('Track not found');
    const next = row.is_favorite === 1 ? 0 : 1;
    db.prepare('UPDATE tracks SET is_favorite = ? WHERE id = ?').run(next, trackId);
    return next === 1;
  },

  recordPlay(trackId: number): void {
    getDb()
      .prepare('UPDATE tracks SET play_count = play_count + 1, last_played_at = ? WHERE id = ?')
      .run(Date.now(), trackId);
  },

  getStats(): LibraryStats {
    const row = getDb()
      .prepare(`
        SELECT
          COUNT(CASE WHEN is_missing = 0 THEN 1 END) AS totalTracks,
          COUNT(DISTINCT CASE WHEN is_missing = 0 THEN album_id END) AS totalAlbums,
          COUNT(DISTINCT CASE WHEN is_missing = 0 THEN artist_id END) AS totalArtists,
          COALESCE(SUM(CASE WHEN is_missing = 0 THEN duration_sec ELSE 0 END), 0) AS totalDurationSec,
          COUNT(CASE WHEN is_missing = 1 THEN 1 END) AS missingTracks
        FROM tracks
      `)
      .get() as LibraryStats;
    return row;
  },

  purgeMissing(): number {
    const result = getDb().prepare('DELETE FROM tracks WHERE is_missing = 1').run();
    return result.changes;
  },

  getListeningStats(): ListeningStats {
    const db = getDb();
    const totalRow = db
      .prepare('SELECT COALESCE(SUM(play_count), 0) AS totalPlays FROM tracks WHERE is_missing = 0')
      .get() as { totalPlays: number };

    const mostPlayedRows = db
      .prepare(`
        ${BASE_TRACK_SELECT}
        WHERE t.is_missing = 0 AND t.play_count > 0
        ORDER BY t.play_count DESC, t.last_played_at DESC
        LIMIT 25
      `)
      .all() as TrackRow[];

    const mostPlayedArtists = db
      .prepare(`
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
      `)
      .all() as Array<{ id: number; name: string; playCount: number; trackCount: number }>;

    const recentlyAddedRows = db
      .prepare(`
        ${BASE_TRACK_SELECT}
        WHERE t.is_missing = 0
        ORDER BY t.date_added DESC
        LIMIT 25
      `)
      .all() as TrackRow[];

    return {
      totalPlays: totalRow.totalPlays,
      mostPlayedTracks: mostPlayedRows.map(mapTrack),
      mostPlayedArtists,
      recentlyAddedTracks: recentlyAddedRows.map(mapTrack)
    };
  },

  findDuplicates(): DuplicateGroup[] {
    const rows = getDb()
      .prepare(`
        ${BASE_TRACK_SELECT}
        WHERE t.is_missing = 0
        ORDER BY t.title COLLATE NOCASE ASC
      `)
      .all() as TrackRow[];

    const groups = new Map<string, Track[]>();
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

    const result: DuplicateGroup[] = [];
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

  updateTrackMetadata(update: TrackMetadataUpdate): void {
    const db = getDb();
    const now = Date.now();
    const tx = db.transaction(() => {
      const artistName = update.artistName.trim() || 'Unknown Artist';
      let artistRow = db.prepare('SELECT id FROM artists WHERE name = ?').get(artistName) as
        | { id: number }
        | undefined;
      if (!artistRow) {
        const res = db.prepare('INSERT INTO artists (name, created_at) VALUES (?, ?)').run(artistName, now);
        artistRow = { id: Number(res.lastInsertRowid) };
      }

      let albumArtistId = artistRow.id;
      const aaName = update.albumArtist?.trim() || null;
      if (aaName && aaName !== artistName) {
        let aaRow = db.prepare('SELECT id FROM artists WHERE name = ?').get(aaName) as
          | { id: number }
          | undefined;
        if (!aaRow) {
          const res = db.prepare('INSERT INTO artists (name, created_at) VALUES (?, ?)').run(aaName, now);
          aaRow = { id: Number(res.lastInsertRowid) };
        }
        albumArtistId = aaRow.id;
      }

      const albumTitle = update.albumTitle.trim() || 'Unknown Album';
      let albumRow = db
        .prepare('SELECT id FROM albums WHERE title = ? AND album_artist_id IS ?')
        .get(albumTitle, albumArtistId) as { id: number } | undefined;
      if (!albumRow) {
        const res = db
          .prepare('INSERT INTO albums (title, album_artist_id, year, created_at) VALUES (?, ?, ?, ?)')
          .run(albumTitle, albumArtistId, update.year, now);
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

      db.prepare('DELETE FROM tracks_fts WHERE rowid = ?').run(update.trackId);
      db.prepare('INSERT INTO tracks_fts (rowid, title, artist_name, album_title, genre) VALUES (?, ?, ?, ?, ?)').run(
        update.trackId,
        update.title.trim(),
        artistName,
        albumTitle,
        update.genre?.trim() ?? ''
      );
    });
    tx();
  },

  findTrackIdsByPaths(filePaths: string[]): number[] {
    if (filePaths.length === 0) return [];
    const db = getDb();
    const stmt = db.prepare('SELECT id FROM tracks WHERE file_path = ? AND is_missing = 0');
    const ids: number[] = [];
    for (const p of filePaths) {
      const row = stmt.get(p) as { id: number } | undefined;
      if (row) ids.push(row.id);
    }
    return ids;
  },

  getPlaylistTrackPaths(playlistId: number): Array<{ title: string; artist: string; durationSec: number; filePath: string }> {
    return getDb()
      .prepare(`
        SELECT t.title, COALESCE(ar.name, 'Unknown Artist') AS artist, t.duration_sec AS durationSec, t.file_path AS filePath
        FROM playlist_tracks pt
        INNER JOIN tracks t ON t.id = pt.track_id
        LEFT JOIN artists ar ON ar.id = t.artist_id
        WHERE pt.playlist_id = ? AND t.is_missing = 0
        ORDER BY pt.position ASC
      `)
      .all(playlistId) as Array<{ title: string; artist: string; durationSec: number; filePath: string }>;
  },

  getTrackFileForStreaming(trackId: number): { filePath: string; codec: string | null } | null {
    const row = getDb()
      .prepare(`
        SELECT t.file_path AS filePath, t.codec
        FROM tracks t
        INNER JOIN music_folders mf ON mf.id = t.folder_id
        WHERE t.id = ? AND t.is_missing = 0 AND mf.is_enabled = 1
      `)
      .get(trackId) as { filePath: string; codec: string | null } | undefined;
    return row ?? null;
  },

  getArtworkFilePath(hash: string): { filePath: string; mimeType: string } | null {
    const row = getDb()
      .prepare('SELECT file_path AS filePath, mime_type AS mimeType FROM artworks WHERE hash = ?')
      .get(hash) as { filePath: string; mimeType: string } | undefined;
    return row ?? null;
  },

  getExistingTrackSignatures(
    folderId: number
  ): Map<string, { id: number; fileSize: number; mtimeMs: number; isMissing: boolean }> {
    const rows = getDb()
      .prepare('SELECT id, file_path, file_size, mtime_ms, is_missing FROM tracks WHERE folder_id = ?')
      .all(folderId) as Array<{
      id: number;
      file_path: string;
      file_size: number;
      mtime_ms: number;
      is_missing: number;
    }>;

    const map = new Map<string, { id: number; fileSize: number; mtimeMs: number; isMissing: boolean }>();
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

  restoreTracksById(trackIds: number[]): number {
    if (trackIds.length === 0) return 0;
    const db = getDb();
    const stmt = db.prepare('UPDATE tracks SET is_missing = 0 WHERE id = ?');
    const tx = db.transaction((ids: number[]) => {
      let count = 0;
      for (const id of ids) {
        count += stmt.run(id).changes;
      }
      return count;
    });
    return tx(trackIds);
  },

  markTracksMissingByPath(filePaths: string[]): number {
    if (filePaths.length === 0) return 0;
    const db = getDb();
    const stmt = db.prepare('UPDATE tracks SET is_missing = 1 WHERE file_path = ?');
    const tx = db.transaction((paths: string[]) => {
      let count = 0;
      for (const p of paths) {
        count += stmt.run(p).changes;
      }
      return count;
    });
    return tx(filePaths);
  },

  upsertScannedBatch(items: ScannedTrackInput[]): { added: number; updated: number } {
    if (items.length === 0) return { added: 0, updated: 0 };
    const db = getDb();
    const now = Date.now();

    const insertArtwork = db.prepare(`
      INSERT OR IGNORE INTO artworks (hash, mime_type, file_path, created_at)
      VALUES (?, ?, ?, ?)
    `);
    const selectArtist = db.prepare('SELECT id FROM artists WHERE name = ?');
    const insertArtist = db.prepare('INSERT INTO artists (name, created_at) VALUES (?, ?)');
    const selectAlbum = db.prepare('SELECT id, artwork_hash FROM albums WHERE title = ? AND album_artist_id IS ?');
    const insertAlbum = db.prepare(
      'INSERT INTO albums (title, album_artist_id, year, artwork_hash, created_at) VALUES (?, ?, ?, ?, ?)'
    );
    const updateAlbumArtwork = db.prepare('UPDATE albums SET artwork_hash = ? WHERE id = ? AND artwork_hash IS NULL');
    const selectExistingTrack = db.prepare('SELECT id FROM tracks WHERE file_path = ?');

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

    const deleteFts = db.prepare('DELETE FROM tracks_fts WHERE rowid = ?');
    const insertFts = db.prepare(
      'INSERT INTO tracks_fts (rowid, title, artist_name, album_title, genre) VALUES (?, ?, ?, ?, ?)'
    );

    let added = 0;
    let updated = 0;

    const tx = db.transaction((batch: ScannedTrackInput[]) => {
      for (const item of batch) {
        if (item.artworkHash && item.artworkMimeType && item.artworkFilePath) {
          insertArtwork.run(item.artworkHash, item.artworkMimeType, item.artworkFilePath, now);
        }

        const artistName = item.artistName || 'Unknown Artist';
        let artistRow = selectArtist.get(artistName) as { id: number } | undefined;
        if (!artistRow) {
          const res = insertArtist.run(artistName, now);
          artistRow = { id: Number(res.lastInsertRowid) };
        }

        let albumArtistId = artistRow.id;
        if (item.albumArtist && item.albumArtist !== artistName) {
          let aaRow = selectArtist.get(item.albumArtist) as { id: number } | undefined;
          if (!aaRow) {
            const res = insertArtist.run(item.albumArtist, now);
            aaRow = { id: Number(res.lastInsertRowid) };
          }
          albumArtistId = aaRow.id;
        }

        const albumTitle = item.albumTitle || 'Unknown Album';
        let albumRow = selectAlbum.get(albumTitle, albumArtistId) as
          | { id: number; artwork_hash: string | null }
          | undefined;
        if (!albumRow) {
          const res = insertAlbum.run(albumTitle, albumArtistId, item.year, item.artworkHash, now);
          albumRow = { id: Number(res.lastInsertRowid), artwork_hash: item.artworkHash };
        } else if (item.artworkHash && !albumRow.artwork_hash) {
          updateAlbumArtwork.run(item.artworkHash, albumRow.id);
        }

        const existing = selectExistingTrack.get(item.filePath) as { id: number } | undefined;
        let trackId: number;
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
        insertFts.run(trackId, item.title, artistName, albumTitle, item.genre ?? '');
      }
    });

    tx(items);
    return { added, updated };
  }
};
