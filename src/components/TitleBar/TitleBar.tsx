import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Menu,
  Moon,
  Palette,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Wifi,
  WifiOff,
  X
} from 'lucide-react';
import { useLibraryStore } from '@/store/libraryStore';
import { usePwaStore } from '@/store/pwaStore';
import { type ActiveView, useUiStore } from '@/store/uiStore';
import './TitleBar.css';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const VIEW_TITLES: Record<ActiveView, string> = {
  home: 'Home',
  tracks: 'All Songs',
  albums: 'Albums',
  'album-detail': 'Album',
  artists: 'Artists',
  'artist-detail': 'Artist',
  genres: 'Genres',
  'genre-detail': 'Genre',
  favorites: 'Favorites',
  recent: 'Recently Played',
  stats: 'Insights',
  'now-playing': 'Now Playing',
  equalizer: 'Equalizer & FX',
  playlist: 'Playlist',
  settings: 'Settings'
};

export function TitleBar() {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const searchQuery = useLibraryStore((s) => s.searchQuery);
  const setSearchQuery = useLibraryStore((s) => s.setSearchQuery);
  const scanProgress = useLibraryStore((s) => s.scanProgress);
  const cancelScan = useLibraryStore((s) => s.cancelScan);

  const activeView = useUiStore((s) => s.activeView);
  const historyIndex = useUiStore((s) => s.historyIndex);
  const historyLength = useUiStore((s) => s.history.length);
  const goBack = useUiStore((s) => s.goBack);
  const goForward = useUiStore((s) => s.goForward);
  const setView = useUiStore((s) => s.setView);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const toggleMobileNav = useUiStore((s) => s.toggleMobileNav);
  const theme = useUiStore((s) => s.theme);

  const isOnline = usePwaStore((s) => s.isOnline);
  const needRefresh = usePwaStore((s) => s.needRefresh);
  const applyUpdate = usePwaStore((s) => s.applyUpdate);

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < historyLength - 1;

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') setInstallPrompt(null);
  };

  const isScanning = scanProgress.status === 'scanning';

  return (
    <header className="titlebar">
      <div className="titlebar-nav">
        <button
          type="button"
          className="nav-circle-btn mobile-menu-btn"
          onClick={toggleMobileNav}
          title="Menu"
          aria-label="Open Navigation"
        >
          <Menu size={16} />
        </button>
        <button
          type="button"
          className="nav-circle-btn"
          disabled={!canGoBack}
          onClick={goBack}
          title="Back"
          aria-label="Back"
        >
          <ChevronLeft size={16} />
        </button>
        <button
          type="button"
          className="nav-circle-btn"
          disabled={!canGoForward}
          onClick={goForward}
          title="Forward"
          aria-label="Forward"
        >
          <ChevronRight size={16} />
        </button>
        <span className="titlebar-breadcrumb">
          {searchQuery.trim() ? 'Search' : VIEW_TITLES[activeView]}
        </span>
      </div>

      <div className="titlebar-center">
        <div className="titlebar-search">
          <Search size={14} className="titlebar-search-icon" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => void setSearchQuery(e.target.value)}
            placeholder="Search songs, albums, artists, playlists..."
            aria-label="Search library"
            className="titlebar-search-input"
          />
          {searchQuery ? (
            <button
              type="button"
              className="titlebar-search-clear"
              aria-label="Clear search"
              onClick={() => void setSearchQuery('')}
            >
              <X size={13} />
            </button>
          ) : (
            <kbd className="search-kbd">Ctrl K</kbd>
          )}
        </div>

        {isScanning && (
          <div className="titlebar-scan-pill" title={scanProgress.currentFile ?? 'Scanning library...'}>
            <Loader2 size={13} className="spin" />
            <span>
              {scanProgress.processedFiles}
              {scanProgress.totalFiles > 0 ? ` / ${scanProgress.totalFiles}` : '...'}
            </span>
            <button
              type="button"
              className="scan-cancel-btn"
              title="Cancel scan"
              aria-label="Cancel scan"
              onClick={cancelScan}
            >
              <X size={12} />
            </button>
          </div>
        )}
      </div>

      <div className="titlebar-right">
        <div
          className={`network-pill ${isOnline ? 'online' : 'offline'}`}
          title={isOnline ? 'Online' : 'Offline Mode — Local playback active'}
        >
          {isOnline ? <Wifi size={12} /> : <WifiOff size={12} />}
          <span>{isOnline ? 'Online' : 'Offline'}</span>
        </div>

        {needRefresh && (
          <button
            type="button"
            className="install-pwa-btn"
            onClick={() => void applyUpdate()}
            title="A new version of MusicVault is ready"
          >
            <RefreshCw size={13} />
            <span>Update</span>
          </button>
        )}

        {installPrompt && (
          <button
            type="button"
            className="install-pwa-btn"
            onClick={() => void handleInstallPwa()}
            title="Install MusicVault App"
          >
            <Download size={14} />
            <span>Install</span>
          </button>
        )}

        <div className="titlebar-shortcuts">
          <button
            type="button"
            className="shortcut-btn"
            title={`Theme: ${theme} (click to switch)`}
            aria-label={`Switch Theme (current: ${theme})`}
            onClick={toggleTheme}
          >
            {theme === 'light' ? <Sun size={15} /> : theme === 'amoled' ? <Moon size={15} /> : <Palette size={15} />}
          </button>
          <button
            type="button"
            className="shortcut-btn"
            title="Settings"
            aria-label="Settings"
            onClick={() => {
              void setSearchQuery('');
              setView('settings');
            }}
          >
            <Settings size={15} />
          </button>
        </div>
      </div>
    </header>
  );
}
