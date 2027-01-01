"use strict";
const crypto = require("crypto");
const fs = require("fs");
const promises = require("fs/promises");
const path = require("path");
const worker_threads = require("worker_threads");
const musicMetadata = require("music-metadata");
const SUPPORTED_EXTENSIONS = /* @__PURE__ */ new Set([
  ".mp3",
  ".flac",
  ".wav",
  ".ogg",
  ".opus",
  ".m4a",
  ".aac",
  ".webm"
]);
const FOLDER_COVER_NAMES = [
  "cover.jpg",
  "cover.png",
  "folder.jpg",
  "folder.png",
  "front.jpg",
  "front.png",
  "album.jpg",
  "album.png",
  "artwork.jpg",
  "artwork.png"
];
const savedArtworkHashes = /* @__PURE__ */ new Set();
function mimeToExt(mime) {
  if (mime.includes("png")) return ".png";
  if (mime.includes("webp")) return ".webp";
  return ".jpg";
}
async function cacheArtworkBuffer(data, mimeType, artworkCacheDir) {
  const hash = crypto.createHash("sha256").update(data).digest("hex");
  const ext = mimeToExt(mimeType);
  const outPath = path.join(artworkCacheDir, `${hash}${ext}`);
  if (!savedArtworkHashes.has(hash) && !fs.existsSync(outPath)) {
    await promises.writeFile(outPath, data);
  }
  savedArtworkHashes.add(hash);
  return { hash, mimeType, filePath: outPath };
}
async function findFolderCover(dirPath, artworkCacheDir) {
  for (const candidate of FOLDER_COVER_NAMES) {
    const full = path.join(dirPath, candidate);
    if (fs.existsSync(full)) {
      try {
        const buf = await promises.readFile(full);
        const mime = candidate.endsWith(".png") ? "image/png" : "image/jpeg";
        return await cacheArtworkBuffer(buf, mime, artworkCacheDir);
      } catch {
      }
    }
  }
  return null;
}
async function walkAudioFiles(dirPath, out) {
  let entries;
  try {
    entries = await promises.readdir(dirPath, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      await walkAudioFiles(fullPath, out);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (SUPPORTED_EXTENSIONS.has(ext)) {
        out.push(fullPath);
      }
    }
  }
}
async function run() {
  const input = worker_threads.workerData;
  const folderCoverCache = /* @__PURE__ */ new Map();
  const filesToParse = [];
  const missingPaths = [];
  const restoredIds = [];
  for (const folder of input.folders) {
    const discovered = [];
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
        const s = await promises.stat(filePath);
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
      }
    }
  }
  if (missingPaths.length > 0) {
    worker_threads.parentPort?.postMessage({ type: "missing", filePaths: missingPaths });
  }
  if (restoredIds.length > 0) {
    worker_threads.parentPort?.postMessage({ type: "restored", trackIds: restoredIds });
  }
  const totalFiles = filesToParse.length;
  worker_threads.parentPort?.postMessage({
    type: "progress",
    totalFiles,
    processedFiles: 0
  });
  let processedFiles = 0;
  let batch = [];
  const BATCH_SIZE = 50;
  for (const target of filesToParse) {
    try {
      const metadata = await musicMetadata.parseFile(target.filePath, { duration: true });
      const common = metadata.common;
      const format = metadata.format;
      const fileNameTitle = path.basename(target.filePath, path.extname(target.filePath));
      const title = common.title?.trim() || fileNameTitle;
      const artistName = common.artist?.trim() || common.albumartist?.trim() || "Unknown Artist";
      const albumTitle = common.album?.trim() || "Unknown Album";
      const albumArtist = common.albumartist?.trim() || null;
      let artwork = null;
      const picture = common.picture?.[0];
      if (picture && picture.data.length > 0) {
        artwork = await cacheArtworkBuffer(picture.data, picture.format || "image/jpeg", input.artworkCacheDir);
      } else {
        const dir = path.dirname(target.filePath);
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
        codec: format.codec ?? path.extname(target.filePath).slice(1).toUpperCase(),
        lossless: Boolean(format.lossless),
        artworkHash: artwork?.hash ?? null,
        artworkMimeType: artwork?.mimeType ?? null,
        artworkFilePath: artwork?.filePath ?? null
      });
    } catch {
    }
    processedFiles += 1;
    if (batch.length >= BATCH_SIZE) {
      worker_threads.parentPort?.postMessage({ type: "batch", items: batch });
      batch = [];
    }
    if (processedFiles % 10 === 0 || processedFiles === totalFiles) {
      worker_threads.parentPort?.postMessage({
        type: "progress",
        totalFiles,
        processedFiles,
        currentFile: path.basename(target.filePath)
      });
    }
  }
  if (batch.length > 0) {
    worker_threads.parentPort?.postMessage({ type: "batch", items: batch });
  }
  worker_threads.parentPort?.postMessage({ type: "done", totalFiles, processedFiles });
}
void run();
