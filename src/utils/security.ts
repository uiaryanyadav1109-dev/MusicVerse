export const MAX_SINGLE_AUDIO_FILE_BYTES = 500 * 1024 * 1024; // 500 MB
export const MAX_LRC_FILE_BYTES = 512 * 1024; // 512 KB
export const MAX_COVER_BYTES = 10 * 1024 * 1024; // 10 MB

export function sanitizeText(value: unknown, maxLen = 300): string {
  if (typeof value !== 'string') return '';
  // Strip ASCII control chars except newline/tab where needed, and clamp length
  return value
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeMultilineText(value: unknown, maxLen = 100_000): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .slice(0, maxLen);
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
