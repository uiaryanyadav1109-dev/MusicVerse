import { useRef, useState } from 'react';
import {
  BarChart3,
  Clock,
  Disc,
  Disc3,
  FileUp,
  FolderPlus,
  Heart,
  Home,
  ListMusic,
  Mic2,
  Music,
  PlayCircle,
  Plus,
  Settings,
  SlidersHorizontal,
  Tag
} from 'lucide-react';
import { libraryService } from '@/services/libraryService';
import { useLibraryStore } from '@/store/libraryStore';
import { useUiStore } from '@/store/uiStore';
import './Sidebar.css';

export function Sidebar() {
  const activeView = useUiStore((s) => s.activeView);
  const selectedPlaylistId = useUiStore((s) => s.selectedPlaylistId);
  const isMobileNavOpen = useUiStore((s) => s.isMobileNavOpen);
  const setView = useUiStore((s) => s.setView);
  const openPlaylist = useUiStore((s) => s.openPlaylist);
  const closeMobileNav = useUiStore((s) => s.closeMobileNav);

  const playlists = useLibraryStore((s) => s.playlists);
  const refreshPlaylists = useLibraryStore((s) => s.refreshPlaylists);
  const setSearchQuery = useLibraryStore((s) => s.setSearchQuery);
  const addFolderViaDialog = useLibraryStore((s) => s.addFolderViaDialog);
  const importFilesFallback = useLibraryStore((s) => s.importFilesFallback);

  const [isCreating, setIsCreating] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const folderFallbackRef = useRef<HTMLInputElement>(null);
  const m3uInputRef = useRef<HTMLInputElement>(null);

  const navigate = (view: Parameters<typeof setView>[0]) => {
    void setSearchQuery('');
    setView(view);
  };

  const handleImportFolder = async () => {
    if (window.showDirectoryPicker) {
      try {
        await addFolderViaDialog();
      } catch {
        // User cancelled directory picker
      }
    } else {
      folderFallbackRef.current?.click();
    }
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    const created = await libraryService.createPlaylist(trimmed);
    await refreshPlaylists();
    setNewPlaylistName('');
    setIsCreating(false);
    openPlaylist(created.id);
  };

  const handleM3uImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const name = file.name.replace(/\.(m3u8?|txt)$/i, '');
    const pl = await libraryService.importM3uText(name, text);
    await refreshPlaylists();
    openPlaylist(pl.id);
    e.target.value = '';
  };

  return (
    <>
      {isMobileNavOpen && <div className="sidebar-backdrop" onClick={closeMobileNav} />}
      <aside className={`sidebar ${isMobileNavOpen ? 'open' : ''}`}>
        <div className="sidebar-logo">
          <div className="sidebar-logo-badge">
            <Disc3 size={20} />
          </div>
          <div className="sidebar-logo-text">
            <span className="sidebar-brand-name">MusicVault</span>
            <span className="sidebar-brand-tag">Offline PWA</span>
          </div>
        </div>

        <div className="sidebar-section">
          <button
            type="button"
            className={`sidebar-item ${activeView === 'home' ? 'active' : ''}`}
            onClick={() => navigate('home')}
          >
            <Home size={16} />
            <span>Home</span>
          </button>
        </div>

        <div className="sidebar-section">
          <div className="sidebar-heading">Music Library</div>
          <button
            type="button"
            className={`sidebar-item ${activeView === 'tracks' ? 'active' : ''}`}
            onClick={() => navigate('tracks')}
          >
            <Music size={16} />
            <span>Songs</span>
          </button>
          <button
            type="button"
            className={`sidebar-item ${activeView === 'albums' || activeView === 'album-detail' ? 'active' : ''}`}
            onClick={() => navigate('albums')}
          >
            <Disc size={16} />
            <span>Albums</span>
          </button>
          <button
            type="button"
            className={`sidebar-item ${activeView === 'artists' || activeView === 'artist-detail' ? 'active' : ''}`}
            onClick={() => navigate('artists')}
          >
            <Mic2 size={16} />
            <span>Artists</span>
          </button>
          <button
            type="button"
            className={`sidebar-item ${activeView === 'genres' || activeView === 'genre-detail' ? 'active' : ''}`}
            onClick={() => navigate('genres')}
          >
            <Tag size={16} />
            <span>Genres</span>
          </button>
          <button
            type="button"
            className={`sidebar-item ${activeView === 'favorites' ? 'active' : ''}`}
            onClick={() => navigate('favorites')}
          >
            <Heart size={16} />
            <span>Favorites</span>
          </button>
          <button
            type="button"
            className={`sidebar-item ${activeView === 'recent' ? 'active' : ''}`}
            onClick={() => navigate('recent')}
          >
            <Clock size={16} />
            <span>Recently Played</span>
          </button>
          <button
            type="button"
            className={`sidebar-item ${activeView === 'stats' ? 'active' : ''}`}
            onClick={() => navigate('stats')}
          >
            <BarChart3 size={16} />
            <span>Insights</span>
          </button>
          <button
            type="button"
            className={`sidebar-item ${activeView === 'now-playing' ? 'active' : ''}`}
            onClick={() => navigate('now-playing')}
          >
            <PlayCircle size={16} />
            <span>Now Playing</span>
          </button>
          <button
            type="button"
            className={`sidebar-item ${activeView === 'equalizer' ? 'active' : ''}`}
            onClick={() => navigate('equalizer')}
          >
            <SlidersHorizontal size={16} />
            <span>Equalizer & FX</span>
          </button>
        </div>

        <div className="sidebar-section sidebar-playlists">
          <div className="sidebar-heading-row">
            <span className="sidebar-heading">Playlists</span>
            <div style={{ display: 'flex', gap: 2 }}>
              <button
                type="button"
                className="sidebar-add-btn"
                title="Import M3U Playlist"
                onClick={() => m3uInputRef.current?.click()}
              >
                <FileUp size={13} />
              </button>
              <button
                type="button"
                className="sidebar-add-btn"
                title="New Playlist"
                onClick={() => setIsCreating((v) => !v)}
              >
                <Plus size={14} />
              </button>
            </div>
          </div>

          {isCreating && (
            <form onSubmit={(e) => void handleCreatePlaylist(e)} className="sidebar-new-playlist">
              <input
                type="text"
                autoFocus
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="Playlist name..."
                className="sidebar-new-input"
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setIsCreating(false);
                    setNewPlaylistName('');
                  }
                }}
              />
            </form>
          )}

          <div className="sidebar-playlist-list">
            {playlists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                className={`sidebar-item ${activeView === 'playlist' && selectedPlaylistId === pl.id ? 'active' : ''}`}
                onClick={() => {
                  void setSearchQuery('');
                  openPlaylist(pl.id);
                }}
              >
                <ListMusic size={15} />
                <span className="sidebar-item-label">{pl.name}</span>
                <span className="sidebar-item-count">{pl.trackCount}</span>
              </button>
            ))}
            {playlists.length === 0 && !isCreating && (
              <div className="sidebar-empty-hint">No playlists yet</div>
            )}
          </div>
        </div>

        <div className="sidebar-footer">
          <button type="button" className="sidebar-item" onClick={() => void handleImportFolder()}>
            <FolderPlus size={16} />
            <span>Import Music Folder</span>
          </button>
          <button
            type="button"
            className={`sidebar-item ${activeView === 'settings' ? 'active' : ''}`}
            onClick={() => navigate('settings')}
          >
            <Settings size={16} />
            <span>Settings</span>
          </button>
        </div>

        <input
          ref={folderFallbackRef}
          type="file"
          style={{ display: 'none' }}
          multiple
          // @ts-expect-error webkitdirectory is supported in Chromium/Edge
          webkitdirectory=""
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void importFilesFallback(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <input
          ref={m3uInputRef}
          type="file"
          accept=".m3u,.m3u8"
          style={{ display: 'none' }}
          onChange={(e) => void handleM3uImport(e)}
        />
      </aside>
    </>
  );
}
