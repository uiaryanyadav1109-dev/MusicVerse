import { BrowserWindow } from 'electron';
import chokidar, { type FSWatcher } from 'chokidar';
import { extname, join } from 'path';
import { Worker } from 'worker_threads';
import type { ScanProgress } from '@shared/types/music';
import { getArtworkCacheDir } from '../db/connection';
import { foldersRepo } from '../db/repositories/foldersRepo';
import { libraryRepo, type ScannedTrackInput } from '../db/repositories/libraryRepo';

const SUPPORTED_EXTS = new Set(['.mp3', '.flac', '.wav', '.ogg', '.opus', '.m4a', '.aac', '.webm']);

export class ScanManager {
  private isScanning = false;
  private activeWorker: Worker | null = null;
  private watcher: FSWatcher | null = null;
  private rescanTimer: NodeJS.Timeout | null = null;
  private getMainWindow: () => BrowserWindow | null;

  constructor(getMainWindow: () => BrowserWindow | null) {
    this.getMainWindow = getMainWindow;
  }

  private emitProgress(progress: ScanProgress): void {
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
    if (this.isScanning) {
      return { started: false };
    }

    const enabledFolders = foldersRepo.listEnabled();
    if (enabledFolders.length === 0) {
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
      Array<[string, { id: number; fileSize: number; mtimeMs: number }]>
    > = {};

    for (const folder of enabledFolders) {
      existingByFolder[folder.id] = Array.from(libraryRepo.getExistingTrackSignatures(folder.id).entries());
    }

    const workerPath = join(__dirname, 'scanWorker.js');

    return new Promise((resolve) => {
      const worker = new Worker(workerPath, {
        workerData: {
          folders: enabledFolders.map((f) => ({ id: f.id, path: f.path })),
          artworkCacheDir: getArtworkCacheDir(),
          existingByFolder
        }
      });

      this.activeWorker = worker;
      resolve({ started: true });

      worker.on('message', (msg: {
        type: 'missing' | 'batch' | 'progress' | 'done';
        filePaths?: string[];
        items?: ScannedTrackInput[];
        totalFiles?: number;
        processedFiles?: number;
        currentFile?: string;
      }) => {
        if (msg.type === 'missing' && msg.filePaths) {
          missingCount += libraryRepo.markTracksMissingByPath(msg.filePaths);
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
          for (const folder of enabledFolders) {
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
      });

      worker.on('error', (err) => {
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
        this.isScanning = false;
        this.activeWorker = null;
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
