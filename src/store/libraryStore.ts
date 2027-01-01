import { create } from 'zustand';
import type {
  Album,
  Artist,
  Genre,
  LibraryStats,
  MusicFolder,
  Playlist,
  ScanProgress,
  Track
} from '@shared/types/music';

interface LibraryState {
  tracks: Track[];
  albums: Album[];
  artists: Artist[];
  genres: Genre[];
  playlists: Playlist[];
  folders: MusicFolder[];
  stats: LibraryStats | null;
  scanProgress: ScanProgress;
  searchQuery: string;
  searchResults: Track[] | null;
  isLoading: boolean;

  loadLibrary: () => Promise<Track[]>;
  refreshPlaylists: () => Promise<void>;
  refreshFolders: () => Promise<void>;
  setSearchQuery: (query: string) => Promise<void>;
  toggleFavorite: (trackId: number) => Promise<void>;
  addFolderViaDialog: () => Promise<void>;
  removeFolder: (folderId: number) => Promise<void>;
  scanAll: () => Promise<void>;
  scanFolder: (folderId: number) => Promise<void>;
  cancelScan: () => Promise<void>;
  purgeMissing: () => Promise<void>;
  setScanProgress: (progress: ScanProgress) => void;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  tracks: [],
  albums: [],
  artists: [],
  genres: [],
  playlists: [],
  folders: [],
  stats: null,
  scanProgress: {
    status: 'idle',
    totalFiles: 0,
    processedFiles: 0,
    addedCount: 0,
    updatedCount: 0,
    missingCount: 0
  },
  searchQuery: '',
  searchResults: null,
  isLoading: true,

  loadLibrary: async () => {
    set({ isLoading: true });
    const [tracks, albums, artists, genres, playlists, folders, stats] = await Promise.all([
      window.vibeplay.library.getTracks(),
      window.vibeplay.library.getAlbums(),
      window.vibeplay.library.getArtists(),
      window.vibeplay.library.getGenres(),
      window.vibeplay.playlists.list(),
      window.vibeplay.folders.list(),
      window.vibeplay.library.getStats()
    ]);
    set({ tracks, albums, artists, genres, playlists, folders, stats, isLoading: false });
    return tracks;
  },

  refreshPlaylists: async () => {
    const playlists = await window.vibeplay.playlists.list();
    set({ playlists });
  },

  refreshFolders: async () => {
    const folders = await window.vibeplay.folders.list();
    set({ folders });
  },

  setSearchQuery: async (query) => {
    set({ searchQuery: query });
    const trimmed = query.trim();
    if (!trimmed) {
      set({ searchResults: null });
      return;
    }
    const results = await window.vibeplay.library.search(trimmed);
    set({ searchResults: results });
  },

  toggleFavorite: async (trackId) => {
    const nextFav = await window.vibeplay.library.toggleFavorite(trackId);
    set((state) => ({
      tracks: state.tracks.map((t) => (t.id === trackId ? { ...t, isFavorite: nextFav } : t)),
      searchResults: state.searchResults
        ? state.searchResults.map((t) => (t.id === trackId ? { ...t, isFavorite: nextFav } : t))
        : null
    }));
  },

  addFolderViaDialog: async () => {
    const added = await window.vibeplay.folders.addViaDialog();
    if (added.length > 0) {
      await get().refreshFolders();
    }
  },

  removeFolder: async (folderId) => {
    await window.vibeplay.folders.remove(folderId);
    await get().loadLibrary();
  },

  scanAll: async () => {
    await window.vibeplay.library.scanAll();
  },

  scanFolder: async (folderId) => {
    await window.vibeplay.library.scanFolder(folderId);
  },

  cancelScan: async () => {
    await window.vibeplay.library.cancelScan();
  },

  purgeMissing: async () => {
    await window.vibeplay.library.purgeMissing();
    await get().loadLibrary();
  },

  setScanProgress: (progress) => set({ scanProgress: progress })
}));
