import { FolderPlus, RefreshCw, Trash2 } from 'lucide-react';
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
  const purgeMissing = useLibraryStore((s) => s.purgeMissing);

  const isScanning = scanProgress.status === 'scanning';

  return (
    <div className="view-container">
      <div className="view-header">
        <div>
          <h1 className="view-title">Folders & Settings</h1>
          <p className="view-subtitle">Manage your local offline music directories and library database</p>
        </div>
      </div>

      <div className="settings-scroll">
        <section className="settings-card">
          <div className="settings-card-header">
            <h2 className="settings-card-title">Music Folders</h2>
            <div className="view-actions">
              <button
                type="button"
                className="secondary-btn"
                disabled={isScanning}
                onClick={() => void scanAll()}
              >
                <RefreshCw size={14} className={isScanning ? 'spin' : ''} />
                {isScanning ? 'Scanning...' : 'Rescan Library'}
              </button>
              <button type="button" className="primary-btn" onClick={() => void addFolderViaDialog()}>
                <FolderPlus size={15} /> Add Folder
              </button>
            </div>
          </div>

          <div className="folder-list">
            {folders.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
                No folders added yet. Click &ldquo;Add Folder&rdquo; to scan music from your computer.
              </div>
            ) : (
              folders.map((folder) => (
                <div key={folder.id} className="folder-row">
                  <span className="folder-path">{folder.path}</span>
                  <button
                    type="button"
                    className="danger-btn"
                    onClick={() => void removeFolder(folder.id)}
                  >
                    <Trash2 size={14} /> Remove
                  </button>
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
