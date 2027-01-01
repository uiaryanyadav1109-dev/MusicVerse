import { create } from 'zustand';
import type {
  Album,
  Artist,
  Genre,
  ImportHistoryEntry,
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
  extractFilesFromDataTransfer,
  importFileList,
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
  importHistory: ImportHistoryEntry[];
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
  addFolderViaDialog: (storeAudioInDb?: boolean) => Promise<void>;
  importFilesFallback: (files: FileList | File[], sourceLabel?: string) => Promise<void>;
  importFromDataTransfer: (dataTransfer: DataTransfer) => Promise<void>;
  removeFolder: (folderId: number) => Promise<void>;
  scanAll: () => Promise<void>;
  scanFolder: (folderId: number) => Promise<void>;
  reauthorizeFolder: (folderId: number) => Promise<void>;
  reauthorizeAllFolders: () => Promise<void>;
  cancelScan: () => void;
  purgeMissing: () => Promise<void>;
  clearAllLibrary: () => Promise<void>;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  tracks: [],
  albums: [],
  artists: [],
  genres: [],
  playlists: [],
  folders: [],
  importHistory: [],
  stats: null,
  scanProgress: {
    status: 'idle',
    stage: 'idle',
    totalFiles: 0,
    processedFiles: 0,
    addedCount: 0,
    updatedCount: 0,
    skippedCount: 0,
    failedCount: 0,
    missingCount: 0
  },
  searchQuery: '',
  searchResults: null,
  isLoading: true,

  loadLibrary: async () => {
    set({ isLoading: true });
    const [tracks, albums, artists, genres, playlists, folders, stats, importHistory] =
      await Promise.all([
        libraryService.getTracks(),
        libraryService.getAlbums(),
        libraryService.getArtists(),
        libraryService.getGenres(),
        libraryService.getPlaylists(),
        libraryService.getFolders(),
        libraryService.getStats(),
        libraryService.getImportHistory()
      ]);
    set({
      tracks,
      albums,
      artists,
      genres,
      playlists,
      folders,
      stats,
      importHistory,
      isLoading: false
    });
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

  addFolderViaDialog: async (storeAudioInDb = true) => {
    await importFolderViaPicker(
      (progress) => set({ scanProgress: progress }),
      { storeAudioInDb }
    );
    await get().loadLibrary();
  },

  importFilesFallback: async (files, sourceLabel) => {
    await importFileList(files, (progress) => set({ scanProgress: progress }), sourceLabel);
    await get().loadLibrary();
  },

  importFromDataTransfer: async (dataTransfer) => {
    const files = await extractFilesFromDataTransfer(dataTransfer);
    if (files.length === 0) return;
    await importFileList(
      files,
      (progress) => set({ scanProgress: progress }),
      'Drag & Drop Import'
    );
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
  },

  clearAllLibrary: async () => {
    await libraryService.clearAllLibrary();
    await get().loadLibrary();
  }
}));
