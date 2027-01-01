export const MAX_SINGLE_AUDIO_FILE_BYTES = 500 * 1024 * 1024; // 500 MB
export const MAX_LRC_FILE_BYTES = 512 * 1024; // 512 KB
export const MAX_COVER_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_FOLDER_DEPTH = 20;
export const MAX_IMPORT_FILES = 15_000;
export const METADATA_PARSE_TIMEOUT_MS = 15_000;

export function sanitizeText(value: unknown, maxLen = 300): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeFileName(value: unknown, maxLen = 260): string {
  const clean = sanitizeText(value, maxLen)
    .replace(/[\\/]+/g, '_')
    .replace(/\.\.+/g, '.');
  return clean || 'untitled';
}

export function sanitizeMultilineText(value: unknown, maxLen = 100_000): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\u202A-\u202E\u2066-\u2069]/g, '')
    .slice(0, maxLen);
}

export function isValidRasterImage(bytes: Uint8Array, mimeType?: string): boolean {
  if (bytes.byteLength < 8 || bytes.byteLength > MAX_COVER_BYTES) return false;
  if (mimeType && mimeType.toLowerCase().includes('svg')) return false;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  // PNG: 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;
  // GIF: 47 49 46 38
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return true;
  // WebP: RIFF....WEBP
  if (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return true;
  }

  return false;
}

export async function hasValidAudioSignature(file: Blob): Promise<boolean> {
  if (file.size < 12 || file.size > MAX_SINGLE_AUDIO_FILE_BYTES) {
    return false;
  }
  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());

  // ID3v2 tag (MP3)
  if (header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33) return true;
  // MPEG audio / ADTS AAC frame sync (0xFF 0xE0..0xFF)
  if (header[0] === 0xff && (header[1] & 0xe0) === 0xe0) return true;
  // FLAC ('fLaC')
  if (header[0] === 0x66 && header[1] === 0x4c && header[2] === 0x61 && header[3] === 0x43) return true;
  // WAV ('RIFF' ... 'WAVE')
  if (
    header[0] === 0x52 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x46 &&
    header[8] === 0x57 &&
    header[9] === 0x41 &&
    header[10] === 0x56 &&
    header[11] === 0x45
  ) {
    return true;
  }
  // OGG / OPUS ('OggS')
  if (header[0] === 0x4f && header[1] === 0x67 && header[2] === 0x67 && header[3] === 0x53) return true;
  // MP4 / M4A ('ftyp' at offset 4)
  if (header[4] === 0x66 && header[5] === 0x74 && header[6] === 0x79 && header[7] === 0x70) return true;
  // WebM / Matroska EBML (0x1A 0x45 0xDF 0xA3)
  if (header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3) return true;

  return false;
}

export async function computeFastFileHash(file: Blob): Promise<string> {
  const chunkSize = 64 * 1024;
  const head = await file.slice(0, Math.min(chunkSize, file.size)).arrayBuffer();
  const tailStart = Math.max(0, file.size - chunkSize);
  const tail = file.size > chunkSize ? await file.slice(tailStart, file.size).arrayBuffer() : new ArrayBuffer(0);

  const sizeBytes = new ArrayBuffer(8);
  new DataView(sizeBytes).setFloat64(0, file.size, true);

  const combined = new Uint8Array(sizeBytes.byteLength + head.byteLength + tail.byteLength);
  combined.set(new Uint8Array(sizeBytes), 0);
  combined.set(new Uint8Array(head), sizeBytes.byteLength);
  combined.set(new Uint8Array(tail), sizeBytes.byteLength + head.byteLength);

  const digest = await crypto.subtle.digest('SHA-256', combined);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
