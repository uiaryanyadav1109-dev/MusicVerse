import { useEffect, useState } from 'react';
import {
  CopyCheck,
  DatabaseBackup,
  FolderPlus,
  HardDrive,
  RefreshCw,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import type { AppInfo } from '@shared/types/ipc';
import type { DuplicateGroup } from '@shared/types/music';
import { useLibraryStore } from '@/store/libraryStore';
import { type ThemeMode, useUiStore } from '@/store/uiStore';
import { formatTotalDuration } from '@/utils/format';
import './Views.css';

const ACCENT_SWATCHES = ['#8b5cf6', '#6366f1', '#10b981', '#f43f5e', '#f59e0b', '#06b6d4'];

export function SettingsView() {
  const folders = useLibraryStore((s) => s.folders);
  const stats = useLibraryStore((s) => s.stats);
  const scanProgress = useLibraryStore((s) => s.scanProgress);
  const addFolderViaDialog = useLibraryStore((s) => s.addFolderViaDialog);
  const removeFolder = useLibraryStore((s) => s.removeFolder);
  const scanAll = useLibraryStore((s) => s.scanAll);
  const scanFolder = useLibraryStore((s) => s.scanFolder);
  const cancelScan = useLibraryStore((s) => s.cancelScan);
  const purgeMissing = useLibraryStore((s) => s.purgeMissing);
  const loadLibrary = useLibraryStore((s) => s.loadLibrary);

  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);
  const accentColor = useUiStore((s) => s.accentColor);
  const setAccentColor = useUiStore((s) => s.setAccentColor);
  const notificationsEnabled = useUiStore((s) => s.notificationsEnabled);
  const setNotificationsEnabled = useUiStore((s) => s.setNotificationsEnabled);
  const minimizeToTray = useUiStore((s) => s.minimizeToTray);
  const setMinimizeToTray = useUiStore((s) => s.setMinimizeToTray);
  const globalShortcutsEnabled = useUiStore((s) => s.globalShortcutsEnabled);
  const setGlobalShortcutsEnabled = useUiStore((s) => s.setGlobalShortcutsEnabled);

  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [duplicates, setDuplicates] = useState<DuplicateGroup[] | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    void window.vibeplay.app.getInfo().then(setAppInfo);
  }, []);

  const isScanning = scanProgress.status === 'scanning';

  const handleFindDuplicates = async () => {
    const res = await window.vibeplay.library.findDuplicates();
    setDuplicates(res);
  };

  const handleBackup = async () => {
    const savedPath = await window.vibeplay.library.backupDatabase();
    if (savedPath) {
      setStatusNote(`Library backup saved to ${savedPath}`);
    }
  };

  const handleRestore = async () => {
    if (!window.confirm('Restoring a backup replaces your current library database. Continue?')) {
      return;
    }
    try {
      const ok = await window.vibeplay.library.restoreDatabase();
      if (ok) {
        await loadLibrary();
        setStatusNote('Library database restored successfully.');
      }
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Failed to restore backup.');
    }
  };

  return (
    <div className="view-container">
      <div className="view-header">
        <div>
          <h1 className="view-title">Settings & Library</h1>
          <p className="view-subtitle">
            Appearance, desktop integration, local folders, duplicates, and offline backups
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
                  border: accentColor === hex ? '2px solid var(--text-primary)' : '2px solid transparent'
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
          <h2 className="settings-card-title">Desktop & Shortcuts</h2>
          <label className="fx-toggle-row">
            <span>Global Media Keys & Shortcuts (Ctrl+Shift+Space / Left / Right)</span>
            <input
              type="checkbox"
              checked={globalShortcutsEnabled}
              onChange={(e) => setGlobalShortcutsEnabled(e.target.checked)}
            />
          </label>
          <label className="fx-toggle-row">
            <span>Desktop Notifications on Track Change (when minimized)</span>
            <input
              type="checkbox"
              checked={notificationsEnabled}
              onChange={(e) => setNotificationsEnabled(e.target.checked)}
            />
          </label>
          <label className="fx-toggle-row">
            <span>Minimize to System Tray on Close</span>
            <input
              type="checkbox"
              checked={minimizeToTray}
              onChange={(e) => setMinimizeToTray(e.target.checked)}
            />
          </label>
        </section>

        <section className="settings-card">
          <div className="settings-card-header">
            <h2 className="settings-card-title">Music Folders</h2>
            <div className="view-actions">
              {isScanning ? (
                <button type="button" className="danger-btn" onClick={() => void cancelScan()}>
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
              <button type="button" className="primary-btn" onClick={() => void addFolderViaDialog()}>
                <FolderPlus size={15} /> Import Music Folder
              </button>
            </div>
          </div>

          <div className="folder-list">
            {folders.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
                No folders added yet. Click &ldquo;Import Music Folder&rdquo; to select one or more
                directories.
              </div>
            ) : (
              folders.map((folder) => (
                <div key={folder.id} className="folder-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="folder-path">{folder.path}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                      {folder.lastScannedAt
                        ? `Last scanned: ${new Date(folder.lastScannedAt).toLocaleString()}`
                        : 'Not scanned yet'}
                    </div>
                  </div>
                  <div className="view-actions">
                    <button
                      type="button"
                      className="secondary-btn"
                      disabled={isScanning}
                      onClick={() => void scanFolder(folder.id)}
                    >
                      <RefreshCw size={13} /> Rescan
                    </button>
                    <button
                      type="button"
                      className="danger-btn"
                      onClick={() => {
                        if (window.confirm(`Remove folder "${folder.path}" from VibePlay?`)) {
                          void removeFolder(folder.id);
                        }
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
                      {grp.tracks.length} copies ({grp.tracks.map((t) => t.codec ?? 'Audio').join(', ')})
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="settings-card">
          <div className="settings-card-header">
            <h2 className="settings-card-title">Backup, Restore & Portable Mode</h2>
            <div className="view-actions">
              <button type="button" className="secondary-btn" onClick={() => void handleBackup()}>
                <DatabaseBackup size={14} /> Backup Database
              </button>
              <button type="button" className="secondary-btn" onClick={() => void handleRestore()}>
                <Upload size={14} /> Restore Backup
              </button>
            </div>
          </div>

          {appInfo && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              <HardDrive size={15} />
              <span>
                Mode: <strong>{appInfo.isPortable ? 'Portable Mode' : 'Standard Desktop'}</strong> • Data
                directory: <code>{appInfo.userDataPath}</code>
              </span>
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

          {stats && stats.missingTracks > 0 && (
            <div>
              <button type="button" className="danger-btn" onClick={() => void purgeMissing()}>
                Purge {stats.missingTracks} Missing Tracks
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
