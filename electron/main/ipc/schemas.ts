import { z } from 'zod';

export const positiveIntSchema = z.number().int().positive();

export const setFolderEnabledSchema = z.object({
  folderId: positiveIntSchema,
  enabled: z.boolean()
});

export const trackQueryOptionsSchema = z
  .object({
    filter: z.enum(['all', 'favorites', 'recent']).optional(),
    albumId: positiveIntSchema.optional(),
    artistId: positiveIntSchema.optional(),
    search: z.string().max(200).optional(),
    sortBy: z.enum(['title', 'artist', 'album', 'duration', 'dateAdded', 'playCount']).optional(),
    sortDir: z.enum(['asc', 'desc']).optional(),
    limit: z.number().int().min(1).max(10000).optional(),
    offset: z.number().int().min(0).optional()
  })
  .optional();

export const searchQuerySchema = z.string().max(200);

export const playlistCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(500).optional()
});

export const playlistRenameSchema = z.object({
  playlistId: positiveIntSchema,
  name: z.string().trim().min(1).max(120)
});

export const playlistTrackSchema = z.object({
  playlistId: positiveIntSchema,
  trackId: positiveIntSchema
});

export const playlistReorderSchema = z.object({
  playlistId: positiveIntSchema,
  orderedTrackIds: z.array(positiveIntSchema).max(50000)
});

export const playbackStateSaveSchema = z.object({
  currentTrackId: positiveIntSchema.nullable().optional(),
  queue: z.array(positiveIntSchema).max(50000).optional(),
  queueIndex: z.number().int().min(-1).optional(),
  positionSec: z.number().min(0).optional(),
  volume: z.number().min(0).max(1).optional(),
  isMuted: z.boolean().optional(),
  repeatMode: z.enum(['off', 'all', 'one']).optional(),
  shuffleEnabled: z.boolean().optional(),
  eqPreset: z.string().min(1).max(60).optional(),
  eqGains: z.array(z.number().min(-12).max(12)).length(10).optional()
});

export const settingSetSchema = z.object({
  key: z.string().trim().min(1).max(100),
  value: z.unknown()
});

export const trackMetadataUpdateSchema = z.object({
  trackId: positiveIntSchema,
  title: z.string().trim().min(1).max(300),
  artistName: z.string().trim().min(1).max(300),
  albumTitle: z.string().trim().min(1).max(300),
  albumArtist: z.string().max(300).nullable(),
  genre: z.string().max(120).nullable(),
  year: z.number().int().min(1000).max(2999).nullable(),
  trackNumber: z.number().int().min(1).max(999).nullable()
});

export const notifyTrackSchema = z.object({
  title: z.string().min(1).max(200),
  body: z.string().max(300)
});
