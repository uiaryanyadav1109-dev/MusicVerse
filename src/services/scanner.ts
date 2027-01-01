import { parseBlob } from 'music-metadata';
import type { FailedImportItem, ScanProgress } from '@shared/types/music';
import { db, type DbFolder, type DbTrack } from '@/db/database';
import {
  computeFastFileHash,
  hasValidAudioSignature,
  isValidRasterImage,
  MAX_COVER_BYTES,
  MAX_FOLDER_DEPTH,
  MAX_IMPORT_FILES,
  MAX_LRC_FILE_BYTES,
  MAX_SINGLE_AUDIO_FILE_BYTES,
  METADATA_PARSE_TIMEOUT_MS,
  sanitizeFileName,
  sanitizeMultilineText,
  sanitizeText
} from '@/utils/security';

async function parseBlobWithTimeout(file: Blob) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      parseBlob(file, { duration: true }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Metadata parsing timed out')), METADATA_PARSE_TIMEOUT_MS);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const SUPPORTED_AUDIO_EXTS = new Set([
  '.mp3',
  '.flac',
  '.wav',
  '.ogg',
  '.opus',
  '.m4a',
  '.aac',
  '.webm'
]);

const COVER_NAMES = new Set([
  'cover.jpg',
  'cover.png',
  'folder.jpg',
  'folder.png',
  'front.jpg',
  'front.png',
  'album.jpg',
  'album.png',
  'artwork.jpg',
  'artwork.png'
]);

let activeAbortController: AbortController | null = null;

function getExt(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '';
}

function getStem(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(0, idx) : name;
}

async function sha256Hex(buffer: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = buffer instanceof Uint8Array ? new Uint8Array(buffer) : new Uint8Array(buffer);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function cacheArtworkBlob(data: Uint8Array, mimeType: string): Promise<string> {
  const hash = await sha256Hex(data);
  const existing = await db.artworks.get(hash);
  if (!existing) {
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    await db.artworks.put({
      hash,
      mimeType: mimeType || 'image/jpeg',
      blob: new Blob([copy.buffer], { type: mimeType || 'image/jpeg' }),
      createdAt: Date.now()
    });
  }
  return hash;
}

interface DiscoveredHandle {
  fileKey: string;
  fileName: string;
  handle: FileSystemFileHandle;
  coverHandle?: FileSystemFileHandle;
  lrcHandle?: FileSystemFileHandle;
}

async function walkDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle,
  prefix: string,
  out: DiscoveredHandle[],
  signal: AbortSignal,
  depth = 0
): Promise<void> {
  if (signal.aborted || depth > MAX_FOLDER_DEPTH || out.length >= MAX_IMPORT_FILES) return;

  const filesInDir: Array<{ name: string; handle: FileSystemFileHandle }> = [];
  const subDirs: Array<{ name: string; handle: FileSystemDirectoryHandle }> = [];

  for await (const [name, handle] of dirHandle.entries()) {
    if (signal.aborted) return;
    if (handle.kind === 'directory') {
      subDirs.push({ name, handle: handle as FileSystemDirectoryHandle });
    } else if (handle.kind === 'file') {
      filesInDir.push({ name, handle: handle as FileSystemFileHandle });
    }
  }

  let folderCover: FileSystemFileHandle | undefined;
  const lrcMap = new Map<string, FileSystemFileHandle>();

  for (const f of filesInDir) {
    const lower = f.name.toLowerCase();
    if (!folderCover && COVER_NAMES.has(lower)) folderCover = f.handle;
    if (lower.endsWith('.lrc')) lrcMap.set(getStem(lower), f.handle);
  }

  for (const f of filesInDir) {
    if (SUPPORTED_AUDIO_EXTS.has(getExt(f.name))) {
      out.push({
        fileKey: `${prefix}/${f.name}`,
        fileName: f.name,
        handle: f.handle,
        coverHandle: folderCover,
        lrcHandle: lrcMap.get(getStem(f.name.toLowerCase()))
      });
    }
  }

  for (const sub of subDirs) {
    if (out.length >= MAX_IMPORT_FILES) break;
    await walkDirectoryHandle(sub.handle, `${prefix}/${sub.name}`, out, signal, depth + 1);
  }
}

