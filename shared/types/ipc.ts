import type {
  Album,
  Artist,
  Genre,
  LibraryStats,
  LyricsData,
  MusicFolder,
  PlaybackState,
  Playlist,
  PlaylistDetail,
  ScanProgress,
  Track,
  TrackQueryOptions
} from './music';

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
}

export interface VibePlayAPI {
  app: {
    getInfo: () => Promise<AppInfo>;
  };
  window: {
    minimize: () => Promise<void>;
    toggleMaximize: () => Promise<boolean>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
    onMaximizedChange: (callback: (isMaximized: boolean) => void) => () => void;
  };
  folders: {
    list: () => Promise<MusicFolder[]>;
    addViaDialog: () => Promise<MusicFolder[]>;
    remove: (folderId: number) => Promise<void>;
    setEnabled: (folderId: number, enabled: boolean) => Promise<void>;
  };
  library: {
    getTracks: (options?: TrackQueryOptions) => Promise<Track[]>;
    getAlbums: () => Promise<Album[]>;
    getAlbumDetail: (albumId: number) => Promise<{ album: Album; tracks: Track[] } | null>;
    getArtists: () => Promise<Artist[]>;
    getArtistDetail: (artistId: number) => Promise<{ artist: Artist; albums: Album[]; tracks: Track[] } | null>;
    getGenres: () => Promise<Genre[]>;
    getGenreDetail: (genre: string) => Promise<{ genre: string; tracks: Track[] }>;
    getLyrics: (trackId: number) => Promise<LyricsData>;
    search: (query: string) => Promise<Track[]>;
    toggleFavorite: (trackId: number) => Promise<boolean>;
    recordPlay: (trackId: number) => Promise<void>;
    getStats: () => Promise<LibraryStats>;
    purgeMissing: () => Promise<number>;
    scanAll: () => Promise<{ started: boolean }>;
    scanFolder: (folderId: number) => Promise<{ started: boolean }>;
    cancelScan: () => Promise<boolean>;
    onScanProgress: (callback: (progress: ScanProgress) => void) => () => void;
    onLibraryUpdated: (callback: () => void) => () => void;
  };
  playlists: {
    list: () => Promise<Playlist[]>;
    get: (playlistId: number) => Promise<PlaylistDetail | null>;
    create: (name: string, description?: string) => Promise<Playlist>;
    rename: (playlistId: number, name: string) => Promise<void>;
    delete: (playlistId: number) => Promise<void>;
    addTrack: (playlistId: number, trackId: number) => Promise<void>;
    removeTrack: (playlistId: number, trackId: number) => Promise<void>;
    reorder: (playlistId: number, orderedTrackIds: number[]) => Promise<void>;
  };
  playerState: {
    get: () => Promise<PlaybackState>;
    save: (state: Partial<PlaybackState>) => Promise<void>;
  };
  settings: {
    getAll: () => Promise<Record<string, unknown>>;
    set: (key: string, value: unknown) => Promise<void>;
  };
}
