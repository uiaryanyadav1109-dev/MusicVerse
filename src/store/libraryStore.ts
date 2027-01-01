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
import { db } from '@/db/database';
import { libraryService } from '@/services/libraryService';
import {
  cancelActiveScan,
  importFileListFallback,
  importFolderViaPicker,
  scanDirectoryFolders
} from '@/services/scanner';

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
  importFilesFallback: (files: FileList) => Promise<void>;
  removeFolder: (folderId: number) => Promise<void>;
  scanAll: () => Promise<void>;
  scanFolder: (folderId: number) => Promise<void>;
  reauthorizeFolder: (folderId: number) => Promise<void>;
  reauthorizeAllFolders: () => Promise<void>;
  cancelScan: () => void;
  purgeMissing: () => Promise<void>;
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
      libraryService.getTracks(),
      libraryService.getAlbums(),
      libraryService.getArtists(),
      libraryService.getGenres(),
      libraryService.getPlaylists(),
      libraryService.getFolders(),
      libraryService.getStats()
    ]);
    set({ tracks, albums, artists, genres, playlists, folders, stats, isLoading: false });
    return tracks;
  },

  refreshPlaylists: async () => {
    const playlists = await libraryService.getPlaylists();
    set({ playlists });
  },

  refreshFolders: async () => {
    const folders = await libraryService.getFolders();
    set({ folders });
  },

  setSearchQuery: async (query) => {
    set({ searchQuery: query });
    const trimmed = query.trim();
    if (!trimmed) {
      set({ searchResults: null });
      return;
    }
    const results = await libraryService.search(trimmed);
    set({ searchResults: results });
  },

  toggleFavorite: async (trackId) => {
    const nextFav = await libraryService.toggleFavorite(trackId);
    set((state) => ({
      tracks: state.tracks.map((t) => (t.id === trackId ? { ...t, isFavorite: nextFav } : t)),
      searchResults: state.searchResults
        ? state.searchResults.map((t) => (t.id === trackId ? { ...t, isFavorite: nextFav } : t))
        : null
    }));
  },

  addFolderViaDialog: async () => {
    await importFolderViaPicker((progress) => set({ scanProgress: progress }));
    await get().loadLibrary();
  },

  importFilesFallback: async (files) => {
    await importFileListFallback(files, (progress) => set({ scanProgress: progress }));
    await get().loadLibrary();
  },

  removeFolder: async (folderId) => {
    await libraryService.removeFolder(folderId);
    await get().loadLibrary();
  },

  scanAll: async () => {
    const folders = await db.folders.toArray();
    await scanDirectoryFolders(folders, (progress) => set({ scanProgress: progress }));
    await get().loadLibrary();
  },

  scanFolder: async (folderId) => {
    const folder = await db.folders.get(folderId);
    if (!folder) return;
    await scanDirectoryFolders([folder], (progress) => set({ scanProgress: progress }));
    await get().loadLibrary();
  },

  reauthorizeFolder: async (folderId) => {
    await libraryService.reauthorizeFolder(folderId);
    await get().refreshFolders();
  },

  reauthorizeAllFolders: async () => {
    await libraryService.reauthorizeAllFolders();
    await get().refreshFolders();
  },

  cancelScan: () => {
    cancelActiveScan();
  },

  purgeMissing: async () => {
    await libraryService.purgeMissing();
    await get().loadLibrary();
  }
}));
