import { contextBridge, ipcRenderer } from 'electron';
import type { VibePlayAPI } from '@shared/types/ipc';
import type { ScanProgress } from '@shared/types/music';

function subscribe<T>(channel: string, callback: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T) => {
    callback(payload);
  };
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

const vibeplayApi: VibePlayAPI = {
  app: {
    getInfo: () => ipcRenderer.invoke('app:get-info'),
    notifyTrack: (title, body) => ipcRenderer.invoke('app:notify-track', { title, body }),
    onGlobalCommand: (callback) => subscribe<'toggle-play' | 'next' | 'previous'>('app:global-command', callback)
  },
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
    setMiniMode: (enabled) => ipcRenderer.invoke('window:set-mini-mode', enabled),
    setAlwaysOnTop: (enabled) => ipcRenderer.invoke('window:set-always-on-top', enabled),
    onMaximizedChange: (callback) => subscribe<boolean>('window:maximized-changed', callback)
  },
  folders: {
    list: () => ipcRenderer.invoke('folders:list'),
    addViaDialog: () => ipcRenderer.invoke('folders:add-via-dialog'),
    remove: (folderId) => ipcRenderer.invoke('folders:remove', folderId),
    setEnabled: (folderId, enabled) => ipcRenderer.invoke('folders:set-enabled', { folderId, enabled })
  },
  library: {
    getTracks: (options) => ipcRenderer.invoke('library:get-tracks', options),
    getAlbums: () => ipcRenderer.invoke('library:get-albums'),
    getAlbumDetail: (albumId) => ipcRenderer.invoke('library:get-album-detail', albumId),
    getArtists: () => ipcRenderer.invoke('library:get-artists'),
    getArtistDetail: (artistId) => ipcRenderer.invoke('library:get-artist-detail', artistId),
    getGenres: () => ipcRenderer.invoke('library:get-genres'),
    getGenreDetail: (genre) => ipcRenderer.invoke('library:get-genre-detail', genre),
    getLyrics: (trackId) => ipcRenderer.invoke('library:get-lyrics', trackId),
    search: (query) => ipcRenderer.invoke('library:search', query),
    toggleFavorite: (trackId) => ipcRenderer.invoke('library:toggle-favorite', trackId),
    recordPlay: (trackId) => ipcRenderer.invoke('library:record-play', trackId),
    getStats: () => ipcRenderer.invoke('library:get-stats'),
    getListeningStats: () => ipcRenderer.invoke('library:get-listening-stats'),
    findDuplicates: () => ipcRenderer.invoke('library:find-duplicates'),
    updateTrackMetadata: (update) => ipcRenderer.invoke('library:update-track-metadata', update),
    backupDatabase: () => ipcRenderer.invoke('library:backup-database'),
    restoreDatabase: () => ipcRenderer.invoke('library:restore-database'),
    purgeMissing: () => ipcRenderer.invoke('library:purge-missing'),
    scanAll: () => ipcRenderer.invoke('library:scan-all'),
    scanFolder: (folderId) => ipcRenderer.invoke('library:scan-folder', folderId),
    cancelScan: () => ipcRenderer.invoke('library:cancel-scan'),
    onScanProgress: (callback) => subscribe<ScanProgress>('library:scan-progress', callback),
    onLibraryUpdated: (callback) => {
      const listener = () => callback();
      ipcRenderer.on('library:updated', listener);
      return () => {
        ipcRenderer.removeListener('library:updated', listener);
      };
    }
  },
  playlists: {
    list: () => ipcRenderer.invoke('playlists:list'),
    get: (playlistId) => ipcRenderer.invoke('playlists:get', playlistId),
    create: (name, description) => ipcRenderer.invoke('playlists:create', { name, description }),
    rename: (playlistId, name) => ipcRenderer.invoke('playlists:rename', { playlistId, name }),
    delete: (playlistId) => ipcRenderer.invoke('playlists:delete', playlistId),
    addTrack: (playlistId, trackId) => ipcRenderer.invoke('playlists:add-track', { playlistId, trackId }),
    removeTrack: (playlistId, trackId) => ipcRenderer.invoke('playlists:remove-track', { playlistId, trackId }),
    reorder: (playlistId, orderedTrackIds) =>
      ipcRenderer.invoke('playlists:reorder', { playlistId, orderedTrackIds }),
    importM3u: () => ipcRenderer.invoke('playlists:import-m3u'),
    exportM3u: (playlistId) => ipcRenderer.invoke('playlists:export-m3u', playlistId)
  },
  playerState: {
    get: () => ipcRenderer.invoke('player-state:get'),
    save: (state) => ipcRenderer.invoke('player-state:save', state)
  },
  settings: {
    getAll: () => ipcRenderer.invoke('settings:get-all'),
    set: (key, value) => ipcRenderer.invoke('settings:set', { key, value })
  }
};

contextBridge.exposeInMainWorld('vibeplay', vibeplayApi);
