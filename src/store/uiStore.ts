import { create } from 'zustand';

export type ActiveView =
  | 'tracks'
  | 'albums'
  | 'album-detail'
  | 'artists'
  | 'artist-detail'
  | 'favorites'
  | 'recent'
  | 'playlist'
  | 'settings';

interface UiState {
  activeView: ActiveView;
  selectedAlbumId: number | null;
  selectedArtistId: number | null;
  selectedPlaylistId: number | null;
  isQueueOpen: boolean;
  isEqOpen: boolean;
  isVisualizerOpen: boolean;

  setView: (view: ActiveView) => void;
  openAlbum: (albumId: number) => void;
  openArtist: (artistId: number) => void;
  openPlaylist: (playlistId: number) => void;
  toggleQueue: () => void;
  toggleEq: () => void;
  toggleVisualizer: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeView: 'tracks',
  selectedAlbumId: null,
  selectedArtistId: null,
  selectedPlaylistId: null,
  isQueueOpen: false,
  isEqOpen: false,
  isVisualizerOpen: false,

  setView: (activeView) => set({ activeView }),
  openAlbum: (selectedAlbumId) => set({ activeView: 'album-detail', selectedAlbumId }),
  openArtist: (selectedArtistId) => set({ activeView: 'artist-detail', selectedArtistId }),
  openPlaylist: (selectedPlaylistId) => set({ activeView: 'playlist', selectedPlaylistId }),
  toggleQueue: () => set((s) => ({ isQueueOpen: !s.isQueueOpen })),
  toggleEq: () => set((s) => ({ isEqOpen: !s.isEqOpen })),
  toggleVisualizer: () => set((s) => ({ isVisualizerOpen: !s.isVisualizerOpen }))
}));
