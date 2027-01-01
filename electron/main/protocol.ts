import { protocol } from 'electron';
import { createReadStream } from 'fs';
import { stat } from 'fs/promises';
import { extname } from 'path';
import { Readable } from 'stream';
import { libraryRepo } from './db/repositories/libraryRepo';

const AUDIO_MIME_TYPES: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.webm': 'audio/webm'
};

function getAudioMimeType(filePath: string): string {
  const ext = extname(filePath).toLowerCase();
  return AUDIO_MIME_TYPES[ext] ?? 'application/octet-stream';
}

export function registerMediaProtocol(): void {
  protocol.handle('vibeplay-media', async (request) => {
    try {
      const url = new URL(request.url);
      const resourceType = url.hostname;
      const resourceId = url.pathname.replace(/^\/+/, '');

      if (resourceType === 'art') {
        if (!/^[a-f0-9]{64}$/i.test(resourceId)) {
          return new Response('Invalid artwork hash', { status: 400 });
        }
        const art = libraryRepo.getArtworkFilePath(resourceId);
        if (!art) {
          return new Response('Artwork not found', { status: 404 });
        }
        const fileStat = await stat(art.filePath);
        const stream = createReadStream(art.filePath);
        return new Response(Readable.toWeb(stream) as ReadableStream, {
          status: 200,
          headers: {
            'Content-Type': art.mimeType,
            'Content-Length': String(fileStat.size),
            'Cache-Control': 'public, max-age=31536000, immutable'
          }
        });
      }

      if (resourceType === 'track') {
        const trackId = Number(resourceId);
        if (!Number.isInteger(trackId) || trackId <= 0) {
          return new Response('Invalid track ID', { status: 400 });
        }

        const trackFile = libraryRepo.getTrackFileForStreaming(trackId);
        if (!trackFile) {
          return new Response('Track not found', { status: 404 });
        }

        const fileStat = await stat(trackFile.filePath);
        const totalSize = fileStat.size;
        const mimeType = getAudioMimeType(trackFile.filePath);
        const rangeHeader = request.headers.get('Range');

        if (rangeHeader) {
          const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader.trim());
          if (!match) {
            return new Response('Invalid Range header', {
              status: 416,
              headers: { 'Content-Range': `bytes */${totalSize}` }
            });
          }

          const start = Number(match[1]);
          const end = match[2] ? Math.min(Number(match[2]), totalSize - 1) : totalSize - 1;

          if (start >= totalSize || start > end) {
            return new Response('Requested range not satisfiable', {
              status: 416,
              headers: { 'Content-Range': `bytes */${totalSize}` }
            });
          }

          const chunkSize = end - start + 1;
          const stream = createReadStream(trackFile.filePath, { start, end });
          return new Response(Readable.toWeb(stream) as ReadableStream, {
            status: 206,
            headers: {
              'Content-Range': `bytes ${start}-${end}/${totalSize}`,
              'Accept-Ranges': 'bytes',
              'Content-Length': String(chunkSize),
              'Content-Type': mimeType
            }
          });
        }

        const stream = createReadStream(trackFile.filePath);
        return new Response(Readable.toWeb(stream) as ReadableStream, {
          status: 200,
          headers: {
            'Accept-Ranges': 'bytes',
            'Content-Length': String(totalSize),
            'Content-Type': mimeType
          }
        });
      }

      return new Response('Unknown media resource', { status: 404 });
    } catch {
      return new Response('Media read error', { status: 500 });
    }
  });
}