export function cancelActiveScan(): boolean {
  if (!activeAbortController) return false;
  activeAbortController.abort();
  return true;
}

export interface ImportOptions {
  storeAudioInDb?: boolean;
}

export async function importFolderViaPicker(
  onProgress: (progress: ScanProgress) => void,
  options: ImportOptions = { storeAudioInDb: true }
): Promise<DbFolder | null> {
  if (!window.showDirectoryPicker) {
    throw new Error('Directory Picker is not supported in this browser.');
  }

  const dirHandle = await window.showDirectoryPicker({ mode: 'read' });
  const key = `fsa:${dirHandle.name}`;
  const existing = await db.folders.where('key').equals(key).first();

  let folderId: number;
  if (existing?.id) {
    folderId = existing.id;
    await db.folders.update(folderId, { dirHandle });
  } else {
    folderId = await db.folders.add({
      key,
      name: dirHandle.name,
      addedAt: Date.now(),
      lastScannedAt: null,
      dirHandle
    });
  }

  const folder = await db.folders.get(folderId);
  if (folder) {
    await scanDirectoryFolders([folder], onProgress, options);
  }
  return folder ?? null;
}

export async function scanDirectoryFolders(
  folders: DbFolder[],
  onProgress: (progress: ScanProgress) => void,
  options: ImportOptions = { storeAudioInDb: true }
): Promise<void> {
  if (activeAbortController) return;
  const controller = new AbortController();
  activeAbortController = controller;

  let addedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  let missingCount = 0;
  const failedFiles: FailedImportItem[] = [];

  onProgress({
    status: 'scanning',
    stage: 'scanning',
    totalFiles: 0,
    processedFiles: 0,
    addedCount: 0,
    updatedCount: 0,
    skippedCount: 0,
    failedCount: 0,
    missingCount: 0,
    failedFiles: []
  });

  try {
    const queue: Array<{ folderId: number; item: DiscoveredHandle }> = [];

    for (const folder of folders) {
      if (controller.signal.aborted) break;
      if (!folder.id || !folder.dirHandle) continue;

      const perm = await folder.dirHandle.queryPermission({ mode: 'read' });
      if (perm !== 'granted') {
        const req = await folder.dirHandle.requestPermission({ mode: 'read' });
        if (req !== 'granted') continue;
      }

      const discovered: DiscoveredHandle[] = [];
      await walkDirectoryHandle(folder.dirHandle, folder.key, discovered, controller.signal);
      if (controller.signal.aborted) break;

      const discoveredKeys = new Set(discovered.map((d) => d.fileKey));
      const existingTracks = await db.tracks.where('folderId').equals(folder.id).toArray();

      for (const t of existingTracks) {
        if (!discoveredKeys.has(t.fileKey) && t.isMissing === 0 && t.id) {
          await db.tracks.update(t.id, { isMissing: 1 });
          missingCount += 1;
        }
      }

      for (const item of discovered) {
        queue.push({ folderId: folder.id, item });
      }
    }

    const totalFiles = queue.length;
    let processedFiles = 0;

    onProgress({
      status: 'scanning',
      stage: 'detecting',
      totalFiles,
      processedFiles: 0,
      addedCount,
      updatedCount,
      skippedCount,
      failedCount: 0,
      missingCount,
      failedFiles: []
    });

    for (const { folderId, item } of queue) {
      if (controller.signal.aborted) {
        onProgress({
          status: 'cancelled',
          stage: 'cancelled',
          totalFiles,
          processedFiles,
          addedCount,
          updatedCount,
          skippedCount,
          failedCount: failedFiles.length,
          missingCount,
          failedFiles
        });
        return;
      }

      try {
        const file = await item.handle.getFile();
        if (file.size > MAX_SINGLE_AUDIO_FILE_BYTES) {
          failedFiles.push({ fileName: item.fileName, reason: 'Exceeds 500 MB file size limit' });
          processedFiles += 1;
          continue;
        }
        if (!(await hasValidAudioSignature(file))) {
          failedFiles.push({ fileName: item.fileName, reason: 'Invalid or unsupported audio signature' });
          processedFiles += 1;
          continue;
        }

        const existingByKey = await db.tracks.where('fileKey').equals(item.fileKey).first();
        if (
          existingByKey?.id &&
          existingByKey.fileSize === file.size &&
          Math.abs(existingByKey.mtimeMs - file.lastModified) < 1
        ) {
          if (existingByKey.isMissing === 1) {
            await db.tracks.update(existingByKey.id, {
              isMissing: 0,
              fileHandle: item.handle,
              ...(options.storeAudioInDb ? { audioBlob: file } : {})
            });
            updatedCount += 1;
          } else {
            skippedCount += 1;
          }
          processedFiles += 1;
          if (processedFiles % 5 === 0 || processedFiles === totalFiles) {
            onProgress({
              status: 'scanning',
              stage: 'metadata',
              totalFiles,
              processedFiles,
              addedCount,
              updatedCount,
              skippedCount,
              failedCount: failedFiles.length,
              missingCount,
              currentFile: item.fileName,
              failedFiles
            });
          }
          continue;
        }

        const contentHash = await computeFastFileHash(file);
        const dupByHash = await db.tracks.where('contentHash').equals(contentHash).first();
        if (dupByHash && dupByHash.isMissing === 0 && dupByHash.fileKey !== item.fileKey) {
          skippedCount += 1;
          processedFiles += 1;
          continue;
        }

        const meta = await parseBlobWithTimeout(file);
        const common = meta.common;
        const format = meta.format;

        let artworkHash: string | null = null;
        const picture = common.picture?.[0];
        if (
          picture &&
          picture.data.length > 0 &&
          picture.data.length <= MAX_COVER_BYTES &&
          isValidRasterImage(picture.data, picture.format)
        ) {
          artworkHash = await cacheArtworkBlob(picture.data, picture.format || 'image/jpeg');
        } else if (item.coverHandle) {
          try {
            const coverFile = await item.coverHandle.getFile();
            if (coverFile.size <= MAX_COVER_BYTES) {
              const coverBytes = new Uint8Array(await coverFile.arrayBuffer());
              if (isValidRasterImage(coverBytes, coverFile.type)) {
                artworkHash = await cacheArtworkBlob(coverBytes, coverFile.type || 'image/jpeg');
              }
            }
          } catch {
            // Ignore unreadable cover
          }
        }

        let lyricsText: string | null = null;
        if (item.lrcHandle) {
          try {
            const lrcFile = await item.lrcHandle.getFile();
            if (lrcFile.size <= MAX_LRC_FILE_BYTES) {
              const txt = sanitizeMultilineText(await lrcFile.text());
              if (txt.trim()) lyricsText = txt;
            }
          } catch {
            // Ignore
          }
        }
        if (!lyricsText && common.lyrics?.[0]) {
          const raw = common.lyrics[0];
          const txt = sanitizeMultilineText(typeof raw === 'string' ? raw : raw.text);
          if (txt.trim()) lyricsText = txt;
        }

        const trackData: Omit<DbTrack, 'id'> = {
          folderId,
          fileKey: item.fileKey,
          contentHash,
          fileName: sanitizeFileName(item.fileName, 260),
          fileSize: file.size,
          mtimeMs: file.lastModified,
          title: sanitizeText(common.title, 300) || sanitizeFileName(getStem(item.fileName), 300),
          artistName:
            sanitizeText(common.artist, 300) ||
            sanitizeText(common.albumartist, 300) ||
            'Unknown Artist',
          albumTitle: sanitizeText(common.album, 300) || 'Unknown Album',
          albumArtist: sanitizeText(common.albumartist, 300) || null,
          genre: sanitizeText(common.genre?.[0], 120) || null,
          trackNumber: common.track?.no ?? null,
          discNumber: common.disk?.no ?? null,
          year: common.year ?? null,
          durationSec: format.duration ?? 0,
          bitrate: format.bitrate ? Math.round(format.bitrate) : null,
          sampleRate: format.sampleRate ?? null,
          codec: format.codec ?? getExt(item.fileName).slice(1).toUpperCase(),
          lossless: Boolean(format.lossless),
          artworkHash,
          lyricsText,
          playCount: existingByKey?.playCount ?? 0,
          lastPlayedAt: existingByKey?.lastPlayedAt ?? null,
          isFavorite: existingByKey?.isFavorite ?? 0,
          dateAdded: existingByKey?.dateAdded ?? Date.now(),
          isMissing: 0,
          fileHandle: item.handle,
          ...(options.storeAudioInDb ? { audioBlob: file } : {})
        };

        if (existingByKey?.id) {
          await db.tracks.update(existingByKey.id, trackData);
          updatedCount += 1;
        } else {
          await db.tracks.add(trackData);
          addedCount += 1;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'QuotaExceededError') {
          onProgress({
            status: 'error',
            stage: 'error',
            totalFiles,
            processedFiles,
            addedCount,
            updatedCount,
            skippedCount,
            failedCount: failedFiles.length,
            missingCount,
            error: 'Browser storage quota exceeded. Free up space or use linked folder handles.',
            failedFiles
          });
          return;
        }
        failedFiles.push({
          fileName: item.fileName,
          reason: err instanceof Error ? err.message : 'Corrupted or unreadable file'
        });
      }

      processedFiles += 1;
      onProgress({
        status: 'scanning',
        stage: 'saving',
        totalFiles,
        processedFiles,
        addedCount,
        updatedCount,
        skippedCount,
        failedCount: failedFiles.length,
        missingCount,
        currentFile: item.fileName,
        failedFiles
      });
    }

    for (const f of folders) {
      if (f.id) await db.folders.update(f.id, { lastScannedAt: Date.now() });
    }

    await db.importHistory.add({
      timestamp: Date.now(),
      sourceName: folders.map((f) => f.name).join(', ') || 'Folder Scan',
      addedCount,
      skippedCount,
      failedCount: failedFiles.length
    });

    onProgress({
      status: 'completed',
      stage: 'completed',
      totalFiles,
      processedFiles,
      addedCount,
      updatedCount,
      skippedCount,
      failedCount: failedFiles.length,
      missingCount,
      failedFiles
    });
  } catch (err) {
    onProgress({
      status: 'error',
      stage: 'error',
      totalFiles: 0,
      processedFiles: 0,
      addedCount,
      updatedCount,
      skippedCount,
      failedCount: failedFiles.length,
      missingCount,
      error: err instanceof Error ? err.message : 'Scan failed',
      failedFiles
    });
  } finally {
    activeAbortController = null;
  }
}

