import { createHash } from 'crypto';
import { existsSync } from 'fs';
import { readdir, readFile, stat, writeFile } from 'fs/promises';
import { basename, extname, join, dirname } from 'path';
import { parentPort, workerData } from 'worker_threads';
import { parseFile } from 'music-metadata';

const SUPPORTED_EXTENSIONS = new Set([
  '.mp3',
  '.flac',
  '.wav',
  '.ogg',
  '.opus',
  '.m4a',
  '.aac',
  '.webm'
]);

const FOLDER_COVER_NAMES = [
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
];

interface WorkerInput {
  folders: Array<{ id: number; path: string }>;
  artworkCacheDir: string;
  existingByFolder: Record<
    number,
    Array<[string, { id: number; fileSize: number; mtimeMs: number; isMissing: boolean }]>
  >;
}

interface ParsedTrackItem {
  folderId: number;
  filePath: string;
  fileSize: number;
  mtimeMs: number;
  title: string;
  artistName: string;
  albumTitle: string;
  albumArtist: string | null;
  genre: string | null;
  trackNumber: number | null;
  discNumber: number | null;
  year: number | null;
  durationSec: number;
  bitrate: number | null;
  sampleRate: number | null;
  codec: string | null;
  lossless: boolean;
  artworkHash: string | null;
  artworkMimeType: string | null;
  artworkFilePath: string | null;
}

const savedArtworkHashes = new Set<string>();

function mimeToExt(mime: string): string {
  if (mime.includes('png')) return '.png';
  if (mime.includes('webp')) return '.webp';
  return '.jpg';
}

async function cacheArtworkBuffer(
  data: Uint8Array,
  mimeType: string,
  artworkCacheDir: string
): Promise<{ hash: string; mimeType: string; filePath: string }> {
  const hash = createHash('sha256').update(data).digest('hex');
  const ext = mimeToExt(mimeType);
  const outPath = join(artworkCacheDir, `${hash}${ext}`);

  if (!savedArtworkHashes.has(hash) && !existsSync(outPath)) {
    await writeFile(outPath, data);
  }
  savedArtworkHashes.add(hash);

  return { hash, mimeType, filePath: outPath };
}

async function findFolderCover(
  dirPath: string,
  artworkCacheDir: string
): Promise<{ hash: string; mimeType: string; filePath: string } | null> {
  for (const candidate of FOLDER_COVER_NAMES) {
    const full = join(dirPath, candidate);
    if (existsSync(full)) {
      try {
        const buf = await readFile(full);
        const mime = candidate.endsWith('.png') ? 'image/png' : 'image/jpeg';
        return await cacheArtworkBuffer(buf, mime, artworkCacheDir);
      } catch {
        // Ignore unreadable folder cover
      }
    }
  }
  return null;
}

