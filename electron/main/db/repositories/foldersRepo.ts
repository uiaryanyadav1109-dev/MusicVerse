import type { MusicFolder } from '@shared/types/music';
import { getDb } from '../connection';

interface FolderRow {
  id: number;
  path: string;
  added_at: number;
  last_scanned_at: number | null;
  is_enabled: number;
}

function mapFolder(row: FolderRow): MusicFolder {
  return {
    id: row.id,
    path: row.path,
    addedAt: row.added_at,
    lastScannedAt: row.last_scanned_at,
    isEnabled: row.is_enabled === 1
  };
}

export const foldersRepo = {
  list(): MusicFolder[] {
    const rows = getDb()
      .prepare('SELECT id, path, added_at, last_scanned_at, is_enabled FROM music_folders ORDER BY added_at ASC')
      .all() as FolderRow[];
    return rows.map(mapFolder);
  },

  listEnabled(): MusicFolder[] {
    const rows = getDb()
      .prepare('SELECT id, path, added_at, last_scanned_at, is_enabled FROM music_folders WHERE is_enabled = 1 ORDER BY added_at ASC')
      .all() as FolderRow[];
    return rows.map(mapFolder);
  },

  add(folderPath: string): MusicFolder {
    const db = getDb();
    const existing = db
      .prepare('SELECT id, path, added_at, last_scanned_at, is_enabled FROM music_folders WHERE path = ?')
      .get(folderPath) as FolderRow | undefined;
    if (existing) {
      return mapFolder(existing);
    }

    const now = Date.now();
    const result = db
      .prepare('INSERT INTO music_folders (path, added_at, is_enabled) VALUES (?, ?, 1)')
      .run(folderPath, now);

    return {
      id: Number(result.lastInsertRowid),
      path: folderPath,
      addedAt: now,
      lastScannedAt: null,
      isEnabled: true
    };
  },

  remove(folderId: number): void {
    getDb().prepare('DELETE FROM music_folders WHERE id = ?').run(folderId);
  },

  setEnabled(folderId: number, enabled: boolean): void {
    getDb()
      .prepare('UPDATE music_folders SET is_enabled = ? WHERE id = ?')
      .run(enabled ? 1 : 0, folderId);
  },

  markScanned(folderId: number): void {
    getDb()
      .prepare('UPDATE music_folders SET last_scanned_at = ? WHERE id = ?')
      .run(Date.now(), folderId);
  }
};
