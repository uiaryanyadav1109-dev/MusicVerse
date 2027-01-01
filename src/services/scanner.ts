import { parseBlob } from 'music-metadata';
import type { ScanProgress } from '@shared/types/music';
import { db, type DbFolder, type DbTrack } from '@/db/database';
import {
  hasValidAudioSignature,
  MAX_COVER_BYTES,
  MAX_LRC_FILE_BYTES,
  MAX_SINGLE_AUDIO_FILE_BYTES,
  sanitizeMultilineText,
  sanitizeText
} from '@/utils/security';

const SUPPORTED_EXTS = new Set(['.mp3', '.flac', '.wav', '.ogg', '.opus', '.m4a', '.aac', '.webm']);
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
  signal: AbortSignal
): Promise<void> {
  if (signal.aborted) return;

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
    if (!folderCover && COVER_NAMES.has(lower)) {
      folderCover = f.handle;
    }
    if (lower.endsWith('.lrc')) {
      lrcMap.set(getStem(lower), f.handle);
    }
  }

  for (const f of filesInDir) {
    if (SUPPORTED_EXTS.has(getExt(f.name))) {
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
    await walkDirectoryHandle(sub.handle, `${prefix}/${sub.name}`, out, signal);
  }
}

export function cancelActiveScan(): boolean {
  if (!activeAbortController) return false;
  activeAbortController.abort();
  return true;
}

export async function importFolderViaPicker(
  onProgress: (progress: ScanProgress) => void
): Promise<DbFolder | null> {
  if (!window.showDirectoryPicker) {
    throw new Error('Directory Picker is not supported in this browser. Use the folder file input instead.');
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
    await scanDirectoryFolders([folder], onProgress);
  }
  return folder ?? null;
}

