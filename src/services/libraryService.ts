import type {
  Album,
  Artist,
  DuplicateGroup,
  Genre,
  ImportHistoryEntry,
  LibraryStats,
  ListeningStats,
  MusicFolder,
  PlaybackState,
  Playlist,
  PlaylistDetail,
  Track,
  TrackMetadataUpdate
} from '@shared/types/music';
import { db, type DbTrack } from '@/db/database';
import { sanitizeText } from '@/utils/security';

function mapTrack(row: DbTrack): Track {
  return {
    id: row.id!,
    folderId: row.folderId,
    fileKey: row.fileKey,
    fileName: row.fileName,
    fileSize: row.fileSize,
    mtimeMs: row.mtimeMs,
    title: row.title,
    artistName: row.artistName,
    albumTitle: row.albumTitle,
    albumArtist: row.albumArtist,
    genre: row.genre,
    trackNumber: row.trackNumber,
    discNumber: row.discNumber,
    year: row.year,
    durationSec: row.durationSec,
    bitrate: row.bitrate,
    sampleRate: row.sampleRate,
    codec: row.codec,
    lossless: row.lossless,
    artworkHash: row.artworkHash,
    lyricsText: row.lyricsText,
    playCount: row.playCount,
    lastPlayedAt: row.lastPlayedAt,
    isFavorite: row.isFavorite === 1,
    dateAdded: row.dateAdded,
    isMissing: row.isMissing === 1,
    fileHandle: row.fileHandle,
    audioBlob: row.audioBlob
  };
}

