import { useEffect, useRef, useState } from 'react';
import {
  CopyCheck,
  DatabaseBackup,
  FolderPlus,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import type { DuplicateGroup } from '@shared/types/music';
import { libraryService } from '@/services/libraryService';
import { useLibraryStore } from '@/store/libraryStore';
import { useToastStore } from '@/store/toastStore';
import { type ThemeMode, useUiStore } from '@/store/uiStore';
import { formatTotalDuration } from '@/utils/format';
import './Views.css';

const ACCENT_SWATCHES = ['#8b5cf6', '#6366f1', '#10b981', '#f43f5e', '#f59e0b', '#06b6d4'];

export function SettingsView() {
  const folders = useLibraryStore((s) => s.folders);
  const importHistory = useLibraryStore((s) => s.importHistory);
  const stats = useLibraryStore((s) => s.stats);
  const scanProgress = useLibraryStore((s) => s.scanProgress);
  const removeFolder = useLibraryStore((s) => s.removeFolder);
  const scanAll = useLibraryStore((s) => s.scanAll);
  const scanFolder = useLibraryStore((s) => s.scanFolder);
  const reauthorizeFolder = useLibraryStore((s) => s.reauthorizeFolder);
  const cancelScan = useLibraryStore((s) => s.cancelScan);
  const purgeMissing = useLibraryStore((s) => s.purgeMissing);
  const clearAllLibrary = useLibraryStore((s) => s.clearAllLibrary);
  const loadLibrary = useLibraryStore((s) => s.loadLibrary);

  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);
  const accentColor = useUiStore((s) => s.accentColor);
  const setAccentColor = useUiStore((s) => s.setAccentColor);
  const openImportModal = useUiStore((s) => s.openImportModal);
  const openConfirm = useUiStore((s) => s.openConfirm);
  const showToast = useToastStore((s) => s.showToast);

  const [duplicates, setDuplicates] = useState<DuplicateGroup[] | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [storageEstimate, setStorageEstimate] = useState<{ usageMb: number; quotaMb: number } | null>(null);
  const [isPersisted, setIsPersisted] = useState<boolean | null>(null);
  const backupFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (navigator.storage?.estimate) {
      void navigator.storage.estimate().then((est) => {
        setStorageEstimate({
          usageMb: Math.round(((est.usage ?? 0) / (1024 * 1024)) * 10) / 10,
          quotaMb: Math.round(((est.quota ?? 0) / (1024 * 1024)) * 10) / 10
        });
      });
    }
    if (navigator.storage?.persisted) {
      void navigator.storage.persisted().then(setIsPersisted);
    }
  }, [stats]);

  const handleRequestPersistence = async () => {
    if (!navigator.storage?.persist) {
      setStatusNote('Persistent storage API is not supported in this browser.');
      return;
    }
    const granted = await navigator.storage.persist();
    setIsPersisted(granted);
    setStatusNote(
      granted
        ? 'Persistent storage granted by browser.'
        : 'Browser declined persistent storage; OS may clear data under low disk space.'
    );
  };

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isAndroid = /Android/.test(ua);

  const isScanning = scanProgress.status === 'scanning';

  const formatBytes = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };

  const handleFindDuplicates = async () => {
    const res = await libraryService.findDuplicates();
    setDuplicates(res);
  };

  const handleBackup = async () => {
    const json = await libraryService.exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `musicvault-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusNote('MusicVault playlists & settings backup downloaded.');
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    e.target.value = '';

    let preview;
    try {
      preview = libraryService.previewBackupJson(text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid backup file.', 'error');
      return;
    }

    const exportedStr = preview.exportedAt
      ? ` (exported ${new Date(preview.exportedAt).toLocaleString()})`
      : '';

    openConfirm({
      title: 'Restore Metadata Backup',
      message: `Restore ${preview.playlistCount} playlist(s), ${preview.playlistTrackCount} playlist track link(s), and ${preview.settingCount} setting(s)${exportedStr}? Current playlists and settings will be replaced (imported audio files remain untouched).`,
      confirmLabel: 'Restore Backup',
      destructive: true,
      onConfirm: async () => {
        try {
          await libraryService.importBackupJson(text);
          await loadLibrary();
          showToast('Metadata backup restored', 'success');
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Failed to restore backup.', 'error');
        }
      }
    });
  };

  return (
    <div className="view-container">
      <div className="view-header">
        <div>
          <h1 className="view-title">Settings & Library</h1>
          <p className="view-subtitle">
            Appearance, local IndexedDB music folders, duplicate detection, and offline backups
          </p>
        </div>
      </div>

      <div className="settings-scroll">
        {statusNote && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 8,
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent-hover)',
              fontSize: 13
            }}
          >
            {statusNote}
          </div>
        )}

        <section className="settings-card">
          <h2 className="settings-card-title">Appearance & Theme</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            {(['dark', 'amoled', 'light'] as ThemeMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                className={theme === mode ? 'primary-btn' : 'secondary-btn'}
                onClick={() => setTheme(mode)}
              >
                {mode === 'dark' ? 'Dark' : mode === 'amoled' ? 'AMOLED Black' : 'Light'}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4 }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Accent Color:</span>
            {ACCENT_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Accent ${hex}`}
                onClick={() => setAccentColor(hex)}
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: '999px',
                  backgroundColor: hex,
                  border:
                    accentColor === hex ? '2px solid var(--text-primary)' : '2px solid transparent'
                }}
              />
            ))}
            <input
              type="color"
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              title="Custom Accent Color"
              style={{ width: 28, height: 28, border: 'none', background: 'none', cursor: 'pointer' }}
            />
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-card-header">
            <h2 className="settings-card-title">Music Folders (IndexedDB)</h2>
            <div className="view-actions">
              {isScanning ? (
                <button type="button" className="danger-btn" onClick={cancelScan}>
                  <X size={14} /> Cancel Scan ({scanProgress.processedFiles}/
                  {scanProgress.totalFiles || '?'})
                </button>
              ) : (
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={folders.length === 0}
                  onClick={() => void scanAll()}
                >
                  <RefreshCw size={14} /> Rescan All
                </button>
              )}
              <button type="button" className="primary-btn" onClick={openImportModal}>
                <FolderPlus size={15} /> Import Music
              </button>
            </div>
          </div>

          <div className="folder-list">
            {folders.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
                No folders added yet. Click &ldquo;Import Music Folder&rdquo; to select a local
                music directory.
              </div>
            ) : (
              folders.map((folder) => (
                <div key={folder.id} className="folder-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="folder-path">{folder.name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                      {folder.permissionState === 'granted'
                        ? 'Read access granted'
                        : folder.permissionState === 'fallback'
                          ? 'Stored locally in IndexedDB'
                          : 'Permission required after restart'}{' '}
                      •{' '}
                      {folder.lastScannedAt
                        ? `Last scanned: ${new Date(folder.lastScannedAt).toLocaleString()}`
                        : 'Not scanned yet'}
                    </div>
                  </div>
                  <div className="view-actions">
                    {folder.dirHandle && folder.permissionState !== 'granted' && (
                      <button
                        type="button"
                        className="primary-btn"
                        style={{ padding: '6px 12px', fontSize: 12 }}
                        onClick={() => void reauthorizeFolder(folder.id)}
                      >
                        Grant Access
                      </button>
                    )}
                    {folder.dirHandle && (
                      <button
                        type="button"
                        className="secondary-btn"
                        disabled={isScanning}
                        onClick={() => void scanFolder(folder.id)}
                      >
                        <RefreshCw size={13} /> Rescan
                      </button>
                    )}
                    <button
                      type="button"
                      className="danger-btn"
                      onClick={() => {
                        openConfirm({
                          title: 'Remove Music Folder',
                          message: `Remove "${folder.name}" from MusicVault's library index? Your original audio files on disk will not be deleted.`,
                          confirmLabel: 'Remove Folder',
                          destructive: true,
                          onConfirm: async () => {
                            await removeFolder(folder.id);
                            showToast(`Removed "${folder.name}"`, 'info');
                          }
                        });
                      }}
                    >
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-card-header">
            <h2 className="settings-card-title">Duplicate Track Detection</h2>
            <button type="button" className="secondary-btn" onClick={() => void handleFindDuplicates()}>
              <CopyCheck size={14} /> Scan for Duplicates
            </button>
          </div>
          {duplicates === null ? (
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              Detect tracks with matching Title and Artist across your library.
            </div>
          ) : duplicates.length === 0 ? (
            <div style={{ fontSize: 13, color: '#34d399' }}>No duplicate tracks detected.</div>
          ) : (
            <div className="folder-list">
              {duplicates.map((grp) => (
                <div key={grp.key} className="folder-row">
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>
                      {grp.title} — {grp.artistName}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {grp.tracks.length} copies (
                      {grp.tracks.map((t) => t.codec ?? 'Audio').join(', ')})
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="settings-card">
          <div className="settings-card-header">
            <h2 className="settings-card-title">Storage, Backup & Library Cleanup</h2>
            <div className="view-actions">
              <button type="button" className="secondary-btn" onClick={() => void handleBackup()}>
                <DatabaseBackup size={14} /> Export Metadata Backup
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => backupFileRef.current?.click()}
              >
                <Upload size={14} /> Restore Metadata Backup
              </button>
            </div>
          </div>

          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Note: Metadata backups export playlists and settings only—they do not back up audio
            files.
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 12.5,
              color: 'var(--text-secondary)'
            }}
          >
            <HardDrive size={15} />
            <span>
              IndexedDB Library Size: <strong>{formatBytes(stats?.totalBytes ?? 0)}</strong>
              {storageEstimate &&
                ` • Browser Used: ${storageEstimate.usageMb} MB / ${storageEstimate.quotaMb} MB`}
            </span>
          </div>

          {storageEstimate && storageEstimate.quotaMb > 0 && storageEstimate.usageMb / storageEstimate.quotaMb > 0.8 && (
            <div style={{ fontSize: 12.5, color: 'var(--warning)' }}>
              Warning: Browser storage is over 80% full. Consider removing unused tracks or linking
              folders by handle.
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Persistent Storage:{' '}
              <strong>
                {isPersisted === null ? 'Unknown' : isPersisted ? 'Granted' : 'Best-Effort'}
              </strong>
            </span>
            <button type="button" className="secondary-btn" onClick={() => void handleRequestPersistence()}>
              <ShieldCheck size={14} /> Request Persistent Storage
            </button>
          </div>

          {isIos && (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Note for iPhone/iPad: iOS Safari does not support directory-handle browsing. Use{' '}
              <strong>Import Audio Files</strong> to select songs from Apple Files into MusicVault&apos;s
              private IndexedDB storage (removing them later never deletes your original files).
            </div>
          )}

          {stats && (
            <div className="stats-grid">
              <div className="stat-box">
                <div className="stat-value">{stats.totalTracks}</div>
                <div className="stat-label">Tracks</div>
              </div>
              <div className="stat-box">
                <div className="stat-value">{stats.totalAlbums}</div>
                <div className="stat-label">Albums</div>
              </div>
              <div className="stat-box">
                <div className="stat-value">{stats.totalArtists}</div>
                <div className="stat-label">Artists</div>
              </div>
              <div className="stat-box">
                <div className="stat-value">{formatTotalDuration(stats.totalDurationSec)}</div>
                <div className="stat-label">Total Playtime</div>
              </div>
            </div>
          )}

          {stats && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {stats.missingTracks > 0 && (
                <button type="button" className="danger-btn" onClick={() => void purgeMissing()}>
                  Purge {stats.missingTracks} Missing Tracks
                </button>
              )}
              {stats.totalTracks > 0 && (
                <button
                  type="button"
                  className="danger-btn"
                  onClick={() => {
                    openConfirm({
                      title: 'Clear Entire MusicVault Library',
                      message:
                        'Remove all imported songs, playlists, and cached artwork from MusicVault? Your original music files on disk will not be deleted.',
                      confirmLabel: 'Clear Library',
                      destructive: true,
                      onConfirm: async () => {
                        await clearAllLibrary();
                        showToast('MusicVault library cleared', 'info');
                      }
                    });
                  }}
                >
                  <Trash2 size={14} /> Clear Library
                </button>
              )}
            </div>
          )}
        </section>

        {importHistory.length > 0 && (
          <section className="settings-card">
            <h2 className="settings-card-title">Recent Import History</h2>
            <div className="folder-list">
              {importHistory.map((item) => (
                <div key={item.id} className="folder-row">
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{item.sourceName}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {new Date(item.timestamp).toLocaleString()}
                    </div>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    +{item.addedCount} added • {item.skippedCount} skipped • {item.failedCount} failed
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="settings-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Smartphone size={16} />
            <h2 className="settings-card-title">Install MusicVault App</h2>
          </div>
          {isIos ? (
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              In <strong>Safari</strong>, tap the <strong>Share</strong> button at the bottom of the
              screen, then choose <strong>Add to Home Screen</strong> to install MusicVault as a
              standalone offline app.
            </p>
          ) : isAndroid ? (
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              In <strong>Chrome</strong> or <strong>Samsung Internet</strong>, tap the browser menu
              (<strong>⋮</strong>) and choose <strong>Install app</strong> /{' '}
              <strong>Add to Home screen</strong>, or tap <strong>Install App</strong> in the top
              bar.
            </p>
          ) : (
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              In <strong>Chrome</strong> or <strong>Microsoft Edge</strong> on Windows, click{' '}
              <strong>Install App</strong> in the top bar or the install icon in the address bar to
              install MusicVault as a standalone desktop PWA.
            </p>
          )}
        </section>
      </div>

      <input
        ref={backupFileRef}
        type="file"
        accept=".json"
        style={{ display: 'none' }}
        onChange={(e) => void handleRestoreFile(e)}
      />
    </div>
  );
}
