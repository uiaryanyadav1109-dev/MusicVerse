import { FolderPlus, RefreshCw, Trash2, X } from 'lucide-react';
import { useLibraryStore } from '@/store/libraryStore';
import { formatTotalDuration } from '@/utils/format';
import './Views.css';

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

  const isScanning = scanProgress.status === 'scanning';

  return (
    <div className="view-container">
      <div className="view-header">
        <div>
          <h1 className="view-title">Folders & Settings</h1>
          <p className="view-subtitle">
            Manage your local offline music directories and SQLite library index
          </p>
        </div>
      </div>

      <div className="settings-scroll">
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

          {scanProgress.status === 'completed' && scanProgress.totalFiles > 0 && (
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Last scan: {scanProgress.addedCount} added, {scanProgress.updatedCount} updated,{' '}
              {scanProgress.missingCount} missing.
            </div>
          )}
          {scanProgress.status === 'cancelled' && (
            <div style={{ fontSize: 12.5, color: '#fbbf24' }}>
              Scan cancelled ({scanProgress.processedFiles} of {scanProgress.totalFiles} files
              processed).
            </div>
          )}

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
                      onClick={() => void removeFolder(folder.id)}
                    >
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {stats && (
          <section className="settings-card">
            <div className="settings-card-header">
              <h2 className="settings-card-title">Library Statistics</h2>
              {stats.missingTracks > 0 && (
                <button type="button" className="danger-btn" onClick={() => void purgeMissing()}>
                  Purge {stats.missingTracks} Missing Tracks
                </button>
              )}
            </div>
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
          </section>
        )}
      </div>
    </div>
  );
}
