import { create } from 'zustand';
import { libraryService } from '@/services/libraryService';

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
  | 'stats'
  | 'now-playing'
  | 'equalizer'
  | 'playlist'
  | 'settings';

export interface NavEntry {
  view: ActiveView;
  albumId?: string | null;
  artistId?: string | null;
  playlistId?: number | null;
  genreName?: string | null;
}

export type RightPanelMode = 'none' | 'queue' | 'lyrics';
export type ThemeMode = 'dark' | 'light' | 'amoled';

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
}

function applyAccentCss(hex: string): void {
  const root = document.documentElement.style;
  root.setProperty('--accent', hex);
  root.setProperty('--accent-hover', hex);
  const clean = hex.replace('#', '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    root.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, 0.18)`);
  }
}

interface UiState {
  activeView: ActiveView;
  selectedAlbumId: string | null;
  selectedArtistId: string | null;
  selectedPlaylistId: number | null;
  selectedGenre: string | null;
  history: NavEntry[];
  historyIndex: number;
  rightPanel: RightPanelMode;
  isEqOpen: boolean;
  isVisualizerOpen: boolean;
  isMobileNavOpen: boolean;
  isSidebarCollapsed: boolean;
  isMiniPlayer: boolean;
  isImportModalOpen: boolean;
  theme: ThemeMode;
  accentColor: string;
  confirmDialog: ConfirmDialogState | null;

  setView: (view: ActiveView) => void;
  openAlbum: (albumId: string) => void;
  openArtist: (artistId: string) => void;
  openGenre: (genreName: string) => void;
  openPlaylist: (playlistId: number) => void;
  goBack: () => void;
  goForward: () => void;
  toggleQueue: () => void;
  toggleLyrics: () => void;
  closeRightPanel: () => void;
  toggleEq: () => void;
  toggleVisualizer: () => void;
  toggleMobileNav: () => void;
  closeMobileNav: () => void;
  toggleSidebarCollapse: () => void;
  setSidebarCollapsed: (collapsed: boolean, persist?: boolean) => void;
  toggleMiniPlayer: () => void;
  openImportModal: () => void;
  closeImportModal: () => void;
  openConfirm: (dialog: ConfirmDialogState) => void;
  closeConfirm: () => void;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode, persist?: boolean) => void;
  setAccentColor: (hex: string, persist?: boolean) => void;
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
    return { isMobileNavOpen: false };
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
    selectedGenre: entry.genreName ?? null,
    isMobileNavOpen: false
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
  isMobileNavOpen: false,
  isSidebarCollapsed: false,
  isMiniPlayer: false,
  isImportModalOpen: false,
  theme: 'dark',
  accentColor: '#8b5cf6',
  confirmDialog: null,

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
  toggleMobileNav: () => set((s) => ({ isMobileNavOpen: !s.isMobileNavOpen })),
  closeMobileNav: () => set({ isMobileNavOpen: false }),
  toggleSidebarCollapse: () =>
    set((s) => {
      const next = !s.isSidebarCollapsed;
      void libraryService.setSetting('sidebarCollapsed', next);
      return { isSidebarCollapsed: next };
    }),
  setSidebarCollapsed: (collapsed, persist = true) => {
    if (persist) void libraryService.setSetting('sidebarCollapsed', collapsed);
    set({ isSidebarCollapsed: collapsed });
  },
  toggleMiniPlayer: () => set((s) => ({ isMiniPlayer: !s.isMiniPlayer })),
  openImportModal: () => set({ isImportModalOpen: true }),
  closeImportModal: () => set({ isImportModalOpen: false }),
  openConfirm: (confirmDialog) => set({ confirmDialog }),
  closeConfirm: () => set({ confirmDialog: null }),

  toggleTheme: () =>
    set((s) => {
      const order: ThemeMode[] = ['dark', 'amoled', 'light'];
      const next = order[(order.indexOf(s.theme) + 1) % order.length];
      document.documentElement.setAttribute('data-theme', next);
      void libraryService.setSetting('theme', next);
      return { theme: next };
    }),

  setTheme: (theme, persist = true) => {
    document.documentElement.setAttribute('data-theme', theme);
    if (persist) void libraryService.setSetting('theme', theme);
    set({ theme });
  },

  setAccentColor: (hex, persist = true) => {
    applyAccentCss(hex);
    if (persist) void libraryService.setSetting('accentColor', hex);
    set({ accentColor: hex });
  }
}));
