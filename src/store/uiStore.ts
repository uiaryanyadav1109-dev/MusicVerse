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
  | 'stats'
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
export type ThemeMode = 'dark' | 'light' | 'amoled';

function applyAccentCss(hex: string): void {
  const root = document.documentElement.style;
  root.setProperty('--accent', hex);
  root.setProperty('--accent-hover', hex);
  // Convert 6-digit hex to soft rgba(r,g,b,0.16)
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
  accentColor: string;
  isMiniPlayer: boolean;
  alwaysOnTop: boolean;
  notificationsEnabled: boolean;
  minimizeToTray: boolean;
  globalShortcutsEnabled: boolean;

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
  setAccentColor: (hex: string, persist?: boolean) => void;
  toggleMiniPlayer: () => Promise<void>;
  toggleAlwaysOnTop: () => Promise<void>;
  setNotificationsEnabled: (enabled: boolean, persist?: boolean) => void;
  setMinimizeToTray: (enabled: boolean, persist?: boolean) => void;
  setGlobalShortcutsEnabled: (enabled: boolean, persist?: boolean) => void;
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

export const useUiStore = create<UiState>((set, get) => ({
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
  theme: 'dark',
  accentColor: '#8b5cf6',
  isMiniPlayer: false,
  alwaysOnTop: false,
  notificationsEnabled: true,
  minimizeToTray: false,
  globalShortcutsEnabled: true,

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
      const order: ThemeMode[] = ['dark', 'amoled', 'light'];
      const next = order[(order.indexOf(s.theme) + 1) % order.length];
      document.documentElement.setAttribute('data-theme', next);
      void window.vibeplay.settings.set('theme', next);
      return { theme: next };
    }),

  setTheme: (theme) => {
    document.documentElement.setAttribute('data-theme', theme);
    void window.vibeplay.settings.set('theme', theme);
    set({ theme });
  },

  setAccentColor: (hex, persist = true) => {
    applyAccentCss(hex);
    if (persist) {
      void window.vibeplay.settings.set('accentColor', hex);
    }
    set({ accentColor: hex });
  },

  toggleMiniPlayer: async () => {
    const next = !get().isMiniPlayer;
    await window.vibeplay.window.setMiniMode(next);
    if (next && get().alwaysOnTop) {
      await window.vibeplay.window.setAlwaysOnTop(true);
    }
    set({ isMiniPlayer: next });
  },

  toggleAlwaysOnTop: async () => {
    const next = !get().alwaysOnTop;
    await window.vibeplay.window.setAlwaysOnTop(next);
    set({ alwaysOnTop: next });
  },

  setNotificationsEnabled: (enabled, persist = true) => {
    if (persist) void window.vibeplay.settings.set('notificationsEnabled', enabled);
    set({ notificationsEnabled: enabled });
  },

  setMinimizeToTray: (enabled, persist = true) => {
    if (persist) void window.vibeplay.settings.set('minimizeToTray', enabled);
    set({ minimizeToTray: enabled });
  },

  setGlobalShortcutsEnabled: (enabled, persist = true) => {
    if (persist) void window.vibeplay.settings.set('globalShortcutsEnabled', enabled);
    set({ globalShortcutsEnabled: enabled });
  }
}));
