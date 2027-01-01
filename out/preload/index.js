"use strict";
const electron = require("electron");
function subscribe(channel, callback) {
  const listener = (_event, payload) => {
    callback(payload);
  };
  electron.ipcRenderer.on(channel, listener);
  return () => {
    electron.ipcRenderer.removeListener(channel, listener);
  };
}
const vibeplayApi = {
  app: {
    getInfo: () => electron.ipcRenderer.invoke("app:get-info"),
    notifyTrack: (title, body) => electron.ipcRenderer.invoke("app:notify-track", { title, body }),
    onGlobalCommand: (callback) => subscribe("app:global-command", callback)
  },
  window: {
    minimize: () => electron.ipcRenderer.invoke("window:minimize"),
    toggleMaximize: () => electron.ipcRenderer.invoke("window:toggle-maximize"),
    close: () => electron.ipcRenderer.invoke("window:close"),
    isMaximized: () => electron.ipcRenderer.invoke("window:is-maximized"),
    setMiniMode: (enabled) => electron.ipcRenderer.invoke("window:set-mini-mode", enabled),
    setAlwaysOnTop: (enabled) => electron.ipcRenderer.invoke("window:set-always-on-top", enabled),
    onMaximizedChange: (callback) => subscribe("window:maximized-changed", callback)
  },
  folders: {
    list: () => electron.ipcRenderer.invoke("folders:list"),
    addViaDialog: () => electron.ipcRenderer.invoke("folders:add-via-dialog"),
    remove: (folderId) => electron.ipcRenderer.invoke("folders:remove", folderId),
    setEnabled: (folderId, enabled) => electron.ipcRenderer.invoke("folders:set-enabled", { folderId, enabled })
  },
  library: {
    getTracks: (options) => electron.ipcRenderer.invoke("library:get-tracks", options),
    getAlbums: () => electron.ipcRenderer.invoke("library:get-albums"),
    getAlbumDetail: (albumId) => electron.ipcRenderer.invoke("library:get-album-detail", albumId),
    getArtists: () => electron.ipcRenderer.invoke("library:get-artists"),
    getArtistDetail: (artistId) => electron.ipcRenderer.invoke("library:get-artist-detail", artistId),
    getGenres: () => electron.ipcRenderer.invoke("library:get-genres"),
    getGenreDetail: (genre) => electron.ipcRenderer.invoke("library:get-genre-detail", genre),
    getLyrics: (trackId) => electron.ipcRenderer.invoke("library:get-lyrics", trackId),
    search: (query) => electron.ipcRenderer.invoke("library:search", query),
    toggleFavorite: (trackId) => electron.ipcRenderer.invoke("library:toggle-favorite", trackId),
    recordPlay: (trackId) => electron.ipcRenderer.invoke("library:record-play", trackId),
    getStats: () => electron.ipcRenderer.invoke("library:get-stats"),
    getListeningStats: () => electron.ipcRenderer.invoke("library:get-listening-stats"),
    findDuplicates: () => electron.ipcRenderer.invoke("library:find-duplicates"),
    updateTrackMetadata: (update) => electron.ipcRenderer.invoke("library:update-track-metadata", update),
    backupDatabase: () => electron.ipcRenderer.invoke("library:backup-database"),
    restoreDatabase: () => electron.ipcRenderer.invoke("library:restore-database"),
    purgeMissing: () => electron.ipcRenderer.invoke("library:purge-missing"),
    scanAll: () => electron.ipcRenderer.invoke("library:scan-all"),
    scanFolder: (folderId) => electron.ipcRenderer.invoke("library:scan-folder", folderId),
    cancelScan: () => electron.ipcRenderer.invoke("library:cancel-scan"),
    onScanProgress: (callback) => subscribe("library:scan-progress", callback),
    onLibraryUpdated: (callback) => {
      const listener = () => callback();
      electron.ipcRenderer.on("library:updated", listener);
      return () => {
        electron.ipcRenderer.removeListener("library:updated", listener);
      };
    }
  },
  playlists: {
    list: () => electron.ipcRenderer.invoke("playlists:list"),
    get: (playlistId) => electron.ipcRenderer.invoke("playlists:get", playlistId),
    create: (name, description) => electron.ipcRenderer.invoke("playlists:create", { name, description }),
    rename: (playlistId, name) => electron.ipcRenderer.invoke("playlists:rename", { playlistId, name }),
    delete: (playlistId) => electron.ipcRenderer.invoke("playlists:delete", playlistId),
    addTrack: (playlistId, trackId) => electron.ipcRenderer.invoke("playlists:add-track", { playlistId, trackId }),
    removeTrack: (playlistId, trackId) => electron.ipcRenderer.invoke("playlists:remove-track", { playlistId, trackId }),
    reorder: (playlistId, orderedTrackIds) => electron.ipcRenderer.invoke("playlists:reorder", { playlistId, orderedTrackIds }),
    importM3u: () => electron.ipcRenderer.invoke("playlists:import-m3u"),
    exportM3u: (playlistId) => electron.ipcRenderer.invoke("playlists:export-m3u", playlistId)
  },
  playerState: {
    get: () => electron.ipcRenderer.invoke("player-state:get"),
    save: (state) => electron.ipcRenderer.invoke("player-state:save", state)
  },
  settings: {
    getAll: () => electron.ipcRenderer.invoke("settings:get-all"),
    set: (key, value) => electron.ipcRenderer.invoke("settings:set", { key, value })
  }
};
electron.contextBridge.exposeInMainWorld("vibeplay", vibeplayApi);
