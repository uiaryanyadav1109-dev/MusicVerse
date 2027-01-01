import { db } from '@/db/database';

const urlCache = new Map<string, string>();
const pendingLoads = new Map<string, Promise<string | null>>();

export function getCachedArtworkUrl(hash: string | null | undefined): string | null {
  if (!hash) return null;
  return urlCache.get(hash) ?? null;
}

export async function resolveArtworkUrl(hash: string | null | undefined): Promise<string | null> {
  if (!hash) return null;
  const cached = urlCache.get(hash);
  if (cached) return cached;

  const inflight = pendingLoads.get(hash);
  if (inflight) return inflight;

  const promise = db.artworks
    .get(hash)
    .then((row) => {
      if (!row) return null;
      const url = URL.createObjectURL(row.blob);
      urlCache.set(hash, url);
      return url;
    })
    .finally(() => {
      pendingLoads.delete(hash);
    });

  pendingLoads.set(hash, promise);
  return promise;
}
