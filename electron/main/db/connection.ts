import Database from 'better-sqlite3';
import { app } from 'electron';
import { copyFileSync, existsSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { runMigrations } from './migrations';

let dbInstance: Database.Database | null = null;
let portableDetected = false;

export function configurePortableMode(): boolean {
  const portableEnvDir = process.env.PORTABLE_EXECUTABLE_DIR;
  const exeDir = dirname(app.getPath('exe'));
  const flagPath = join(exeDir, 'vibeplay-portable.flag');
  const localDataDir = join(exeDir, 'VibePlayData');

  if (portableEnvDir) {
    const dir = join(portableEnvDir, 'VibePlayData');
    mkdirSync(dir, { recursive: true });
    app.setPath('userData', dir);
    portableDetected = true;
    return true;
  }

  if (existsSync(flagPath) || existsSync(localDataDir)) {
    mkdirSync(localDataDir, { recursive: true });
    app.setPath('userData', localDataDir);
    portableDetected = true;
    return true;
  }

  portableDetected = false;
  return false;
}

export function isPortableMode(): boolean {
  return portableDetected;
}

export function getArtworkCacheDir(): string {
  const dir = join(app.getPath('userData'), 'artwork-cache');
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function initDatabase(): Database.Database {
  if (dbInstance) return dbInstance;

  const userDataDir = app.getPath('userData');
  mkdirSync(userDataDir, { recursive: true });
  const dbPath = join(userDataDir, 'vibeplay.db');

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('synchronous = NORMAL');

  runMigrations(db);
  dbInstance = db;
  return db;
}

export function getDb(): Database.Database {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
}

export async function backupDatabaseToFile(destPath: string): Promise<void> {
  const db = getDb();
  await db.backup(destPath);
}

export function restoreDatabaseFromFile(sourcePath: string): void {
  // Validate source SQLite file before overwriting
  const probe = new Database(sourcePath, { readonly: true });
  try {
    const tableCheck = probe
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='tracks'")
      .get();
    if (!tableCheck) {
      throw new Error('Selected file is not a valid VibePlay database backup.');
    }
  } finally {
    probe.close();
  }

  const dbPath = join(app.getPath('userData'), 'vibeplay.db');
  closeDatabase();
  copyFileSync(sourcePath, dbPath);
  initDatabase();
}

export function closeDatabase(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
