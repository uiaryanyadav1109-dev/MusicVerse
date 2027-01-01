import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/database';
import { libraryService } from '@/services/libraryService';
import {
  hasValidAudioSignature,
  isValidRasterImage,
  sanitizeFileName,
  sanitizeMultilineText,
  sanitizeText
} from '@/utils/security';

describe('MusicVault Security Hardening Tests', () => {
  beforeEach(async () => {
    await db.folders.clear();
    await db.tracks.clear();
    await db.playlists.clear();
    await db.playlistTracks.clear();
    await db.settings.clear();
  });

  it('validates real audio magic bytes and rejects disguised executables or scripts', async () => {
    const fakeExe = new Blob([new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0, 0, 0, 0, 0, 0])], {
      type: 'audio/mpeg'
    });
    expect(await hasValidAudioSignature(fakeExe)).toBe(false);

    const htmlScript = new Blob(['<script>alert(1)</script>'], { type: 'audio/mpeg' });
    expect(await hasValidAudioSignature(htmlScript)).toBe(false);

    const id3Mp3 = new Blob([new Uint8Array([0x49, 0x44, 0x33, 0x03, 0, 0, 0, 0, 0, 0, 0, 0])]);
    expect(await hasValidAudioSignature(id3Mp3)).toBe(true);

    const flac = new Blob([new Uint8Array([0x66, 0x4c, 0x61, 0x43, 0, 0, 0, 0, 0, 0, 0, 0])]);
    expect(await hasValidAudioSignature(flac)).toBe(true);
  });

  it('sanitizes control characters and preserves XSS payloads as inert plain text', async () => {
    const xssTitle = '<script>alert("xss")</script>\x00\x07';
    const cleaned = sanitizeText(xssTitle, 300);
    expect(cleaned).toBe('<script>alert("xss")</script>');

    const folderId = await db.folders.add({
      key: 'fsa:Sec',
      name: 'Sec',
      addedAt: Date.now(),
      lastScannedAt: null
    });
    const tid = await db.tracks.add({
      folderId,
      fileKey: 'fsa:Sec/<img src=x onerror=alert(1)>.mp3',
      fileName: '<img src=x onerror=alert(1)>.mp3',
      fileSize: 100,
      mtimeMs: 100,
      title: cleaned,
      artistName: 'javascript:alert(1)',
      albumTitle: 'Album',
      albumArtist: null,
      genre: null,
      trackNumber: 1,
      discNumber: 1,
      year: 2026,
      durationSec: 10,
      bitrate: null,
      sampleRate: null,
      codec: 'MP3',
      lossless: false,
      artworkHash: null,
      lyricsText: sanitizeMultilineText('[00:01.00]<svg onload=alert(1)>\x00'),
      playCount: 0,
      lastPlayedAt: null,
      isFavorite: 0,
      dateAdded: Date.now(),
      isMissing: 0
    });

    const tracks = await libraryService.getTracks();
    expect(tracks[0].id).toBe(tid);
    expect(tracks[0].lyricsText).toBe('[00:01.00]<svg onload=alert(1)>');
  });

  it('blocks prototype pollution and unauthorized settings keys in backup restore', async () => {
    const maliciousBackup = JSON.stringify({
      version: 1,
      playlists: [{ name: 'Valid Playlist', description: null, artworkHash: null, createdAt: 1, updatedAt: 1 }],
      playlistTracks: [],
      settings: [
        { key: '__proto__', value: { polluted: true } },
        { key: 'evilKey', value: 'bad' },
        { key: 'theme', value: 'amoled' }
      ]
    });

    await libraryService.importBackupJson(maliciousBackup);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    const settings = await libraryService.getAllSettings();
    expect(settings.theme).toBe('amoled');
    expect(settings.evilKey).toBeUndefined();
  });

  it('rejects oversized backup payloads (>5MB) and malformed M3U paths', async () => {
    const huge = 'x'.repeat(5_000_001);
    await expect(libraryService.importBackupJson(huge)).rejects.toThrow();

    const pl = await libraryService.importM3uText('Malicious', '../../../etc/passwd\n#EXTM3U\n');
    const detail = await libraryService.getPlaylistDetail(pl.id);
    expect(detail?.tracks.length).toBe(0);
  });

  it('enforces restrictive production CSP and zero external analytics/trackers in config', () => {
    const viteConfig = readFileSync(resolve(process.cwd(), 'vite.config.ts'), 'utf-8');
    expect(viteConfig).toContain("default-src 'self'");
    expect(viteConfig).toContain("script-src 'self'");
    expect(viteConfig).toContain("object-src 'none'");
    expect(viteConfig).toContain("base-uri 'self'");

    const headersFile = readFileSync(resolve(process.cwd(), 'public/_headers'), 'utf-8');
    expect(headersFile).toContain('Strict-Transport-Security');
    expect(headersFile).toContain('X-Content-Type-Options: nosniff');
    expect(headersFile).toContain("frame-ancestors 'none'");
  });

  it('rejects SVG/script artwork and strips BiDi/path-traversal characters from filenames', () => {
    const svgPayload = new TextEncoder().encode('<svg onload="alert(1)"></svg>');
    expect(isValidRasterImage(svgPayload, 'image/svg+xml')).toBe(false);

    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
    expect(isValidRasterImage(pngHeader, 'image/png')).toBe(true);

    const maliciousName = '../../\u202Eevil\x00/song.mp3';
    const safeName = sanitizeFileName(maliciousName);
    expect(safeName).not.toContain('\u202E');
    expect(safeName).not.toContain('..');
    expect(safeName).not.toContain('/');
  });

  it('previews valid backups before restoring and rejects malformed backups', () => {
    const valid = JSON.stringify({
      version: 1,
      exportedAt: 1700000000000,
      playlists: [{ name: 'A' }],
      playlistTracks: [{ playlistId: 1, trackId: 1, position: 0, addedAt: 1 }],
      settings: [{ key: 'theme', value: 'dark' }]
    });
    const preview = libraryService.previewBackupJson(valid);
    expect(preview.playlistCount).toBe(1);
    expect(preview.playlistTrackCount).toBe(1);
    expect(preview.settingCount).toBe(1);

    expect(() => libraryService.previewBackupJson('{"version":2}')).toThrow();
  });
});