export async function scanDirectoryFolders(
  folders: DbFolder[],
  onProgress: (progress: ScanProgress) => void
): Promise<void> {
  if (activeAbortController) return;
  const controller = new AbortController();
  activeAbortController = controller;

  let addedCount = 0;
  let updatedCount = 0;
  let missingCount = 0;

  onProgress({
    status: 'scanning',
    totalFiles: 0,
    processedFiles: 0,
    addedCount: 0,
    updatedCount: 0,
    missingCount: 0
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
      totalFiles,
      processedFiles: 0,
      addedCount,
      updatedCount,
      missingCount
    });

    for (const { folderId, item } of queue) {
      if (controller.signal.aborted) {
        onProgress({
          status: 'cancelled',
          totalFiles,
          processedFiles,
          addedCount,
          updatedCount,
          missingCount
        });
        return;
      }

      try {
        const file = await item.handle.getFile();
        if (file.size > MAX_SINGLE_AUDIO_FILE_BYTES || !(await hasValidAudioSignature(file))) {
          processedFiles += 1;
          continue;
        }
        const existing = await db.tracks.where('fileKey').equals(item.fileKey).first();

        if (
          existing?.id &&
          existing.fileSize === file.size &&
          Math.abs(existing.mtimeMs - file.lastModified) < 1
        ) {
          if (existing.isMissing === 1) {
            await db.tracks.update(existing.id, { isMissing: 0, fileHandle: item.handle });
            updatedCount += 1;
          }
          processedFiles += 1;
          if (processedFiles % 10 === 0 || processedFiles === totalFiles) {
            onProgress({
              status: 'scanning',
              totalFiles,
              processedFiles,
              addedCount,
              updatedCount,
              missingCount,
              currentFile: item.fileName
            });
          }
          continue;
        }

        const meta = await parseBlob(file, { duration: true });
        const common = meta.common;
        const format = meta.format;

        let artworkHash: string | null = null;
        const picture = common.picture?.[0];
        if (picture && picture.data.length > 0 && picture.data.length <= MAX_COVER_BYTES) {
          artworkHash = await cacheArtworkBlob(picture.data, picture.format || 'image/jpeg');
        } else if (item.coverHandle) {
          try {
            const coverFile = await item.coverHandle.getFile();
            if (coverFile.size <= MAX_COVER_BYTES) {
              const coverBuf = await coverFile.arrayBuffer();
              artworkHash = await cacheArtworkBlob(
                new Uint8Array(coverBuf),
                coverFile.type || 'image/jpeg'
              );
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
          fileName: sanitizeText(item.fileName, 260),
          fileSize: file.size,
          mtimeMs: file.lastModified,
          title: sanitizeText(common.title, 300) || sanitizeText(getStem(item.fileName), 300),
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
          playCount: existing?.playCount ?? 0,
          lastPlayedAt: existing?.lastPlayedAt ?? null,
          isFavorite: existing?.isFavorite ?? 0,
          dateAdded: existing?.dateAdded ?? Date.now(),
          isMissing: 0,
          fileHandle: item.handle
        };

        if (existing?.id) {
          await db.tracks.update(existing.id, trackData);
          updatedCount += 1;
        } else {
          await db.tracks.add(trackData);
          addedCount += 1;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'QuotaExceededError') {
          onProgress({
            status: 'error',
            totalFiles,
            processedFiles,
            addedCount,
            updatedCount,
            missingCount,
            error: 'Browser storage quota exceeded. Free up space or use folder-handle import.'
          });
          return;
        }
        // Skip corrupted or unreadable file safely
      }

      processedFiles += 1;
      if (processedFiles % 5 === 0 || processedFiles === totalFiles) {
        onProgress({
          status: 'scanning',
          totalFiles,
          processedFiles,
          addedCount,
          updatedCount,
          missingCount,
          currentFile: item.fileName
        });
      }
    }

    for (const f of folders) {
      if (f.id) await db.folders.update(f.id, { lastScannedAt: Date.now() });
    }

    onProgress({
      status: 'completed',
      totalFiles,
      processedFiles,
      addedCount,
      updatedCount,
      missingCount
    });
  } catch (err) {
    onProgress({
      status: 'error',
      totalFiles: 0,
      processedFiles: 0,
      addedCount,
      updatedCount,
      missingCount,
      error: err instanceof Error ? err.message : 'Scan failed'
    });
  } finally {
    activeAbortController = null;
  }
}

export async function importFileListFallback(
  fileList: FileList,
  onProgress: (progress: ScanProgress) => void
): Promise<void> {
  const files = Array.from(fileList).filter((f) => SUPPORTED_EXTS.has(getExt(f.name)));
  if (files.length === 0) return;

  const folderName = files[0].webkitRelativePath?.split('/')[0] || 'Imported Files';
  const key = `upload:${folderName}`;
  let folder = await db.folders.where('key').equals(key).first();
  const folderId =
    folder?.id ??
    (await db.folders.add({
      key,
      name: folderName,
      addedAt: Date.now(),
      lastScannedAt: Date.now()
    }));

  let addedCount = 0;
  let updatedCount = 0;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const relPath = file.webkitRelativePath || file.name;
    const fileKey = `${key}/${relPath}`;

    try {
      const meta = await parseBlob(file, { duration: true });
      const common = meta.common;
      const format = meta.format;
      let artworkHash: string | null = null;
      const picture = common.picture?.[0];
      if (picture && picture.data.length > 0) {
        artworkHash = await cacheArtworkBlob(picture.data, picture.format || 'image/jpeg');
      }

      const existing = await db.tracks.where('fileKey').equals(fileKey).first();
      const data: Omit<DbTrack, 'id'> = {
        folderId,
        fileKey,
        fileName: file.name,
        fileSize: file.size,
        mtimeMs: file.lastModified,
        title: common.title?.trim() || getStem(file.name),
        artistName: common.artist?.trim() || common.albumartist?.trim() || 'Unknown Artist',
        albumTitle: common.album?.trim() || 'Unknown Album',
        albumArtist: common.albumartist?.trim() || null,
        genre: common.genre?.[0] ?? null,
        trackNumber: common.track?.no ?? null,
        discNumber: common.disk?.no ?? null,
        year: common.year ?? null,
        durationSec: format.duration ?? 0,
        bitrate: format.bitrate ? Math.round(format.bitrate) : null,
        sampleRate: format.sampleRate ?? null,
        codec: format.codec ?? getExt(file.name).slice(1).toUpperCase(),
        lossless: Boolean(format.lossless),
        artworkHash,
        lyricsText: null,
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
    } catch {
      // Skip corrupted file
    }

    onProgress({
      status: 'scanning',
      totalFiles: files.length,
      processedFiles: i + 1,
      addedCount,
      updatedCount,
      missingCount: 0,
      currentFile: file.name
    });
  }

  onProgress({
    status: 'completed',
    totalFiles: files.length,
    processedFiles: files.length,
    addedCount,
    updatedCount,
    missingCount: 0
  });
}
