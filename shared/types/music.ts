export type RepeatMode = 'off' | 'all' | 'one';

export interface MusicFolder {
  id: number;
  path: string;
  addedAt: number;
  lastScannedAt: number | null;
  isEnabled: boolean;
}

export interface Track {
  id: number;
  folderId: number;
  title: string;
  artistId: number | null;
  artistName: string;
  albumId: number | null;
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
  playCount: number;
  lastPlayedAt: number | null;
  isFavorite: boolean;
  dateAdded: number;
  isMissing: boolean;
}

export interface Album {
  id: number;
  title: string;
  artistId: number | null;
  artistName: string;
  year: number | null;
  artworkHash: string | null;
  trackCount: number;
  totalDurationSec: number;
}

export interface Artist {
  id: number;
  name: string;
  albumCount: number;
  trackCount: number;
}

export interface Genre {
  name: string;
  trackCount: number;
  totalDurationSec: number;
}

export interface LyricsData {
  trackId: number;
  text: string | null;
  source: 'sidecar-lrc' | 'embedded' | 'none';
}

export interface ListeningStats {
  totalPlays: number;
  mostPlayedTracks: Track[];
  mostPlayedArtists: Array<{ id: number; name: string; playCount: number; trackCount: number }>;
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
  missingTracks: number;
}

export interface ScanProgress {
  status: 'idle' | 'scanning' | 'completed' | 'cancelled' | 'error';
  totalFiles: number;
  processedFiles: number;
  addedCount: number;
  updatedCount: number;
  missingCount: number;
  currentFile?: string;
  error?: string;
}

export interface TrackQueryOptions {
  filter?: 'all' | 'favorites' | 'recent';
  albumId?: number;
  artistId?: number;
  search?: string;
  sortBy?: 'title' | 'artist' | 'album' | 'duration' | 'dateAdded' | 'playCount';
  sortDir?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}
