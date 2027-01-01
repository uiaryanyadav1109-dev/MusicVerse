import { create } from 'zustand';

export type ActiveView =
  | 'home'
  | 'tracks'
  | 'albums'
  | 'album-detail'
  | 'artists'
  | 'artist-detail'
  | 'genres'
  | 'genre-detail'
  | 'favorites'
  | 'recent'
  | 'playlist'
  | 'settings';

export interface NavEntry {
  view: ActiveView;
  albumId?: number | null;
  artistId?: number | null;
  playlistId?: number | null;
  genreName?: string | null;
}

export type RightPanelMode = 'none' | 'queue' | 'lyrics';
export type ThemeMode = 'obsidian' | 'midnight';

interface UiState {
  activeView: ActiveView;
  selectedAlbumId: number | null;
  selectedArtistId: number | null;
  selectedPlaylistId: number | null;
  selectedGenre: string | null;
  history: NavEntry[];
  historyIndex: number;
  rightPanel: RightPanelMode;
  isEqOpen: boolean;
  isVisualizerOpen: boolean;
  theme: ThemeMode;

  setView: (view: ActiveView) => void;
  openAlbum: (albumId: number) => void;
  openArtist: (artistId: number) => void;
  openGenre: (genreName: string) => void;
  openPlaylist: (playlistId: number) => void;
  goBack: () => void;
  goForward: () => void;
  toggleQueue: () => void;
  toggleLyrics: () => void;
  closeRightPanel: () => void;
  toggleEq: () => void;
  toggleVisualizer: () => void;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
}

function pushNav(state: UiState, entry: NavEntry): Partial<UiState> {
  const current = state.history[state.historyIndex];
  if (
    current &&
    current.view === entry.view &&
    current.albumId === entry.albumId &&
    current.artistId === entry.artistId &&
    current.playlistId === entry.playlistId &&
    current.genreName === entry.genreName
  ) {
    return {};
  }
  const sliced = state.history.slice(0, state.historyIndex + 1);
  const nextHistory = [...sliced, entry];
  return {
    history: nextHistory,
    historyIndex: nextHistory.length - 1,
    activeView: entry.view,
    selectedAlbumId: entry.albumId ?? null,
    selectedArtistId: entry.artistId ?? null,
    selectedPlaylistId: entry.playlistId ?? null,
    selectedGenre: entry.genreName ?? null
  };
}

export const useUiStore = create<UiState>((set) => ({
  activeView: 'home',
  selectedAlbumId: null,
  selectedArtistId: null,
  selectedPlaylistId: null,
  selectedGenre: null,
  history: [{ view: 'home' }],
  historyIndex: 0,
  rightPanel: 'none',
  isEqOpen: false,
  isVisualizerOpen: false,
  theme: 'obsidian',

  setView: (view) => set((s) => pushNav(s, { view })),
  openAlbum: (albumId) => set((s) => pushNav(s, { view: 'album-detail', albumId })),
  openArtist: (artistId) => set((s) => pushNav(s, { view: 'artist-detail', artistId })),
  openGenre: (genreName) => set((s) => pushNav(s, { view: 'genre-detail', genreName })),
  openPlaylist: (playlistId) => set((s) => pushNav(s, { view: 'playlist', playlistId })),

  goBack: () =>
    set((s) => {
      if (s.historyIndex <= 0) return {};
      const nextIdx = s.historyIndex - 1;
      const entry = s.history[nextIdx];
      return {
        historyIndex: nextIdx,
        activeView: entry.view,
        selectedAlbumId: entry.albumId ?? null,
        selectedArtistId: entry.artistId ?? null,
        selectedPlaylistId: entry.playlistId ?? null,
        selectedGenre: entry.genreName ?? null
      };
    }),

  goForward: () =>
    set((s) => {
      if (s.historyIndex >= s.history.length - 1) return {};
      const nextIdx = s.historyIndex + 1;
      const entry = s.history[nextIdx];
      return {
        historyIndex: nextIdx,
        activeView: entry.view,
        selectedAlbumId: entry.albumId ?? null,
        selectedArtistId: entry.artistId ?? null,
        selectedPlaylistId: entry.playlistId ?? null,
        selectedGenre: entry.genreName ?? null
      };
    }),

  toggleQueue: () => set((s) => ({ rightPanel: s.rightPanel === 'queue' ? 'none' : 'queue' })),
  toggleLyrics: () => set((s) => ({ rightPanel: s.rightPanel === 'lyrics' ? 'none' : 'lyrics' })),
  closeRightPanel: () => set({ rightPanel: 'none' }),
  toggleEq: () => set((s) => ({ isEqOpen: !s.isEqOpen })),
  toggleVisualizer: () => set((s) => ({ isVisualizerOpen: !s.isVisualizerOpen })),
  toggleTheme: () =>
    set((s) => {
      const next: ThemeMode = s.theme === 'obsidian' ? 'midnight' : 'obsidian';
      document.documentElement.setAttribute('data-theme', next);
      void window.vibeplay.settings.set('theme', next);
      return { theme: next };
    }),
  setTheme: (theme) => {
    document.documentElement.setAttribute('data-theme', theme);
    set({ theme });
  }
}));
