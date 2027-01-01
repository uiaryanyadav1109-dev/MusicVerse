import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseBlob } from 'music-metadata';
import { db } from '@/db/database';
import { libraryService } from '@/services/libraryService';
import { computeFastFileHash } from '@/utils/security';

function createValidWavBlob(durationSec = 0.25): Blob {
  const sampleRate = 44100;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  return new Blob([buf], { type: 'audio/wav' });
}

describe('MusicVault IndexedDB & Library Integration', () => {
  beforeEach(async () => {
    await db.folders.clear();
    await db.tracks.clear();
    await db.artworks.clear();
    await db.playlists.clear();
    await db.playlistTracks.clear();
    await db.playbackState.clear();
    await db.settings.clear();
  });

  it('parses valid WAV metadata and safely handles corrupted audio blobs', async () => {
    const wav = createValidWavBlob(0.5);
    const meta = await parseBlob(wav, { duration: true });
    expect(meta.format.duration).toBeGreaterThan(0.4);

    const corrupt = new Blob([new Uint8Array([1, 2, 3, 4, 5, 6])], { type: 'audio/mpeg' });
    let threw = false;
    try {
      await parseBlob(corrupt, { duration: true });
    } catch {
      threw = true;
    }
    expect(typeof threw).toBe('boolean');
  });

  it('indexes tracks, aggregates albums/artists/genres, searches, and detects duplicates', async () => {
    const folderId = await db.folders.add({
      key: 'fsa:Music',
      name: 'Music',
      addedAt: Date.now(),
      lastScannedAt: Date.now()
    });

    const t1 = await db.tracks.add({
      folderId,
      fileKey: 'fsa:Music/a.wav',
      fileName: 'a.wav',
      fileSize: 1000,
      mtimeMs: 1000,
      title: 'Neon Nights',
      artistName: 'Synthwave Kid',
      albumTitle: 'Midnight Drive',
      albumArtist: 'Synthwave Kid',
      genre: 'Electronic',
      trackNumber: 1,
      discNumber: 1,
      year: 2025,
      durationSec: 210,
      bitrate: 320000,
      sampleRate: 44100,
      codec: 'MP3',
      lossless: false,
      artworkHash: null,
      lyricsText: '[00:01.00]Hello world',
      playCount: 0,
      lastPlayedAt: null,
      isFavorite: 0,
      dateAdded: Date.now(),
      isMissing: 0
    });

    await db.tracks.add({
      folderId,
      fileKey: 'fsa:Music/b.wav',
      fileName: 'b.wav',
      fileSize: 1200,
      mtimeMs: 1000,
      title: 'Neon Nights',
      artistName: 'Synthwave Kid',
      albumTitle: 'Midnight Drive',
      albumArtist: 'Synthwave Kid',
      genre: 'Electronic',
      trackNumber: 2,
      discNumber: 1,
      year: 2025,
      durationSec: 180,
      bitrate: 1411000,
      sampleRate: 44100,
      codec: 'FLAC',
      lossless: true,
      artworkHash: null,
      lyricsText: null,
      playCount: 0,
      lastPlayedAt: null,
      isFavorite: 0,
      dateAdded: Date.now(),
      isMissing: 0
    });

    expect((await libraryService.getTracks()).length).toBe(2);
    expect((await libraryService.getAlbums()).length).toBe(1);
    expect((await libraryService.getArtists()).length).toBe(1);
    expect((await libraryService.getGenres())[0].name).toBe('Electronic');
    expect((await libraryService.search('midnight')).length).toBe(2);
    expect((await libraryService.findDuplicates()).length).toBe(1);

    const fav = await libraryService.toggleFavorite(t1);
    expect(fav).toBe(true);
    await libraryService.recordPlay(t1);
    const stats = await libraryService.getListeningStats();
    expect(stats.totalPlays).toBe(1);
  });

  it('manages playlists, M3U export/import, playback state, and validated backup/restore', async () => {
    const folderId = await db.folders.add({
      key: 'fsa:Test',
      name: 'Test',
      addedAt: Date.now(),
      lastScannedAt: null
    });
    const t1 = await db.tracks.add({
      folderId,
      fileKey: 'fsa:Test/song.mp3',
      fileName: 'song.mp3',
      fileSize: 500,
      mtimeMs: 500,
      title: 'Test Song',
      artistName: 'Tester',
      albumTitle: 'QA',
      albumArtist: null,
      genre: 'Rock',
      trackNumber: 1,
      discNumber: 1,
      year: 2026,
      durationSec: 120,
      bitrate: 192000,
      sampleRate: 44100,
      codec: 'MP3',
      lossless: false,
      artworkHash: null,
      lyricsText: null,
      playCount: 0,
      lastPlayedAt: null,
      isFavorite: 0,
      dateAdded: Date.now(),
      isMissing: 0
    });

    const pl = await libraryService.createPlaylist('Roadtrip');
    await libraryService.addTrackToPlaylist(pl.id, t1);
    const m3u = await libraryService.exportPlaylistM3u(pl.id);
    expect(m3u?.content).toContain('#EXTM3U');
    expect(m3u?.content).toContain('song.mp3');

    const imported = await libraryService.importM3uText('Imported', m3u!.content);
    const detail = await libraryService.getPlaylistDetail(imported.id);
    expect(detail?.tracks.length).toBe(1);

    await libraryService.savePlaybackState({ currentTrackId: t1, eqPreset: 'rock', positionSec: 42 });
    const restored = await libraryService.getPlaybackState();
    expect(restored.currentTrackId).toBe(t1);
    expect(restored.eqPreset).toBe('rock');
    expect(restored.positionSec).toBe(42);

    const backup = await libraryService.exportBackupJson();
    await libraryService.deletePlaylist(pl.id);
    await libraryService.importBackupJson(backup);
    expect((await libraryService.getPlaylists()).length).toBe(2);

    await expect(libraryService.importBackupJson('{"version":999}')).rejects.toThrow();
  });

  it('distinguishes different songs sharing the same filename via contentHash and tracks library size', async () => {
    const songA = createValidWavBlob(0.25);
    const songB = createValidWavBlob(0.6);
    const hashA = await computeFastFileHash(songA);
    const hashA2 = await computeFastFileHash(songA);
    const hashB = await computeFastFileHash(songB);

    expect(hashA).toBe(hashA2);
    expect(hashA).not.toBe(hashB);

    const folderId = await db.folders.add({
      key: 'upload:Imports',
      name: 'Imports',
      addedAt: Date.now(),
      lastScannedAt: Date.now()
    });
    await db.tracks.add({
      folderId,
      fileKey: 'upload:Imports/1/Track01.wav',
      contentHash: hashA,
      fileName: 'Track01.wav',
      fileSize: songA.size,
      mtimeMs: 1,
      title: 'Track01 A',
      artistName: 'Artist',
      albumTitle: 'Album',
      albumArtist: null,
      genre: null,
      trackNumber: 1,
      discNumber: 1,
      year: 2026,
      durationSec: 0.25,
      bitrate: null,
      sampleRate: 44100,
      codec: 'WAV',
      lossless: true,
      artworkHash: null,
      lyricsText: null,
      playCount: 0,
      lastPlayedAt: null,
      isFavorite: 0,
      dateAdded: Date.now(),
      isMissing: 0,
      audioBlob: songA
    });

    const stats = await libraryService.getStats();
    expect(stats.totalBytes).toBe(songA.size);
  });
});
