import { app, BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron';
import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import { dirname, extname, join, basename } from 'path';
import { parseFile } from 'music-metadata';
import type { AppInfo } from '@shared/types/ipc';
import { foldersRepo } from '../db/repositories/foldersRepo';
import { libraryRepo } from '../db/repositories/libraryRepo';
import { playlistsRepo } from '../db/repositories/playlistsRepo';
import { stateRepo } from '../db/repositories/stateRepo';
import {
  playbackStateSaveSchema,
  playlistCreateSchema,
  playlistRenameSchema,
  playlistReorderSchema,
  playlistTrackSchema,
  positiveIntSchema,
  searchQuerySchema,
  setFolderEnabledSchema,
  settingSetSchema,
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

export function registerIpcHandlers(deps: IpcDependencies): void {
  // App & Window
  handleSecure('app:get-info', (): AppInfo => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform
  }));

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
  });
}
