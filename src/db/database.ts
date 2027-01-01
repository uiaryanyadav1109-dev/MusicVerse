import Dexie, { type Table } from 'dexie';
import type { PlaybackState } from '@shared/types/music';

export interface DbFolder {
  id?: number;
  key: string;
  name: string;
  addedAt: number;
  lastScannedAt: number | null;
  dirHandle?: FileSystemDirectoryHandle;
}

export interface DbTrack {
  id?: number;
  folderId: number;
  fileKey: string;
  contentHash?: string;
  fileName: string;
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
  lyricsText: string | null;
  playCount: number;
  lastPlayedAt: number | null;
  isFavorite: number; // 0 or 1 for IndexedDB indexing
  dateAdded: number;
  isMissing: number; // 0 or 1 for IndexedDB indexing
  fileHandle?: FileSystemFileHandle;
  audioBlob?: Blob;
}

export interface DbArtwork {
  hash: string;
  mimeType: string;
  blob: Blob;
  createdAt: number;
}

export interface DbPlaylist {
  id?: number;
  name: string;
  description: string | null;
  artworkHash: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface DbPlaylistTrack {
  id?: number;
  playlistId: number;
  trackId: number;
  position: number;
  addedAt: number;
}

export interface DbPlaybackState extends PlaybackState {
  id: string;
  updatedAt: number;
}

export interface DbSetting {
  key: string;
  value: unknown;
}

export interface DbImportHistory {
  id?: number;
  timestamp: number;
  sourceName: string;
  addedCount: number;
  skippedCount: number;
  failedCount: number;
}

class MusicVaultDB extends Dexie {
  folders!: Table<DbFolder, number>;
  tracks!: Table<DbTrack, number>;
  artworks!: Table<DbArtwork, string>;
  playlists!: Table<DbPlaylist, number>;
  playlistTracks!: Table<DbPlaylistTrack, number>;
  playbackState!: Table<DbPlaybackState, string>;
  settings!: Table<DbSetting, string>;
  importHistory!: Table<DbImportHistory, number>;

  constructor() {
    super('MusicVaultDB');
    this.version(1).stores({
      folders: '++id, &key, name, addedAt',
      tracks:
        '++id, folderId, &fileKey, title, artistName, albumTitle, genre, isFavorite, lastPlayedAt, dateAdded, isMissing',
      artworks: '&hash, createdAt',
      playlists: '++id, name, createdAt, updatedAt',
      playlistTracks: '++id, playlistId, trackId, position, [playlistId+position]',
      playbackState: '&id',
      settings: '&key'
    });
    this.version(2).stores({
      folders: '++id, &key, name, addedAt',
      tracks:
        '++id, folderId, &fileKey, contentHash, title, artistName, albumTitle, genre, isFavorite, lastPlayedAt, dateAdded, isMissing',
      artworks: '&hash, createdAt',
      playlists: '++id, name, createdAt, updatedAt',
      playlistTracks: '++id, playlistId, trackId, position, [playlistId+position]',
      playbackState: '&id',
      settings: '&key',
      importHistory: '++id, timestamp'
    });
  }
}

export const db = new MusicVaultDB();