export async function importFileList(
  fileList: FileList | File[],
  onProgress: (progress: ScanProgress) => void,
  sourceLabel?: string
): Promise<void> {
  if (activeAbortController) return;
  const controller = new AbortController();
  activeAbortController = controller;

  const allFiles = Array.from(fileList);
  const audioFiles = allFiles
    .filter((f) => SUPPORTED_AUDIO_EXTS.has(getExt(f.name)))
    .slice(0, MAX_IMPORT_FILES);
  const unsupportedCount = allFiles.length - audioFiles.length;

  const failedFiles: FailedImportItem[] = [];
  if (unsupportedCount > 0) {
    failedFiles.push({
      fileName: `${unsupportedCount} unsupported file(s)`,
      reason: 'Skipped non-audio file format'
    });
  }

  if (audioFiles.length === 0) {
    onProgress({
      status: 'completed',
      stage: 'completed',
      totalFiles: 0,
      processedFiles: 0,
      addedCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      failedCount: failedFiles.length,
      missingCount: 0,
      failedFiles
    });
    activeAbortController = null;
    return;
  }

  const folderName =
    sourceLabel || audioFiles[0].webkitRelativePath?.split('/')[0] || 'Imported Music';
  const key = `upload:${folderName}`;
  const existingFolder = await db.folders.where('key').equals(key).first();
  const folderId =
    existingFolder?.id ??
    (await db.folders.add({
      key,
      name: folderName,
      addedAt: Date.now(),
      lastScannedAt: Date.now()
    }));

  let addedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  onProgress({
    status: 'scanning',
    stage: 'detecting',
    totalFiles: audioFiles.length,
    processedFiles: 0,
    addedCount: 0,
    updatedCount: 0,
    skippedCount: 0,
    failedCount: failedFiles.length,
    missingCount: 0,
    failedFiles
  });

  try {
    for (let i = 0; i < audioFiles.length; i++) {
      if (controller.signal.aborted) {
        onProgress({
          status: 'cancelled',
          stage: 'cancelled',
          totalFiles: audioFiles.length,
          processedFiles: i,
          addedCount,
          updatedCount,
          skippedCount,
          failedCount: failedFiles.length,
          missingCount: 0,
          failedFiles
        });
        return;
      }

      const file = audioFiles[i];
      try {
        if (file.size > MAX_SINGLE_AUDIO_FILE_BYTES || !(await hasValidAudioSignature(file))) {
          failedFiles.push({
            fileName: file.name,
            reason: 'Invalid audio signature or exceeds 500 MB'
          });
          continue;
        }

        const contentHash = await computeFastFileHash(file);
        const dup = await db.tracks.where('contentHash').equals(contentHash).first();
        if (dup && dup.isMissing === 0) {
          skippedCount += 1;
          onProgress({
            status: 'scanning',
            stage: 'metadata',
            totalFiles: audioFiles.length,
            processedFiles: i + 1,
            addedCount,
            updatedCount,
            skippedCount,
            failedCount: failedFiles.length,
            missingCount: 0,
            currentFile: file.name,
            failedFiles
          });
          continue;
        }

        const relPath = file.webkitRelativePath || `${contentHash.slice(0, 12)}-${file.name}`;
        const fileKey = `${key}/${relPath}`;

        const meta = await parseBlobWithTimeout(file);
        const common = meta.common;
        const format = meta.format;

        let artworkHash: string | null = null;
        const picture = common.picture?.[0];
        if (
          picture &&
          picture.data.length > 0 &&
          picture.data.length <= MAX_COVER_BYTES &&
          isValidRasterImage(picture.data, picture.format)
        ) {
          artworkHash = await cacheArtworkBlob(picture.data, picture.format || 'image/jpeg');
        }

        let lyricsText: string | null = null;
        if (common.lyrics?.[0]) {
          const raw = common.lyrics[0];
          const txt = sanitizeMultilineText(typeof raw === 'string' ? raw : raw.text);
          if (txt.trim()) lyricsText = txt;
        }

        const existing = await db.tracks.where('fileKey').equals(fileKey).first();
        const data: Omit<DbTrack, 'id'> = {
          folderId,
          fileKey,
          contentHash,
          fileName: sanitizeFileName(file.name, 260),
          fileSize: file.size,
          mtimeMs: file.lastModified,
          title: sanitizeText(common.title, 300) || sanitizeFileName(getStem(file.name), 300),
          artistName:
            sanitizeText(common.artist, 300) ||
            sanitizeText(common.albumartist, 300) ||
            'Unknown Artist',
          albumTitle: sanitizeText(common.album, 300) || 'Unknown Album',
          albumArtist: sanitizeText(common.albumartist, 300) || null,
          genre: sanitizeText(common.genre?.[0], 120) || null,
          trackNumber: common.track?.no ?? null,
          discNumber: common.disk?.no ?? null,
          year: common.year ?? null,
          durationSec: format.duration ?? 0,
          bitrate: format.bitrate ? Math.round(format.bitrate) : null,
          sampleRate: format.sampleRate ?? null,
          codec: format.codec ?? getExt(file.name).slice(1).toUpperCase(),
          lossless: Boolean(format.lossless),
          artworkHash,
          lyricsText,
          playCount: existing?.playCount ?? 0,
          lastPlayedAt: existing?.lastPlayedAt ?? null,
          isFavorite: existing?.isFavorite ?? 0,
          dateAdded: existing?.dateAdded ?? Date.now(),
          isMissing: 0,
          audioBlob: file
        };

        if (existing?.id) {
          await db.tracks.update(existing.id, data);
          updatedCount += 1;
        } else {
          await db.tracks.add(data);
          addedCount += 1;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'QuotaExceededError') {
          onProgress({
            status: 'error',
            stage: 'error',
            totalFiles: audioFiles.length,
            processedFiles: i,
            addedCount,
            updatedCount,
            skippedCount,
            failedCount: failedFiles.length,
            missingCount: 0,
            error: 'Browser storage quota exceeded while saving music.',
            failedFiles
          });
          return;
        }
        failedFiles.push({
          fileName: file.name,
          reason: err instanceof Error ? err.message : 'Corrupted or unreadable file'
        });
      }

      onProgress({
        status: 'scanning',
        stage: 'saving',
        totalFiles: audioFiles.length,
        processedFiles: i + 1,
        addedCount,
        updatedCount,
        skippedCount,
        failedCount: failedFiles.length,
        missingCount: 0,
        currentFile: file.name,
        failedFiles
      });
    }

    await db.importHistory.add({
      timestamp: Date.now(),
      sourceName: folderName,
      addedCount,
      skippedCount,
      failedCount: failedFiles.length
    });

    onProgress({
      status: 'completed',
      stage: 'completed',
      totalFiles: audioFiles.length,
      processedFiles: audioFiles.length,
      addedCount,
      updatedCount,
      skippedCount,
      failedCount: failedFiles.length,
      missingCount: 0,
      failedFiles
    });
  } finally {
    activeAbortController = null;
  }
}

