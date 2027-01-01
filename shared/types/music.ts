export type RepeatMode = 'off' | 'all' | 'one';

export interface MusicFolder {
  id: number;
  key: string;
  name: string;
  addedAt: number;
  lastScannedAt: number | null;
  dirHandle?: FileSystemDirectoryHandle;
  permissionState: 'granted' | 'prompt' | 'denied' | 'fallback';
}

export interface Track {
  id: number;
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
  isFavorite: boolean;
  dateAdded: number;
  isMissing: boolean;
  fileHandle?: FileSystemFileHandle;
  audioBlob?: Blob;
}

export interface Album {
  id: string;
  title: string;
  artistName: string;
  year: number | null;
  artworkHash: string | null;
  trackCount: number;
  totalDurationSec: number;
}

export interface Artist {
  id: string;
  name: string;
  albumCount: number;
  trackCount: number;
}

export interface Genre {
  name: string;
  trackCount: number;
  totalDurationSec: number;
}

export interface Playlist {
  id: number;
  name: string;
  description: string | null;
  artworkHash: string | null;
  trackCount: number;
  totalDurationSec: number;
  createdAt: number;
  updatedAt: number;
}

export interface PlaylistDetail extends Playlist {
  tracks: Track[];
}

export interface PlaybackState {
  currentTrackId: number | null;
  queue: number[];
  queueIndex: number;
  positionSec: number;
  volume: number;
  isMuted: boolean;
  repeatMode: RepeatMode;
  shuffleEnabled: boolean;
  eqPreset: string;
  eqGains: number[];
}

export interface LibraryStats {
  totalTracks: number;
  totalAlbums: number;
  totalArtists: number;
  totalDurationSec: number;
  totalBytes: number;
  missingTracks: number;
}

export type ImportStage =
  | 'idle'
  | 'scanning'
  | 'detecting'
  | 'metadata'
  | 'saving'
  | 'completed'
  | 'cancelled'
  | 'error';

export interface FailedImportItem {
  fileName: string;
  reason: string;
}

export interface ScanProgress {
  status: 'idle' | 'scanning' | 'completed' | 'cancelled' | 'error';
  stage?: ImportStage;
  totalFiles: number;
  processedFiles: number;
  addedCount: number;
  updatedCount: number;
  skippedCount?: number;
  failedCount?: number;
  missingCount: number;
  currentFile?: string;
  error?: string;
  failedFiles?: FailedImportItem[];
}

export interface ImportHistoryEntry {
  id: number;
  timestamp: number;
  sourceName: string;
  addedCount: number;
  skippedCount: number;
  failedCount: number;
}

export interface ListeningStats {
  totalPlays: number;
  mostPlayedTracks: Track[];
  mostPlayedArtists: Array<{ id: string; name: string; playCount: number; trackCount: number }>;
  recentlyAddedTracks: Track[];
}

export interface DuplicateGroup {
  key: string;
  title: string;
  artistName: string;
  tracks: Track[];
}

export interface TrackMetadataUpdate {
  trackId: number;
  title: string;
  artistName: string;
  albumTitle: string;
  albumArtist: string | null;
  genre: string | null;
  year: number | null;
  trackNumber: number | null;
}
