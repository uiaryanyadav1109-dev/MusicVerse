import type {
  Album,
  Artist,
  DuplicateGroup,
  Genre,
  LibraryStats,
  ListeningStats,
  LyricsData,
  MusicFolder,
  PlaybackState,
  Playlist,
  PlaylistDetail,
  ScanProgress,
  Track,
  TrackMetadataUpdate,
  TrackQueryOptions
} from './music';

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
  isPortable: boolean;
  userDataPath: string;
}

export interface VibePlayAPI {
  app: {
    getInfo: () => Promise<AppInfo>;
    notifyTrack: (title: string, body: string) => Promise<void>;
    onGlobalCommand: (callback: (cmd: 'toggle-play' | 'next' | 'previous') => void) => () => void;
  };
  window: {
    minimize: () => Promise<void>;
    toggleMaximize: () => Promise<boolean>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
    setMiniMode: (enabled: boolean) => Promise<void>;
    setAlwaysOnTop: (enabled: boolean) => Promise<void>;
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
    getListeningStats: () => Promise<ListeningStats>;
    findDuplicates: () => Promise<DuplicateGroup[]>;
    updateTrackMetadata: (update: TrackMetadataUpdate) => Promise<void>;
    backupDatabase: () => Promise<string | null>;
    restoreDatabase: () => Promise<boolean>;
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
    importM3u: () => Promise<Playlist | null>;
    exportM3u: (playlistId: number) => Promise<string | null>;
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
