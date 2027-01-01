import { app, BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron';
import { existsSync } from 'fs';
import { readFile, writeFile } from 'fs/promises';
import { basename, dirname, extname, isAbsolute, join, resolve } from 'path';
import { parseFile } from 'music-metadata';
import type { AppInfo } from '@shared/types/ipc';
import {
  backupDatabaseToFile,
  isPortableMode,
  restoreDatabaseFromFile
} from '../db/connection';
import { foldersRepo } from '../db/repositories/foldersRepo';
import { libraryRepo } from '../db/repositories/libraryRepo';
import { playlistsRepo } from '../db/repositories/playlistsRepo';
import { stateRepo } from '../db/repositories/stateRepo';
import {
  registerGlobalShortcuts,
  showTrackNotification,
  unregisterGlobalShortcuts
} from '../trayAndShortcuts';
import {
  notifyTrackSchema,
  playbackStateSaveSchema,
  playlistCreateSchema,
  playlistRenameSchema,
  playlistReorderSchema,
  playlistTrackSchema,
  positiveIntSchema,
  searchQuerySchema,
  setFolderEnabledSchema,
  settingSetSchema,
  trackMetadataUpdateSchema,
  trackQueryOptionsSchema
} from './schemas';

function isValidSender(event: IpcMainInvokeEvent): boolean {
  const senderUrl = event.senderFrame?.url ?? '';
  if (process.env.ELECTRON_RENDERER_URL) {
    return senderUrl.startsWith(process.env.ELECTRON_RENDERER_URL);
  }
  return senderUrl.startsWith('file://');
}

function handleSecure<TArgs extends unknown[], TResult>(
  channel: string,
  handler: (event: IpcMainInvokeEvent, ...args: TArgs) => TResult | Promise<TResult>
): void {
  ipcMain.handle(channel, (event, ...args: TArgs) => {
    if (!isValidSender(event)) {
      throw new Error(`Unauthorized IPC sender on channel: ${channel}`);
    }
    return handler(event, ...args);
  });
}

export interface IpcDependencies {
  getMainWindow: () => BrowserWindow | null;
  triggerScanAll?: () => Promise<{ started: boolean }>;
  triggerScanFolder?: (folderId: number) => Promise<{ started: boolean }>;
  cancelScan?: () => boolean;
  onFolderAdded?: (folderIds: number[]) => void;
  onFolderRemoved?: (folderId: number) => void;
}

let savedNormalBounds: Electron.Rectangle | null = null;

export function registerIpcHandlers(deps: IpcDependencies): void {
  // App & Window
  handleSecure('app:get-info', (): AppInfo => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform,
    isPortable: isPortableMode(),
    userDataPath: app.getPath('userData')
  }));

  handleSecure('app:notify-track', (_event, rawPayload: unknown) => {
    const { title, body } = notifyTrackSchema.parse(rawPayload);
    const win = deps.getMainWindow();
    if (!win || win.isMinimized() || !win.isFocused()) {
      showTrackNotification(title, body);
    }
  });

  handleSecure('window:minimize', () => {
    deps.getMainWindow()?.minimize();
  });

  handleSecure('window:toggle-maximize', () => {
    const win = deps.getMainWindow();
    if (!win) return false;
    if (win.isMaximized()) {
      win.unmaximize();
      return false;
    }
    win.maximize();
    return true;
  });

  handleSecure('window:close', () => {
    deps.getMainWindow()?.close();
  });

  handleSecure('window:is-maximized', () => {
    return deps.getMainWindow()?.isMaximized() ?? false;
  });

  handleSecure('window:set-mini-mode', (_event, rawEnabled: unknown) => {
    const enabled = Boolean(rawEnabled);
    const win = deps.getMainWindow();
    if (!win) return;

    if (enabled) {
      if (win.isMaximized()) win.unmaximize();
      savedNormalBounds = win.getBounds();
      win.setMinimumSize(340, 150);
      win.setBounds({ width: 390, height: 170 });
    } else {
      win.setMinimumSize(960, 640);
      if (savedNormalBounds) {
        win.setBounds(savedNormalBounds);
        savedNormalBounds = null;
      } else {
        win.setSize(1280, 820);
      }
      win.setAlwaysOnTop(false);
    }
  });

  handleSecure('window:set-always-on-top', (_event, rawEnabled: unknown) => {
    deps.getMainWindow()?.setAlwaysOnTop(Boolean(rawEnabled));
  });

  // Folders
  handleSecure('folders:list', () => foldersRepo.list());

  handleSecure('folders:add-via-dialog', async () => {
    const win = deps.getMainWindow();
    const options: Electron.OpenDialogOptions = {
      properties: ['openDirectory', 'multiSelections'],
      title: 'Select Music Folder(s)'
    };
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);

    if (result.canceled || result.filePaths.length === 0) {
      return [];
    }
    const addedFolders = result.filePaths.map((p) => foldersRepo.add(p));
    deps.onFolderAdded?.(addedFolders.map((f) => f.id));
    return addedFolders;
  });

  handleSecure('folders:remove', (_event, rawFolderId: unknown) => {
    const folderId = positiveIntSchema.parse(rawFolderId);
    foldersRepo.remove(folderId);
    deps.onFolderRemoved?.(folderId);
  });

  handleSecure('folders:set-enabled', (_event, rawPayload: unknown) => {
    const { folderId, enabled } = setFolderEnabledSchema.parse(rawPayload);
    foldersRepo.setEnabled(folderId, enabled);
  });

  // Library
  handleSecure('library:get-tracks', (_event, rawOptions: unknown) => {
    const options = trackQueryOptionsSchema.parse(rawOptions);
    return libraryRepo.getTracks(options);
  });

  handleSecure('library:get-albums', () => libraryRepo.getAlbums());

  handleSecure('library:get-album-detail', (_event, rawAlbumId: unknown) => {
    const albumId = positiveIntSchema.parse(rawAlbumId);
    return libraryRepo.getAlbumDetail(albumId);
  });

  handleSecure('library:get-artists', () => libraryRepo.getArtists());

  handleSecure('library:get-artist-detail', (_event, rawArtistId: unknown) => {
    const artistId = positiveIntSchema.parse(rawArtistId);
    return libraryRepo.getArtistDetail(artistId);
  });

  handleSecure('library:get-genres', () => libraryRepo.getGenres());

  handleSecure('library:get-genre-detail', (_event, rawGenre: unknown) => {
    const genre = searchQuerySchema.parse(rawGenre);
    return libraryRepo.getGenreDetail(genre);
  });

  handleSecure('library:get-lyrics', async (_event, rawTrackId: unknown) => {
    const trackId = positiveIntSchema.parse(rawTrackId);
    const trackFile = libraryRepo.getTrackFileForStreaming(trackId);
    if (!trackFile) {
      return { trackId, text: null, source: 'none' as const };
    }

    // 1. Check for sidecar .lrc file next to the audio file
    const stem = basename(trackFile.filePath, extname(trackFile.filePath));
    const lrcPath = join(dirname(trackFile.filePath), `${stem}.lrc`);
    if (existsSync(lrcPath)) {
      try {
        const lrcText = await readFile(lrcPath, 'utf-8');
        if (lrcText.trim().length > 0) {
          return { trackId, text: lrcText, source: 'sidecar-lrc' as const };
        }
      } catch {
        // Fall through to embedded tag check
      }
    }

    // 2. Check embedded lyrics tag via music-metadata
    try {
      const meta = await parseFile(trackFile.filePath, { skipCovers: true });
      const rawLyrics = meta.common.lyrics?.[0];
      const text = typeof rawLyrics === 'string' ? rawLyrics : rawLyrics?.text;
      if (text && text.trim().length > 0) {
        return { trackId, text, source: 'embedded' as const };
      }
    } catch {
      // Ignore parse errors
    }

    return { trackId, text: null, source: 'none' as const };
  });

  handleSecure('library:search', (_event, rawQuery: unknown) => {
    const query = searchQuerySchema.parse(rawQuery);
    return libraryRepo.searchFts(query);
  });

  handleSecure('library:toggle-favorite', (_event, rawTrackId: unknown) => {
    const trackId = positiveIntSchema.parse(rawTrackId);
    return libraryRepo.toggleFavorite(trackId);
  });

  handleSecure('library:record-play', (_event, rawTrackId: unknown) => {
    const trackId = positiveIntSchema.parse(rawTrackId);
    libraryRepo.recordPlay(trackId);
  });

  handleSecure('library:get-stats', () => libraryRepo.getStats());

  handleSecure('library:get-listening-stats', () => libraryRepo.getListeningStats());

  handleSecure('library:find-duplicates', () => libraryRepo.findDuplicates());

  handleSecure('library:update-track-metadata', (_event, rawPayload: unknown) => {
    const payload = trackMetadataUpdateSchema.parse(rawPayload);
    libraryRepo.updateTrackMetadata(payload);
    deps.getMainWindow()?.webContents.send('library:updated');
  });

  handleSecure('library:backup-database', async () => {
    const win = deps.getMainWindow();
    const options: Electron.SaveDialogOptions = {
      title: 'Backup VibePlay Library Database',
      defaultPath: `vibeplay-backup-${new Date().toISOString().slice(0, 10)}.db`,
      filters: [{ name: 'SQLite Database', extensions: ['db'] }]
    };
    const res = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
    if (res.canceled || !res.filePath) return null;
    await backupDatabaseToFile(res.filePath);
    return res.filePath;
  });

  handleSecure('library:restore-database', async () => {
    const win = deps.getMainWindow();
    const options: Electron.OpenDialogOptions = {
      title: 'Restore VibePlay Library Database',
      properties: ['openFile'],
      filters: [{ name: 'SQLite Database', extensions: ['db'] }]
    };
    const res = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    if (res.canceled || res.filePaths.length === 0) return false;
    restoreDatabaseFromFile(res.filePaths[0]);
    deps.getMainWindow()?.webContents.send('library:updated');
    return true;
  });

  handleSecure('library:purge-missing', () => libraryRepo.purgeMissing());

  handleSecure('library:scan-all', async () => {
    if (deps.triggerScanAll) {
      return deps.triggerScanAll();
    }
    return { started: false };
  });

  handleSecure('library:scan-folder', async (_event, rawFolderId: unknown) => {
    const folderId = positiveIntSchema.parse(rawFolderId);
    if (deps.triggerScanFolder) {
      return deps.triggerScanFolder(folderId);
    }
    return { started: false };
  });

  handleSecure('library:cancel-scan', () => {
    return deps.cancelScan ? deps.cancelScan() : false;
  });

  // Playlists
  handleSecure('playlists:list', () => playlistsRepo.list());

  handleSecure('playlists:get', (_event, rawPlaylistId: unknown) => {
    const playlistId = positiveIntSchema.parse(rawPlaylistId);
    return playlistsRepo.get(playlistId);
  });

  handleSecure('playlists:create', (_event, rawPayload: unknown) => {
    const { name, description } = playlistCreateSchema.parse(rawPayload);
    return playlistsRepo.create(name, description);
  });

  handleSecure('playlists:rename', (_event, rawPayload: unknown) => {
    const { playlistId, name } = playlistRenameSchema.parse(rawPayload);
    playlistsRepo.rename(playlistId, name);
  });

  handleSecure('playlists:delete', (_event, rawPlaylistId: unknown) => {
    const playlistId = positiveIntSchema.parse(rawPlaylistId);
    playlistsRepo.delete(playlistId);
  });

  handleSecure('playlists:add-track', (_event, rawPayload: unknown) => {
    const { playlistId, trackId } = playlistTrackSchema.parse(rawPayload);
    playlistsRepo.addTrack(playlistId, trackId);
  });

  handleSecure('playlists:remove-track', (_event, rawPayload: unknown) => {
    const { playlistId, trackId } = playlistTrackSchema.parse(rawPayload);
    playlistsRepo.removeTrack(playlistId, trackId);
  });

  handleSecure('playlists:reorder', (_event, rawPayload: unknown) => {
    const { playlistId, orderedTrackIds } = playlistReorderSchema.parse(rawPayload);
    playlistsRepo.reorder(playlistId, orderedTrackIds);
  });

  handleSecure('playlists:import-m3u', async () => {
    const win = deps.getMainWindow();
    const options: Electron.OpenDialogOptions = {
      title: 'Import M3U Playlist',
      properties: ['openFile'],
      filters: [{ name: 'M3U Playlists', extensions: ['m3u', 'm3u8'] }]
    };
    const res = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    if (res.canceled || res.filePaths.length === 0) return null;

    const m3uPath = res.filePaths[0];
    const m3uDir = dirname(m3uPath);
    const content = await readFile(m3uPath, 'utf-8');
    const paths = content
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('#'))
      .map((entry) => (isAbsolute(entry) ? entry : resolve(m3uDir, entry)));

    const matchedIds = libraryRepo.findTrackIdsByPaths(paths);
    const playlistName = basename(m3uPath, extname(m3uPath));
    const playlist = playlistsRepo.create(playlistName);
    if (matchedIds.length > 0) {
      playlistsRepo.reorder(playlist.id, matchedIds);
    }
    return playlistsRepo.get(playlist.id);
  });

  handleSecure('playlists:export-m3u', async (_event, rawPlaylistId: unknown) => {
    const playlistId = positiveIntSchema.parse(rawPlaylistId);
    const playlist = playlistsRepo.get(playlistId);
    if (!playlist) return null;

    const win = deps.getMainWindow();
    const options: Electron.SaveDialogOptions = {
      title: 'Export Playlist as M3U',
      defaultPath: `${playlist.name}.m3u8`,
      filters: [{ name: 'M3U8 Playlist', extensions: ['m3u8', 'm3u'] }]
    };
    const res = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
    if (res.canceled || !res.filePath) return null;

    const rows = libraryRepo.getPlaylistTrackPaths(playlistId);
    const lines = ['#EXTM3U'];
    for (const r of rows) {
      lines.push(`#EXTINF:${Math.round(r.durationSec)},${r.artist} - ${r.title}`);
      lines.push(r.filePath);
    }
    await writeFile(res.filePath, lines.join('\n'), 'utf-8');
    return res.filePath;
  });

  // Player State & Settings
  handleSecure('player-state:get', () => stateRepo.getPlaybackState());

  handleSecure('player-state:save', (_event, rawPayload: unknown) => {
    const partial = playbackStateSaveSchema.parse(rawPayload);
    stateRepo.savePlaybackState(partial);
  });

  handleSecure('settings:get-all', () => stateRepo.getAllSettings());

  handleSecure('settings:set', (_event, rawPayload: unknown) => {
    const { key, value } = settingSetSchema.parse(rawPayload);
    stateRepo.setSetting(key, value);
    if (key === 'globalShortcutsEnabled') {
      if (value === false) {
        unregisterGlobalShortcuts();
      } else {
        registerGlobalShortcuts(deps.getMainWindow);
      }
    }
  });
}