export const libraryService = {
  async getFolders(): Promise<MusicFolder[]> {
    const rows = await db.folders.orderBy('addedAt').toArray();
    const out: MusicFolder[] = [];
    for (const f of rows) {
      let permissionState: MusicFolder['permissionState'] = 'fallback';
      if (f.dirHandle) {
        try {
          permissionState = await f.dirHandle.queryPermission({ mode: 'read' });
        } catch {
          permissionState = 'prompt';
        }
      }
      out.push({
        id: f.id!,
        key: f.key,
        name: f.name,
        addedAt: f.addedAt,
        lastScannedAt: f.lastScannedAt,
        dirHandle: f.dirHandle,
        permissionState
      });
    }
    return out;
  },

  async reauthorizeFolder(folderId: number): Promise<PermissionState> {
    const folder = await db.folders.get(folderId);
    if (!folder?.dirHandle) return 'granted';
    return folder.dirHandle.requestPermission({ mode: 'read' });
  },

  async reauthorizeAllFolders(): Promise<void> {
    const rows = await db.folders.toArray();
    for (const f of rows) {
      if (!f.dirHandle) continue;
      const state = await f.dirHandle.queryPermission({ mode: 'read' });
      if (state !== 'granted') {
        await f.dirHandle.requestPermission({ mode: 'read' });
      }
    }
  },

  async removeFolder(folderId: number): Promise<void> {
    await db.transaction('rw', db.folders, db.tracks, db.playlistTracks, async () => {
      const folderTracks = await db.tracks.where('folderId').equals(folderId).toArray();
      const trackIds = folderTracks.map((t) => t.id!).filter(Boolean);
      if (trackIds.length > 0) {
        await db.playlistTracks.where('trackId').anyOf(trackIds).delete();
      }
      await db.tracks.where('folderId').equals(folderId).delete();
      await db.folders.delete(folderId);
    });
  },

  async getTracks(): Promise<Track[]> {
    const rows = await db.tracks.where('isMissing').equals(0).toArray();
    return rows.map(mapTrack).sort((a, b) => a.title.localeCompare(b.title));
  },

  async getAlbums(): Promise<Album[]> {
    const tracks = await this.getTracks();
    const map = new Map<string, Album>();
    for (const t of tracks) {
      const key = `${t.albumTitle}::${t.albumArtist ?? t.artistName}`;
      const existing = map.get(key);
      if (existing) {
        existing.trackCount += 1;
        existing.totalDurationSec += t.durationSec;
        if (!existing.artworkHash && t.artworkHash) existing.artworkHash = t.artworkHash;
      } else {
        map.set(key, {
          id: key,
          title: t.albumTitle,
          artistName: t.albumArtist ?? t.artistName,
          year: t.year,
          artworkHash: t.artworkHash,
          trackCount: 1,
          totalDurationSec: t.durationSec
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.title.localeCompare(b.title));
  },

  async getAlbumDetail(albumId: string): Promise<{ album: Album; tracks: Track[] } | null> {
    const albums = await this.getAlbums();
    const album = albums.find((a) => a.id === albumId);
    if (!album) return null;
    const all = await this.getTracks();
    const tracks = all
      .filter((t) => `${t.albumTitle}::${t.albumArtist ?? t.artistName}` === albumId)
      .sort((a, b) => (a.discNumber ?? 1) - (b.discNumber ?? 1) || (a.trackNumber ?? 0) - (b.trackNumber ?? 0));
    return { album, tracks };
  },

  async getArtists(): Promise<Artist[]> {
    const tracks = await this.getTracks();
    const map = new Map<string, { albums: Set<string>; count: number }>();
    for (const t of tracks) {
      const entry = map.get(t.artistName) ?? { albums: new Set<string>(), count: 0 };
      entry.albums.add(t.albumTitle);
      entry.count += 1;
      map.set(t.artistName, entry);
    }
    return Array.from(map.entries())
      .map(([name, info]) => ({
        id: name,
        name,
        albumCount: info.albums.size,
        trackCount: info.count
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  async getArtistDetail(artistName: string): Promise<{ artist: Artist; albums: Album[]; tracks: Track[] } | null> {
    const all = await this.getTracks();
    const tracks = all.filter((t) => t.artistName === artistName);
    if (tracks.length === 0) return null;
    const allAlbums = await this.getAlbums();
    const albumSet = new Set(tracks.map((t) => `${t.albumTitle}::${t.albumArtist ?? t.artistName}`));
    const albums = allAlbums.filter((a) => albumSet.has(a.id));
    return {
      artist: { id: artistName, name: artistName, albumCount: albums.length, trackCount: tracks.length },
      albums,
      tracks
    };
  },

  async getGenres(): Promise<Genre[]> {
    const tracks = await this.getTracks();
    const map = new Map<string, { count: number; dur: number }>();
    for (const t of tracks) {
      const name = t.genre?.trim() || 'Unknown Genre';
      const entry = map.get(name) ?? { count: 0, dur: 0 };
      entry.count += 1;
      entry.dur += t.durationSec;
      map.set(name, entry);
    }
    return Array.from(map.entries())
      .map(([name, v]) => ({ name, trackCount: v.count, totalDurationSec: v.dur }))
      .sort((a, b) => b.trackCount - a.trackCount || a.name.localeCompare(b.name));
  },

  async getGenreDetail(genreName: string): Promise<{ genre: string; tracks: Track[] }> {
    const tracks = await this.getTracks();
    return {
      genre: genreName,
      tracks: tracks.filter((t) => (t.genre?.trim() || 'Unknown Genre') === genreName)
    };
  },

  async search(query: string): Promise<Track[]> {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const tracks = await this.getTracks();
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artistName.toLowerCase().includes(q) ||
        t.albumTitle.toLowerCase().includes(q) ||
        (t.genre && t.genre.toLowerCase().includes(q))
    );
  },

  async toggleFavorite(trackId: number): Promise<boolean> {
    const row = await db.tracks.get(trackId);
    if (!row) return false;
    const next = row.isFavorite === 1 ? 0 : 1;
    await db.tracks.update(trackId, { isFavorite: next });
    return next === 1;
  },

  async recordPlay(trackId: number): Promise<void> {
    const row = await db.tracks.get(trackId);
    if (!row) return;
    await db.tracks.update(trackId, {
      playCount: row.playCount + 1,
      lastPlayedAt: Date.now()
    });
  },

  async getStats(): Promise<LibraryStats> {
    const all = await db.tracks.toArray();
    const active = all.filter((t) => t.isMissing === 0);
    const albums = new Set(active.map((t) => `${t.albumTitle}::${t.albumArtist ?? t.artistName}`));
    const artists = new Set(active.map((t) => t.artistName));
    return {
      totalTracks: active.length,
      totalAlbums: albums.size,
      totalArtists: artists.size,
      totalDurationSec: active.reduce((acc, t) => acc + t.durationSec, 0),
      totalBytes: active.reduce((acc, t) => acc + (t.fileSize || 0), 0),
      missingTracks: all.length - active.length
    };
  },

  async getImportHistory(): Promise<ImportHistoryEntry[]> {
    const rows = await db.importHistory.orderBy('timestamp').reverse().limit(15).toArray();
    return rows.map((r) => ({
      id: r.id!,
      timestamp: r.timestamp,
      sourceName: r.sourceName,
      addedCount: r.addedCount,
      skippedCount: r.skippedCount,
      failedCount: r.failedCount
    }));
  },

  async clearAllLibrary(): Promise<void> {
    await db.transaction(
      'rw',
      [db.folders, db.tracks, db.artworks, db.playlists, db.playlistTracks, db.importHistory],
      async () => {
        await db.folders.clear();
        await db.tracks.clear();
        await db.artworks.clear();
        await db.playlists.clear();
        await db.playlistTracks.clear();
        await db.importHistory.clear();
      }
    );
  },

  async getListeningStats(): Promise<ListeningStats> {
    const tracks = await this.getTracks();
    const totalPlays = tracks.reduce((sum, t) => sum + t.playCount, 0);
    const mostPlayedTracks = tracks
      .filter((t) => t.playCount > 0)
      .sort((a, b) => b.playCount - a.playCount)
      .slice(0, 25);

    const artistMap = new Map<string, { playCount: number; trackCount: number }>();
    for (const t of tracks) {
      const entry = artistMap.get(t.artistName) ?? { playCount: 0, trackCount: 0 };
      entry.playCount += t.playCount;
      entry.trackCount += 1;
      artistMap.set(t.artistName, entry);
    }
    const mostPlayedArtists = Array.from(artistMap.entries())
      .map(([name, info]) => ({ id: name, name, ...info }))
      .filter((a) => a.playCount > 0)
      .sort((a, b) => b.playCount - a.playCount)
      .slice(0, 15);

    const recentlyAddedTracks = [...tracks].sort((a, b) => b.dateAdded - a.dateAdded).slice(0, 25);
    return { totalPlays, mostPlayedTracks, mostPlayedArtists, recentlyAddedTracks };
  },

  async findDuplicates(): Promise<DuplicateGroup[]> {
    const tracks = await this.getTracks();
    const groups = new Map<string, Track[]>();
    for (const t of tracks) {
      const key = `${t.title.trim().toLowerCase()}::${t.artistName.trim().toLowerCase()}`;
      const list = groups.get(key) ?? [];
      list.push(t);
      groups.set(key, list);
    }
    const result: DuplicateGroup[] = [];
    for (const [key, list] of groups.entries()) {
      if (list.length > 1) {
        result.push({ key, title: list[0].title, artistName: list[0].artistName, tracks: list });
      }
    }
    return result;
  },

  async updateTrackMetadata(update: TrackMetadataUpdate): Promise<void> {
    await db.tracks.update(update.trackId, {
      title: sanitizeText(update.title, 300) || 'Untitled',
      artistName: sanitizeText(update.artistName, 300) || 'Unknown Artist',
      albumTitle: sanitizeText(update.albumTitle, 300) || 'Unknown Album',
      albumArtist: sanitizeText(update.albumArtist, 300) || null,
      genre: sanitizeText(update.genre, 120) || null,
      year: update.year,
      trackNumber: update.trackNumber
    });
  },

  async purgeMissing(): Promise<number> {
    return db.tracks.where('isMissing').equals(1).delete();
  },

  // Playlists
  async getPlaylists(): Promise<Playlist[]> {
    const rows = await db.playlists.orderBy('updatedAt').reverse().toArray();
    const allTracks = new Map((await this.getTracks()).map((t) => [t.id, t]));
    const result: Playlist[] = [];

    for (const pl of rows) {
      const links = await db.playlistTracks.where('playlistId').equals(pl.id!).toArray();
      let dur = 0;
      let count = 0;
      for (const link of links) {
        const tr = allTracks.get(link.trackId);
        if (tr) {
          count += 1;
          dur += tr.durationSec;
        }
      }
      result.push({
        id: pl.id!,
        name: pl.name,
        description: pl.description,
        artworkHash: pl.artworkHash,
        trackCount: count,
        totalDurationSec: dur,
        createdAt: pl.createdAt,
        updatedAt: pl.updatedAt
      });
    }
    return result;
  },

  async getPlaylistDetail(playlistId: number): Promise<PlaylistDetail | null> {
    const pl = await db.playlists.get(playlistId);
    if (!pl) return null;
    const links = await db.playlistTracks
      .where('playlistId')
      .equals(playlistId)
      .sortBy('position');
    const allTracks = new Map((await this.getTracks()).map((t) => [t.id, t]));
    const tracks = links.map((l) => allTracks.get(l.trackId)).filter((t): t is Track => Boolean(t));
    return {
      id: pl.id!,
      name: pl.name,
      description: pl.description,
      artworkHash: pl.artworkHash,
      trackCount: tracks.length,
      totalDurationSec: tracks.reduce((s, t) => s + t.durationSec, 0),
      createdAt: pl.createdAt,
      updatedAt: pl.updatedAt,
      tracks
    };
  },

  async createPlaylist(name: string): Promise<Playlist> {
    const cleanName = sanitizeText(name, 120) || 'Untitled Playlist';
    const now = Date.now();
    const id = await db.playlists.add({
      name: cleanName,
      description: null,
      artworkHash: null,
      createdAt: now,
      updatedAt: now
    });
    return {
      id,
      name: cleanName,
      description: null,
      artworkHash: null,
      trackCount: 0,
      totalDurationSec: 0,
      createdAt: now,
      updatedAt: now
    };
  },

  async renamePlaylist(playlistId: number, name: string): Promise<void> {
    const cleanName = sanitizeText(name, 120);
    if (!cleanName) return;
    await db.playlists.update(playlistId, { name: cleanName, updatedAt: Date.now() });
  },

  async deletePlaylist(playlistId: number): Promise<void> {
    await db.transaction('rw', db.playlists, db.playlistTracks, async () => {
      await db.playlistTracks.where('playlistId').equals(playlistId).delete();
      await db.playlists.delete(playlistId);
    });
  },

  async addTrackToPlaylist(playlistId: number, trackId: number): Promise<void> {
    const links = await db.playlistTracks.where('playlistId').equals(playlistId).toArray();
    const maxPos = links.reduce((m, l) => Math.max(m, l.position), -1);
    const now = Date.now();
    await db.playlistTracks.add({ playlistId, trackId, position: maxPos + 1, addedAt: now });
    await db.playlists.update(playlistId, { updatedAt: now });
  },

  async removeTrackFromPlaylist(playlistId: number, trackId: number): Promise<void> {
    await db.playlistTracks
      .where('playlistId')
      .equals(playlistId)
      .filter((l) => l.trackId === trackId)
      .delete();
    await db.playlists.update(playlistId, { updatedAt: Date.now() });
  },

  async reorderPlaylist(playlistId: number, orderedTrackIds: number[]): Promise<void> {
    const now = Date.now();
    await db.transaction('rw', db.playlistTracks, db.playlists, async () => {
      await db.playlistTracks.where('playlistId').equals(playlistId).delete();
      const rows = orderedTrackIds.map((trackId, idx) => ({
        playlistId,
        trackId,
        position: idx,
        addedAt: now
      }));
      await db.playlistTracks.bulkAdd(rows);
      await db.playlists.update(playlistId, { updatedAt: now });
    });
  },

  // Playback State & Settings
  async getPlaybackState(): Promise<PlaybackState> {
    const row = await db.playbackState.get('current');
    if (!row) {
      return {
        currentTrackId: null,
        queue: [],
        queueIndex: -1,
        positionSec: 0,
        volume: 1,
        isMuted: false,
        repeatMode: 'off',
        shuffleEnabled: false,
        eqPreset: 'flat',
        eqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
      };
    }
    return row;
  },

  async savePlaybackState(partial: Partial<PlaybackState>): Promise<void> {
    const current = await this.getPlaybackState();
    await db.playbackState.put({
      ...current,
      ...partial,
      id: 'current',
      updatedAt: Date.now()
    });
  },

  async getAllSettings(): Promise<Record<string, unknown>> {
    const rows = await db.settings.toArray();
    const out: Record<string, unknown> = {};
    for (const r of rows) out[r.key] = r.value;
    return out;
  },

  async setSetting(key: string, value: unknown): Promise<void> {
    await db.settings.put({ key, value });
  },

  // M3U Export / Import
  async exportPlaylistM3u(playlistId: number): Promise<{ filename: string; content: string } | null> {
    const detail = await this.getPlaylistDetail(playlistId);
    if (!detail) return null;
    const lines = ['#EXTM3U'];
    for (const t of detail.tracks) {
      lines.push(`#EXTINF:${Math.round(t.durationSec)},${t.artistName} - ${t.title}`);
      lines.push(t.fileName);
    }
    return { filename: `${detail.name}.m3u8`, content: lines.join('\n') };
  },

  async importM3uText(name: string, content: string): Promise<Playlist> {
    const tracks = await this.getTracks();
    const byFileName = new Map(tracks.map((t) => [t.fileName.toLowerCase(), t.id]));
    const lines = content
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !l.startsWith('#'));

    const matchedIds: number[] = [];
    for (const line of lines) {
      const base = line.split(/[\\/]/).pop()?.toLowerCase();
      if (base) {
        const id = byFileName.get(base);
        if (id) matchedIds.push(id);
      }
    }

    const pl = await this.createPlaylist(name);
    if (matchedIds.length > 0) {
      await this.reorderPlaylist(pl.id, matchedIds);
    }
    return pl;
  },

  // JSON Backup & Restore (metadata, playlists, settings)
  async exportBackupJson(): Promise<string> {
    const [playlists, playlistTracks, settings] = await Promise.all([
      db.playlists.toArray(),
      db.playlistTracks.toArray(),
      db.settings.toArray()
    ]);
    return JSON.stringify({ version: 1, exportedAt: Date.now(), playlists, playlistTracks, settings }, null, 2);
  },

  previewBackupJson(jsonText: string): {
    exportedAt: number | null;
    playlistCount: number;
    playlistTrackCount: number;
    settingCount: number;
  } {
    if (jsonText.length > 5_000_000) {
      throw new Error('Backup file exceeds 5 MB limit.');
    }
    const parsed = JSON.parse(jsonText) as {
      version?: unknown;
      exportedAt?: unknown;
      playlists?: unknown;
      playlistTracks?: unknown;
      settings?: unknown;
    };
    if (parsed.version !== 1) {
      throw new Error('Unsupported MusicVault backup format.');
    }
    return {
      exportedAt: typeof parsed.exportedAt === 'number' ? parsed.exportedAt : null,
      playlistCount: Array.isArray(parsed.playlists) ? parsed.playlists.length : 0,
      playlistTrackCount: Array.isArray(parsed.playlistTracks) ? parsed.playlistTracks.length : 0,
      settingCount: Array.isArray(parsed.settings) ? parsed.settings.length : 0
    };
  },

  async importBackupJson(jsonText: string): Promise<void> {
    if (jsonText.length > 5_000_000) {
      throw new Error('Backup file is too large.');
    }
    const parsed = JSON.parse(jsonText) as {
      version?: unknown;
      playlists?: unknown;
      playlistTracks?: unknown;
      settings?: unknown;
    };
    if (parsed.version !== 1) throw new Error('Unsupported MusicVault backup format.');

    const ALLOWED_SETTINGS = new Set([
      'theme',
      'accentColor',
      'crossfadeSec',
      'gaplessEnabled',
      'playbackSpeed',
      'stereoBalance',
      'normalizationEnabled'
    ]);

    const validPlaylists = Array.isArray(parsed.playlists)
      ? parsed.playlists.filter(
          (p): p is { id?: number; name: string; description: string | null; artworkHash: string | null; createdAt: number; updatedAt: number } =>
            typeof p === 'object' &&
            p !== null &&
            typeof (p as { name?: unknown }).name === 'string' &&
            (p as { name: string }).name.trim().length > 0 &&
            (p as { name: string }).name.length <= 200
        )
      : [];

    const validLinks = Array.isArray(parsed.playlistTracks)
      ? parsed.playlistTracks.filter(
          (l): l is { playlistId: number; trackId: number; position: number; addedAt: number } =>
            typeof l === 'object' &&
            l !== null &&
            Number.isInteger((l as { playlistId?: unknown }).playlistId) &&
            Number.isInteger((l as { trackId?: unknown }).trackId) &&
            Number.isInteger((l as { position?: unknown }).position)
        )
      : [];

    const validSettings = Array.isArray(parsed.settings)
      ? parsed.settings.filter(
          (s): s is { key: string; value: unknown } =>
            typeof s === 'object' &&
            s !== null &&
            typeof (s as { key?: unknown }).key === 'string' &&
            ALLOWED_SETTINGS.has((s as { key: string }).key)
        )
      : [];

    await db.transaction('rw', db.playlists, db.playlistTracks, db.settings, async () => {
      await db.playlists.clear();
      if (validPlaylists.length > 0) await db.playlists.bulkAdd(validPlaylists);
      await db.playlistTracks.clear();
      if (validLinks.length > 0) await db.playlistTracks.bulkAdd(validLinks);
      if (validSettings.length > 0) await db.settings.bulkPut(validSettings);
    });
  }
};
