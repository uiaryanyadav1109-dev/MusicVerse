import { BrowserWindow } from 'electron';
import chokidar, { type FSWatcher } from 'chokidar';
import { extname, join } from 'path';
import { Worker } from 'worker_threads';
import type { MusicFolder, ScanProgress } from '@shared/types/music';
import { getArtworkCacheDir } from '../db/connection';
import { foldersRepo } from '../db/repositories/foldersRepo';
import { libraryRepo, type ScannedTrackInput } from '../db/repositories/libraryRepo';

const SUPPORTED_EXTS = new Set(['.mp3', '.flac', '.wav', '.ogg', '.opus', '.m4a', '.aac', '.webm']);

export class ScanManager {
  private isScanning = false;
  private activeWorker: Worker | null = null;
  private watcher: FSWatcher | null = null;
  private rescanTimer: NodeJS.Timeout | null = null;
  private lastProgress: ScanProgress = {
    status: 'idle',
    totalFiles: 0,
    processedFiles: 0,
    addedCount: 0,
    updatedCount: 0,
    missingCount: 0
  };
  private getMainWindow: () => BrowserWindow | null;

  constructor(getMainWindow: () => BrowserWindow | null) {
    this.getMainWindow = getMainWindow;
  }

  private emitProgress(progress: ScanProgress): void {
    this.lastProgress = progress;
    this.getMainWindow()?.webContents.send('library:scan-progress', progress);
  }

  private emitLibraryUpdated(): void {
    this.getMainWindow()?.webContents.send('library:updated');
  }

  public startWatching(): void {
    this.stopWatching();
    const enabledFolders = foldersRepo.listEnabled();
    if (enabledFolders.length === 0) return;

    this.watcher = chokidar.watch(
      enabledFolders.map((f) => f.path),
      {
        ignoreInitial: true,
        persistent: true,
        awaitWriteFinish: {
          stabilityThreshold: 1200,
          pollInterval: 200
        }
      }
    );

    const scheduleRescan = (filePath: string) => {
      if (!SUPPORTED_EXTS.has(extname(filePath).toLowerCase())) return;
      if (this.rescanTimer) clearTimeout(this.rescanTimer);
      this.rescanTimer = setTimeout(() => {
        void this.scanAll();
      }, 1500);
    };

    this.watcher.on('add', scheduleRescan);
    this.watcher.on('change', scheduleRescan);
    this.watcher.on('unlink', scheduleRescan);
  }

  public stopWatching(): void {
    if (this.rescanTimer) {
      clearTimeout(this.rescanTimer);
      this.rescanTimer = null;
    }
    if (this.watcher) {
      void this.watcher.close();
      this.watcher = null;
    }
  }

  public async scanAll(): Promise<{ started: boolean }> {
    const enabledFolders = foldersRepo.listEnabled();
    return this.runScan(enabledFolders);
  }

  public async scanFolder(folderId: number): Promise<{ started: boolean }> {
    const folder = foldersRepo.list().find((f) => f.id === folderId && f.isEnabled);
    if (!folder) return { started: false };
    return this.runScan([folder]);
  }

  public cancelScan(): boolean {
    if (!this.isScanning || !this.activeWorker) {
      return false;
    }
    const worker = this.activeWorker;
    this.activeWorker = null;
    this.isScanning = false;
    void worker.terminate();
    this.emitProgress({
      ...this.lastProgress,
      status: 'cancelled',
      currentFile: undefined
    });
    this.emitLibraryUpdated();
    return true;
  }

  private async runScan(targetFolders: MusicFolder[]): Promise<{ started: boolean }> {
    if (this.isScanning) {
      return { started: false };
    }

    if (targetFolders.length === 0) {
      this.emitProgress({
        status: 'completed',
        totalFiles: 0,
        processedFiles: 0,
        addedCount: 0,
        updatedCount: 0,
        missingCount: 0
      });
      return { started: true };
    }

    this.isScanning = true;
    let addedCount = 0;
    let updatedCount = 0;
    let missingCount = 0;

    this.emitProgress({
      status: 'scanning',
      totalFiles: 0,
      processedFiles: 0,
      addedCount: 0,
      updatedCount: 0,
      missingCount: 0
    });

    const existingByFolder: Record<
      number,
      Array<[string, { id: number; fileSize: number; mtimeMs: number; isMissing: boolean }]>
    > = {};

    for (const folder of targetFolders) {
      existingByFolder[folder.id] = Array.from(libraryRepo.getExistingTrackSignatures(folder.id).entries());
    }

    const workerPath = join(__dirname, 'scanWorker.js');

    return new Promise((resolve) => {
      const worker = new Worker(workerPath, {
        workerData: {
          folders: targetFolders.map((f) => ({ id: f.id, path: f.path })),
          artworkCacheDir: getArtworkCacheDir(),
          existingByFolder
        }
      });

      this.activeWorker = worker;
      resolve({ started: true });

      worker.on(
        'message',
        (msg: {
          type: 'missing' | 'restored' | 'batch' | 'progress' | 'done';
          filePaths?: string[];
          trackIds?: number[];
          items?: ScannedTrackInput[];
          totalFiles?: number;
          processedFiles?: number;
          currentFile?: string;
        }) => {
          if (this.activeWorker !== worker) return;

          if (msg.type === 'missing' && msg.filePaths) {
            missingCount += libraryRepo.markTracksMissingByPath(msg.filePaths);
          } else if (msg.type === 'restored' && msg.trackIds) {
            updatedCount += libraryRepo.restoreTracksById(msg.trackIds);
          } else if (msg.type === 'batch' && msg.items) {
            const res = libraryRepo.upsertScannedBatch(msg.items);
            addedCount += res.added;
            updatedCount += res.updated;
          } else if (msg.type === 'progress') {
            this.emitProgress({
              status: 'scanning',
              totalFiles: msg.totalFiles ?? 0,
              processedFiles: msg.processedFiles ?? 0,
              addedCount,
              updatedCount,
              missingCount,
              currentFile: msg.currentFile
            });
          } else if (msg.type === 'done') {
            for (const folder of targetFolders) {
              foldersRepo.markScanned(folder.id);
            }
            this.isScanning = false;
            this.activeWorker = null;
            this.emitProgress({
              status: 'completed',
              totalFiles: msg.totalFiles ?? 0,
              processedFiles: msg.processedFiles ?? 0,
              addedCount,
              updatedCount,
              missingCount
            });
            this.emitLibraryUpdated();
          }
        }
      );

      worker.on('error', (err) => {
        if (this.activeWorker !== worker) return;
        this.isScanning = false;
        this.activeWorker = null;
        this.emitProgress({
          status: 'error',
          totalFiles: 0,
          processedFiles: 0,
          addedCount,
          updatedCount,
          missingCount,
          error: err.message
        });
      });

      worker.on('exit', () => {
        if (this.activeWorker === worker) {
          this.isScanning = false;
          this.activeWorker = null;
        }
      });
    });
  }

  public shutdown(): void {
    this.stopWatching();
    if (this.activeWorker) {
      void this.activeWorker.terminate();
      this.activeWorker = null;
    }
  }
}