async function walkAudioFiles(dirPath: string, out: string[]): Promise<void> {
  let entries;
  try {
    entries = await readdir(dirPath, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    const fullPath = join(dirPath, entry.name);
    if (entry.isDirectory()) {
      await walkAudioFiles(fullPath, out);
    } else if (entry.isFile()) {
      const ext = extname(entry.name).toLowerCase();
      if (SUPPORTED_EXTENSIONS.has(ext)) {
        out.push(fullPath);
      }
    }
  }
}

async function run(): Promise<void> {
  const input = workerData as WorkerInput;
  const folderCoverCache = new Map<string, { hash: string; mimeType: string; filePath: string } | null>();

  const filesToParse: Array<{ folderId: number; filePath: string; fileSize: number; mtimeMs: number }> = [];
  const missingPaths: string[] = [];
  const restoredIds: number[] = [];

  for (const folder of input.folders) {
    const discovered: string[] = [];
    await walkAudioFiles(folder.path, discovered);
    const discoveredSet = new Set(discovered);

    const existingMap = new Map(input.existingByFolder[folder.id] ?? []);
    for (const [existingPath, sig] of existingMap) {
      if (!discoveredSet.has(existingPath) && !sig.isMissing) {
        missingPaths.push(existingPath);
      }
    }

    for (const filePath of discovered) {
      try {
        const s = await stat(filePath);
        const prev = existingMap.get(filePath);
        if (prev && prev.fileSize === s.size && Math.abs(prev.mtimeMs - s.mtimeMs) < 1) {
          if (prev.isMissing) {
            restoredIds.push(prev.id);
          }
          continue;
        }
        filesToParse.push({
          folderId: folder.id,
          filePath,
          fileSize: s.size,
          mtimeMs: s.mtimeMs
        });
      } catch {
        // File vanished during walk
      }
    }
  }

  if (missingPaths.length > 0) {
    parentPort?.postMessage({ type: 'missing', filePaths: missingPaths });
  }
  if (restoredIds.length > 0) {
    parentPort?.postMessage({ type: 'restored', trackIds: restoredIds });
  }

  const totalFiles = filesToParse.length;
  parentPort?.postMessage({
    type: 'progress',
    totalFiles,
    processedFiles: 0
  });
  let processedFiles = 0;
  let batch: ParsedTrackItem[] = [];
  const BATCH_SIZE = 50;

  for (const target of filesToParse) {
    try {
      const metadata = await parseFile(target.filePath, { duration: true });
      const common = metadata.common;
      const format = metadata.format;

      const fileNameTitle = basename(target.filePath, extname(target.filePath));
      const title = common.title?.trim() || fileNameTitle;
      const artistName = common.artist?.trim() || common.albumartist?.trim() || 'Unknown Artist';
      const albumTitle = common.album?.trim() || 'Unknown Album';
      const albumArtist = common.albumartist?.trim() || null;

      let artwork: { hash: string; mimeType: string; filePath: string } | null = null;
      const picture = common.picture?.[0];
      if (picture && picture.data.length > 0) {
        artwork = await cacheArtworkBuffer(picture.data, picture.format || 'image/jpeg', input.artworkCacheDir);
      } else {
        const dir = dirname(target.filePath);
        if (!folderCoverCache.has(dir)) {
          folderCoverCache.set(dir, await findFolderCover(dir, input.artworkCacheDir));
        }
        artwork = folderCoverCache.get(dir) ?? null;
      }

      batch.push({
        folderId: target.folderId,
        filePath: target.filePath,
        fileSize: target.fileSize,
        mtimeMs: target.mtimeMs,
        title,
        artistName,
        albumTitle,
        albumArtist,
        genre: common.genre?.[0] ?? null,
        trackNumber: common.track?.no ?? null,
        discNumber: common.disk?.no ?? null,
        year: common.year ?? null,
        durationSec: format.duration ?? 0,
        bitrate: format.bitrate ? Math.round(format.bitrate) : null,
        sampleRate: format.sampleRate ?? null,
        codec: format.codec ?? extname(target.filePath).slice(1).toUpperCase(),
        lossless: Boolean(format.lossless),
        artworkHash: artwork?.hash ?? null,
        artworkMimeType: artwork?.mimeType ?? null,
        artworkFilePath: artwork?.filePath ?? null
      });
    } catch {
      // Skip corrupt/unreadable audio file
    }

    processedFiles += 1;

    if (batch.length >= BATCH_SIZE) {
      parentPort?.postMessage({ type: 'batch', items: batch });
      batch = [];
    }

    if (processedFiles % 10 === 0 || processedFiles === totalFiles) {
      parentPort?.postMessage({
        type: 'progress',
        totalFiles,
        processedFiles,
        currentFile: basename(target.filePath)
      });
    }
  }

  if (batch.length > 0) {
    parentPort?.postMessage({ type: 'batch', items: batch });
  }

  parentPort?.postMessage({ type: 'done', totalFiles, processedFiles });
}

void run();