async function readEntryFiles(entry: FileSystemEntry, out: File[], depth = 0): Promise<void> {
  if (depth > MAX_FOLDER_DEPTH || out.length >= MAX_IMPORT_FILES) return;
  if (entry.isFile) {
    await new Promise<void>((resolve) => {
      (entry as FileSystemFileEntry).file(
        (file) => {
          if (out.length < MAX_IMPORT_FILES) out.push(file);
          resolve();
        },
        () => resolve()
      );
    });
  } else if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    await new Promise<void>((resolve) => {
      const readBatch = () => {
        reader.readEntries(
          async (entries) => {
            if (entries.length === 0 || out.length >= MAX_IMPORT_FILES) {
              resolve();
              return;
            }
            for (const child of entries) {
              await readEntryFiles(child, out, depth + 1);
            }
            readBatch();
          },
          () => resolve()
        );
      };
      readBatch();
    });
  }
}

export async function extractFilesFromDataTransfer(dataTransfer: DataTransfer): Promise<File[]> {
  const files: File[] = [];
  const items = Array.from(dataTransfer.items ?? []);
  const entries = items
    .map((item) => item.webkitGetAsEntry?.())
    .filter((entry): entry is FileSystemEntry => Boolean(entry));

  if (entries.length > 0) {
    for (const entry of entries) {
      await readEntryFiles(entry, files);
    }
    return files;
  }

  return Array.from(dataTransfer.files ?? []);
}
